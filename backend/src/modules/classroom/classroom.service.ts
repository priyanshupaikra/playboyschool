import { HttpStatus, Injectable } from '@nestjs/common';
import { ActivityVisibility, AudienceScope, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../../common/audit/audit.service';
import { ApiException } from '../../common/errors/api-error';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.module';

@Injectable()
export class ClassroomService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly storage: StorageService,
  ) {}

  async batchActivities(
    ctx: TenantContext,
    input: {
      student_ids: string[];
      room_id: string;
      type: string;
      data: Record<string, unknown>;
      visibility: 'FAMILY' | 'STAFF_ONLY';
      occurred_at?: string;
      media_ids: string[];
      client_event_id?: string;
    },
  ) {
    const occurredAt = input.occurred_at ? new Date(input.occurred_at) : new Date();
    const clientEventId = input.client_event_id ?? randomUUID();

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const room = await tx.room.findFirst({
        where: { id: input.room_id, organizationId: ctx.orgId },
      });
      if (!room) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Room not found.');
      }

      // Allergen conflict check for MEAL activities
      if (input.type === 'MEAL' && Array.isArray(input.data.allergens)) {
        const mealAllergens = (input.data.allergens as string[]).map((a) => a.toLowerCase());
        const studentAllergies = await tx.allergy.findMany({
          where: {
            organizationId: ctx.orgId,
            studentId: { in: input.student_ids },
          },
        });
        for (const al of studentAllergies) {
          const conflicts = al.allergens.filter((a) =>
            mealAllergens.includes(a.toLowerCase()),
          );
          if (conflicts.length > 0) {
            throw new ApiException(
              HttpStatus.CONFLICT,
              'ALLERGEN_CONFLICT',
              'Meal contains an allergen flagged on student profile.',
              { student_id: al.studentId, allergens: conflicts },
            );
          }
        }
      }

      const existingActivities = await tx.activity.findMany({
        where: {
          organizationId: ctx.orgId,
          clientEventId,
          studentId: { in: input.student_ids },
        },
      });
      const existingByStudentId = new Map(existingActivities.map((a) => [a.studentId, a]));

      const created = [];
      for (const studentId of input.student_ids) {
        const existing = existingByStudentId.get(studentId);
        if (existing) {
          created.push(existing);
          continue;
        }

        const act = await tx.activity.create({
          data: {
            organizationId: ctx.orgId,
            branchId: room.branchId,
            studentId,
            roomId: room.id,
            type: input.type,
            data: input.data as Prisma.InputJsonValue,
            visibility: input.visibility as ActivityVisibility,
            status: 'APPROVED',
            occurredAt,
            staffId: ctx.userId,
            clientEventId,
          },
        });

        for (const mediaId of input.media_ids) {
          await tx.activityMedia.create({
            data: { activityId: act.id, mediaId },
          });
        }

        if (input.visibility === 'FAMILY' && input.data?.audience_mode !== 'ALL') {
          await tx.feedItem.create({
            data: {
              organizationId: ctx.orgId,
              branchId: room.branchId,
              type: input.type,
              audienceScope: AudienceScope.STUDENT,
              roomId: room.id,
              studentId,
              authorId: ctx.userId,
              sourceRef: act.id,
              payload: input.data as Prisma.InputJsonValue,
              mediaIds: input.media_ids,
              visibility: ActivityVisibility.FAMILY,
              status: 'APPROVED',
            },
          });
        }

        created.push(act);
      }

      if (input.visibility === 'FAMILY' && input.data?.audience_mode === 'ALL' && created.length > 0) {
        await tx.feedItem.create({
          data: {
            organizationId: ctx.orgId,
            branchId: room.branchId,
            type: input.type,
            audienceScope: AudienceScope.ROOM,
            roomId: room.id,
            studentId: null,
            authorId: ctx.userId,
            sourceRef: created[0].id,
            payload: input.data as Prisma.InputJsonValue,
            mediaIds: input.media_ids,
            visibility: ActivityVisibility.FAMILY,
            status: 'APPROVED',
          },
        });
      }

      this.realtime.emit('feed.new', ctx.orgId, room.branchId, {
        room_id: room.id,
        type: input.type,
        count: created.length,
      });

      return { activities: created };
    });
  }

  async listActivities(
    ctx: TenantContext,
    filters: { room_id?: string; student_id?: string; type?: string },
  ) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const activities = await tx.activity.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          ...(filters.room_id ? { roomId: filters.room_id } : {}),
          ...(filters.student_id ? { studentId: filters.student_id } : {}),
          ...(filters.type ? { type: filters.type } : {}),
          deletedAt: null,
        },
        include: {
          student: { select: { firstName: true, lastName: true } },
          media: { include: { media: true } },
        },
        orderBy: { occurredAt: 'desc' },
        take: 150,
      });

      const staffIds = Array.from(new Set(activities.map((a) => a.staffId)));
      const staffUsers = staffIds.length
        ? await tx.user.findMany({
            where: { id: { in: staffIds } },
            select: { id: true, fullName: true },
          })
        : [];
      const staffMap = new Map(staffUsers.map((u) => [u.id, u.fullName]));

      // Group batch activities (same clientEventId) so "All Class" posts show once in room feed
      const grouped = new Map<
        string,
        {
          id: string;
          type: string;
          room_id: string;
          occurred_at: Date;
          author_name: string;
          data: Record<string, unknown>;
          student_names: string[];
          photo_url: string | null;
          video_url: string | null;
        }
      >();

      for (const act of activities) {
        const key = `${act.clientEventId}:${act.type}`;
        const studentName = `${act.student.firstName} ${act.student.lastName}`.trim();
        const existing = grouped.get(key);
        if (existing) {
          if (!existing.student_names.includes(studentName)) {
            existing.student_names.push(studentName);
          }
          continue;
        }

        const data = (act.data ?? {}) as Record<string, unknown>;
        let photoUrl = typeof data.photo_url === 'string' ? data.photo_url : null;
        let videoUrl = typeof data.video_url === 'string' ? data.video_url : null;

        for (const am of act.media) {
          const signed = await this.storage.getSignedDownloadUrl(am.media.s3Key, 900);
          if (am.media.kind === 'VIDEO') {
            videoUrl = signed;
          } else {
            photoUrl = signed;
          }
        }

        grouped.set(key, {
          id: act.id,
          type: act.type,
          room_id: act.roomId,
          occurred_at: act.occurredAt,
          author_name: staffMap.get(act.staffId) ?? 'Class Teacher',
          data,
          student_names: [studentName],
          photo_url: photoUrl,
          video_url: videoUrl,
        });
      }

      return { activities: Array.from(grouped.values()) };
    });
  }

  async updateActivity(ctx: TenantContext, id: string, data: Record<string, unknown>) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const existing = await tx.activity.findFirst({
        where: { id, organizationId: ctx.orgId, deletedAt: null },
      });
      if (!existing) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Activity not found.');
      }

      if (existing.staffId !== ctx.userId && ctx.role !== 'BRANCH_ADMIN' && ctx.role !== 'HQ_SUPER_ADMIN') {
        throw new ApiException(HttpStatus.FORBIDDEN, 'FORBIDDEN_ROLE', 'Can only edit own activity.');
      }

      const ageMs = Date.now() - existing.occurredAt.getTime();
      if (ageMs > 15 * 60 * 1000 && ctx.role === 'TEACHER') {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'FORBIDDEN_ROLE',
          '15-minute edit window has expired.',
        );
      }

      return tx.activity.update({
        where: { id },
        data: { data: data as Prisma.InputJsonValue },
      });
    });
  }

  async deleteActivity(ctx: TenantContext, id: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const existing = await tx.activity.findFirst({
        where: { id, organizationId: ctx.orgId, deletedAt: null },
      });
      if (!existing) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Activity not found.');
      }

      await tx.activity.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.audit.logTx(tx, ctx, {
        entityType: 'activity',
        entityId: id,
        action: 'ACTIVITY_SOFT_DELETED',
        beforeState: { type: existing.type, student_id: existing.studentId },
      });
    });
  }

  async createUploadUrl(
    ctx: TenantContext,
    input: { filename: string; kind: string; content_type: string },
  ) {
    if (!ctx.branchId) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Branch context required.');
    }

    const mediaId = randomUUID();
    const safeFilename = input.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const s3Key = `orgs/${ctx.orgId}/branches/${ctx.branchId}/${mediaId}-${safeFilename}`;
    const uploadUrl = await this.storage.getSignedUploadUrl(s3Key, input.content_type, 900);

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const asset = await tx.mediaAsset.create({
        data: {
          id: mediaId,
          organizationId: ctx.orgId,
          branchId: ctx.branchId!,
          s3Key,
          kind: input.kind,
          status: 'PENDING_UPLOAD',
        },
      });

      return {
        media_id: asset.id,
        upload_url: uploadUrl,
        expires_in_seconds: 900,
      };
    });
  }

  async completeMediaUpload(ctx: TenantContext, mediaId: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const existing = await tx.mediaAsset.findFirst({
        where: { id: mediaId, organizationId: ctx.orgId },
      });
      if (!existing) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Media asset not found.');
      }

      const head = await this.storage.headObject(existing.s3Key);
      if (!head.exists) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'MEDIA_NOT_READY',
          'Uploaded object was not found in storage.',
        );
      }

      const updated = await tx.mediaAsset.update({
        where: { id: mediaId },
        data: { status: 'READY' },
      });

      return {
        media_id: updated.id,
        status: updated.status,
        signed_url: await this.storage.getSignedDownloadUrl(updated.s3Key, 900),
      };
    });
  }

  async tagMilestones(
    ctx: TenantContext,
    input: {
      student_ids: string[];
      room_id: string;
      domain: string;
      title: string;
      notes?: string;
      media_ids: string[];
    },
  ) {
    return this.batchActivities(ctx, {
      student_ids: input.student_ids,
      room_id: input.room_id,
      type: 'MILESTONE',
      data: {
        domain: input.domain,
        title: input.title,
        notes: input.notes ?? null,
      },
      visibility: 'FAMILY',
      media_ids: input.media_ids,
    });
  }

  async getStudentAllergies(ctx: TenantContext, studentId: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const allergies = await tx.allergy.findMany({
        where: { studentId, organizationId: ctx.orgId },
      });
      return {
        student_id: studentId,
        badge_color: '#DC2626',
        non_dismissible: true,
        allergies: allergies.map((a) => ({
          id: a.id,
          allergens: a.allergens,
          version: a.version,
          updated_at: a.updatedAt,
        })),
      };
    });
  }

  async getStudentMedications(ctx: TenantContext, studentId: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const meds = await tx.activity.findMany({
        where: {
          studentId,
          organizationId: ctx.orgId,
          type: 'MEDS',
          deletedAt: null,
        },
        orderBy: { occurredAt: 'desc' },
        take: 25,
      });
      return { student_id: studentId, medications: meds };
    });
  }

  async listIncidents(ctx: TenantContext, studentId?: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const incidents = await tx.incident.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          ...(studentId ? { studentId } : {}),
        },
        include: { addenda: true },
        orderBy: { occurredAt: 'desc' },
      });
      return { incidents };
    });
  }

  async createIncident(
    ctx: TenantContext,
    input: {
      student_id: string;
      type: string;
      description: string;
      action_taken: string;
      occurred_at?: string;
    },
  ) {
    if (!ctx.branchId) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Branch context required.');
    }

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const incident = await tx.incident.create({
        data: {
          organizationId: ctx.orgId,
          branchId: ctx.branchId!,
          studentId: input.student_id,
          type: input.type,
          description: input.description,
          actionTaken: input.action_taken,
          occurredAt: input.occurred_at ? new Date(input.occurred_at) : new Date(),
          staffId: ctx.userId,
        },
      });

      await this.audit.logTx(tx, ctx, {
        entityType: 'incident',
        entityId: incident.id,
        action: 'INCIDENT_REPORTED',
        afterState: { student_id: input.student_id, type: input.type },
      });

      return incident;
    });
  }

  async addIncidentAddendum(ctx: TenantContext, incidentId: string, note: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const incident = await tx.incident.findFirst({
        where: { id: incidentId, organizationId: ctx.orgId },
      });
      if (!incident) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Incident not found.');
      }

      const addendum = await tx.incidentAddendum.create({
        data: {
          incidentId: incident.id,
          authorId: ctx.userId,
          note,
        },
      });

      await this.audit.logTx(tx, ctx, {
        entityType: 'incident_addendum',
        entityId: addendum.id,
        action: 'INCIDENT_ADDENDUM_APPENDED',
        afterState: { incident_id: incident.id },
      });

      return addendum;
    });
  }

  async getLessonPlans(ctx: TenantContext, roomId?: string, week?: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const branch = ctx.branchId
        ? await tx.branch.findUnique({ where: { id: ctx.branchId }, select: { settings: true } })
        : null;
      const settings = (branch?.settings ?? {}) as Record<string, unknown>;
      return {
        room_id: roomId ?? null,
        week: week ?? new Date().toISOString().slice(0, 10),
        lesson_plan: settings.lesson_plan ?? { themes: [], activities: [] },
      };
    });
  }

  async getTodayMenu(ctx: TenantContext, roomId?: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const branch = ctx.branchId
        ? await tx.branch.findUnique({ where: { id: ctx.branchId }, select: { settings: true } })
        : null;
      const settings = (branch?.settings ?? {}) as Record<string, unknown>;
      return {
        date: new Date().toISOString().slice(0, 10),
        room_id: roomId ?? null,
        menu: settings.menu ?? { breakfast: [], lunch: [], snack: [] },
      };
    });
  }
}
