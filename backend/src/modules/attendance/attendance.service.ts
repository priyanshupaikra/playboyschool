import { HttpStatus, Injectable } from '@nestjs/common';
import { AttendanceType, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../../common/audit/audit.service';
import { ApiException } from '../../common/errors/api-error';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { verifySecret } from '../../common/security/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.module';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  async checkIn(
    ctx: TenantContext,
    input: {
      student_ids?: string[];
      student_id?: string;
      room_id: string;
      occurred_at?: string;
      device_id?: string;
      health_note?: Record<string, unknown>;
      client_event_id?: string;
    },
  ) {
    const ids = input.student_ids ?? (input.student_id ? [input.student_id] : []);
    const occurredAt = input.occurred_at ? new Date(input.occurred_at) : new Date();

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const room = await tx.room.findFirst({
        where: { id: input.room_id, organizationId: ctx.orgId },
      });
      if (!room) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Room not found.');
      }

      const events = [];
      for (let i = 0; i < ids.length; i++) {
        const studentId = ids[i];
        const clientEventId =
          ids.length === 1 && input.client_event_id ? input.client_event_id : randomUUID();

        const existing = await tx.attendanceEvent.findUnique({
          where: {
            organizationId_clientEventId: {
              organizationId: ctx.orgId,
              clientEventId,
            },
          },
        });
        if (existing) {
          events.push({ ...existing, status: 'DUPLICATE' });
          continue;
        }

        const ev = await tx.attendanceEvent.create({
          data: {
            organizationId: ctx.orgId,
            branchId: room.branchId,
            studentId,
            roomId: room.id,
            type: AttendanceType.CHECK_IN,
            occurredAt,
            staffId: ctx.userId,
            deviceId: input.device_id ?? null,
            healthNote: (input.health_note ?? Prisma.JsonNull) as Prisma.InputJsonValue,
            clientEventId,
          },
        });

        await this.audit.logTx(tx, ctx, {
          entityType: 'attendance_event',
          entityId: ev.id,
          action: 'STUDENT_CHECK_IN',
          deviceId: input.device_id,
          afterState: { student_id: studentId, room_id: room.id },
        });

        events.push({ ...ev, status: 'APPLIED' });
      }

      this.realtime.emit('ratio.updated', ctx.orgId, room.branchId, { room_id: room.id });
      this.realtime.emit('status.changed', ctx.orgId, room.branchId, {
        room_id: room.id,
        student_ids: ids,
        status: 'CHECKED_IN',
      });

      return { events };
    });
  }

  async checkOut(
    ctx: TenantContext,
    input: {
      student_id: string;
      room_id: string;
      pickup_id: string;
      occurred_at?: string;
      device_id?: string;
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

      const pickup = await tx.approvedPickup.findFirst({
        where: {
          id: input.pickup_id,
          studentId: input.student_id,
          organizationId: ctx.orgId,
        },
      });

      if (!pickup) {
        await this.audit.logTx(tx, ctx, {
          entityType: 'student',
          entityId: input.student_id,
          action: 'UNAUTHORIZED_PICKUP_BLOCKED',
          deviceId: input.device_id,
          afterState: { attempted_pickup_id: input.pickup_id },
        });
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'UNAUTHORIZED_PICKUP',
          'Pickup person is not on the child approved list.',
          { student_id: input.student_id, pickup_id: input.pickup_id },
        );
      }

      if (pickup.isOneTime && pickup.validDate) {
        const todayStr = new Date().toISOString().slice(0, 10);
        const validStr = pickup.validDate.toISOString().slice(0, 10);
        if (todayStr !== validStr) {
          throw new ApiException(
            HttpStatus.FORBIDDEN,
            'UNAUTHORIZED_PICKUP',
            'One-time pickup authorization has expired.',
            { student_id: input.student_id, pickup_id: input.pickup_id },
          );
        }
      }

      const existing = await tx.attendanceEvent.findUnique({
        where: {
          organizationId_clientEventId: {
            organizationId: ctx.orgId,
            clientEventId,
          },
        },
      });
      if (existing) {
        return { ...existing, status: 'DUPLICATE' };
      }

      const ev = await tx.attendanceEvent.create({
        data: {
          organizationId: ctx.orgId,
          branchId: room.branchId,
          studentId: input.student_id,
          roomId: room.id,
          type: AttendanceType.CHECK_OUT,
          occurredAt,
          staffId: ctx.userId,
          deviceId: input.device_id ?? null,
          pickupId: pickup.id,
          clientEventId,
        },
      });

      await this.audit.logTx(tx, ctx, {
        entityType: 'attendance_event',
        entityId: ev.id,
        action: 'STUDENT_CHECK_OUT',
        deviceId: input.device_id,
        afterState: { student_id: input.student_id, pickup_id: pickup.id },
      });

      this.realtime.emit('ratio.updated', ctx.orgId, room.branchId, { room_id: room.id });
      this.realtime.emit('status.changed', ctx.orgId, room.branchId, {
        student_id: input.student_id,
        status: 'CHECKED_OUT',
      });

      return ev;
    });
  }

  async transfer(
    ctx: TenantContext,
    input: {
      student_id: string;
      from_room_id: string;
      to_room_id: string;
      occurred_at?: string;
      device_id?: string;
      client_event_id?: string;
    },
  ) {
    const occurredAt = input.occurred_at ? new Date(input.occurred_at) : new Date();
    const baseClientId = input.client_event_id ?? randomUUID();

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const toRoom = await tx.room.findFirst({
        where: { id: input.to_room_id, organizationId: ctx.orgId },
      });
      if (!toRoom) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Destination room not found.');
      }

      const outEv = await tx.attendanceEvent.create({
        data: {
          organizationId: ctx.orgId,
          branchId: toRoom.branchId,
          studentId: input.student_id,
          roomId: input.from_room_id,
          type: AttendanceType.TRANSFER_OUT,
          occurredAt,
          staffId: ctx.userId,
          deviceId: input.device_id ?? null,
          clientEventId: baseClientId,
        },
      });

      const inEv = await tx.attendanceEvent.create({
        data: {
          organizationId: ctx.orgId,
          branchId: toRoom.branchId,
          studentId: input.student_id,
          roomId: input.to_room_id,
          type: AttendanceType.TRANSFER_IN,
          occurredAt,
          staffId: ctx.userId,
          deviceId: input.device_id ?? null,
          clientEventId: randomUUID(),
        },
      });

      await tx.roomAssignment.updateMany({
        where: { studentId: input.student_id, roomId: input.from_room_id, assignedTo: null },
        data: { assignedTo: occurredAt },
      });

      await tx.roomAssignment.create({
        data: {
          organizationId: ctx.orgId,
          branchId: toRoom.branchId,
          studentId: input.student_id,
          roomId: input.to_room_id,
          assignedFrom: occurredAt,
        },
      });

      this.realtime.emit('ratio.updated', ctx.orgId, toRoom.branchId, {
        from_room_id: input.from_room_id,
        to_room_id: input.to_room_id,
      });

      return { transfer_out: outEv, transfer_in: inEv };
    });
  }

  async markAbsent(
    ctx: TenantContext,
    input: {
      student_id: string;
      room_id: string;
      reason: string;
      occurred_at?: string;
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

      const ev = await tx.attendanceEvent.create({
        data: {
          organizationId: ctx.orgId,
          branchId: room.branchId,
          studentId: input.student_id,
          roomId: room.id,
          type: AttendanceType.ABSENT,
          occurredAt,
          staffId: ctx.userId,
          healthNote: { reason: input.reason },
          clientEventId,
        },
      });

      this.realtime.emit('status.changed', ctx.orgId, room.branchId, {
        student_id: input.student_id,
        status: 'ABSENT',
      });

      return ev;
    });
  }

  async getTodayAttendance(ctx: TenantContext, roomId?: string) {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const events = await tx.attendanceEvent.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          ...(roomId ? { roomId } : {}),
          occurredAt: { gte: start },
        },
        orderBy: { occurredAt: 'desc' },
      });
      return { events };
    });
  }

  async verifyPickup(
    ctx: TenantContext,
    input: { student_id: string; pickup_id?: string; pin?: string; qr_code?: string },
  ) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const pickups = await tx.approvedPickup.findMany({
        where: {
          studentId: input.student_id,
          organizationId: ctx.orgId,
          ...(input.pickup_id ? { id: input.pickup_id } : {}),
        },
      });

      let matched: (typeof pickups)[number] | undefined = pickups[0];
      if (input.pin) {
        matched = pickups.find((p) => p.pinHash && verifySecret(input.pin!, p.pinHash));
      }

      if (!matched) {
        await this.audit.logTx(tx, ctx, {
          entityType: 'student',
          entityId: input.student_id,
          action: 'PICKUP_VERIFICATION_FAILED',
          afterState: { pickup_id: input.pickup_id ?? null },
        });
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'UNAUTHORIZED_PICKUP',
          'Pickup verification failed.',
          { student_id: input.student_id },
        );
      }

      await this.audit.logTx(tx, ctx, {
        entityType: 'approved_pickup',
        entityId: matched.id,
        action: 'PICKUP_VERIFIED',
        afterState: { student_id: input.student_id, full_name: matched.fullName },
      });

      return {
        verified: true,
        pickup: {
          id: matched.id,
          full_name: matched.fullName,
          relation: matched.relation,
          is_one_time: matched.isOneTime,
        },
      };
    });
  }

  async getTeacherBootstrap(ctx: TenantContext) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const membership = await tx.membership.findFirst({
        where: {
          userId: ctx.userId,
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
        },
      });

      const roomIds = membership?.assignedRoomIds ?? [];
      const rooms = await tx.room.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          ...(roomIds.length > 0 ? { id: { in: roomIds } } : {}),
        },
      });

      const students = await tx.student.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          status: 'ACTIVE',
        },
        include: {
          allergies: true,
          approvedPickups: {
            select: { id: true, fullName: true, relation: true, isOneTime: true, validDate: true },
          },
          roomAssignments: { where: { assignedTo: null } },
        },
      });

      const branch = ctx.branchId
        ? await tx.branch.findUnique({ where: { id: ctx.branchId }, select: { settings: true } })
        : null;
      const settings = (branch?.settings ?? {}) as Record<string, unknown>;

      return {
        cursor: new Date().toISOString(),
        rooms,
        roster: students.map((s) => ({
          id: s.id,
          first_name: s.firstName,
          last_name: s.lastName,
          room_id: s.roomAssignments[0]?.roomId ?? null,
          allergies: s.allergies.map((a) => ({
            allergens: a.allergens,
            badge_color: '#DC2626',
            non_dismissible: true,
          })),
          approved_pickups: s.approvedPickups,
        })),
        menu: settings.menu ?? null,
        lesson_plan: settings.lesson_plan ?? null,
      };
    });
  }

  async getTeacherChanges(ctx: TenantContext, cursor?: string) {
    const since = cursor ? new Date(cursor) : new Date(Date.now() - 3600_000);
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const [attendance, activities] = await Promise.all([
        tx.attendanceEvent.findMany({
          where: {
            organizationId: ctx.orgId,
            ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
            receivedAt: { gt: since },
          },
        }),
        tx.activity.findMany({
          where: {
            organizationId: ctx.orgId,
            ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
            occurredAt: { gt: since },
          },
        }),
      ]);

      return {
        cursor: new Date().toISOString(),
        attendance_events: attendance,
        activities,
      };
    });
  }

  async syncEvents(
    ctx: TenantContext,
    events: Array<{
      client_event_id: string;
      kind: 'CHECK_IN' | 'CHECK_OUT' | 'TRANSFER' | 'ABSENT' | 'ACTIVITY';
      payload: Record<string, unknown>;
      occurred_at?: string;
    }>,
  ) {
    const results: Array<{
      client_event_id: string;
      status: 'APPLIED' | 'DUPLICATE' | 'REJECTED';
      server_ids?: Record<string, string>;
      error?: string;
    }> = [];

    for (const evt of events) {
      const existingReceipt = await this.prisma.syncReceipt.findUnique({
        where: {
          organizationId_clientEventId: {
            organizationId: ctx.orgId,
            clientEventId: evt.client_event_id,
          },
        },
      });

      if (existingReceipt) {
        results.push({
          client_event_id: evt.client_event_id,
          status: 'DUPLICATE',
          server_ids: (existingReceipt.result as Record<string, string>) ?? {},
        });
        continue;
      }

      try {
        let serverIds: Record<string, string> = {};
        if (evt.kind === 'CHECK_IN') {
          const res = await this.checkIn(ctx, {
            student_id: String(evt.payload.student_id),
            room_id: String(evt.payload.room_id),
            occurred_at: evt.occurred_at,
            client_event_id: evt.client_event_id,
          });
          serverIds = { attendance_event_id: res.events[0]?.id ?? '' };
        } else if (evt.kind === 'CHECK_OUT') {
          const res = await this.checkOut(ctx, {
            student_id: String(evt.payload.student_id),
            room_id: String(evt.payload.room_id),
            pickup_id: String(evt.payload.pickup_id),
            occurred_at: evt.occurred_at,
            client_event_id: evt.client_event_id,
          });
          serverIds = { attendance_event_id: res.id };
        } else if (evt.kind === 'ABSENT') {
          const res = await this.markAbsent(ctx, {
            student_id: String(evt.payload.student_id),
            room_id: String(evt.payload.room_id),
            reason: String(evt.payload.reason ?? 'Absent'),
            occurred_at: evt.occurred_at,
            client_event_id: evt.client_event_id,
          });
          serverIds = { attendance_event_id: res.id };
        } else if (evt.kind === 'TRANSFER') {
          const res = await this.transfer(ctx, {
            student_id: String(evt.payload.student_id),
            from_room_id: String(evt.payload.from_room_id),
            to_room_id: String(evt.payload.to_room_id),
            occurred_at: evt.occurred_at,
            client_event_id: evt.client_event_id,
          });
          serverIds = { transfer_out_id: res.transfer_out.id, transfer_in_id: res.transfer_in.id };
        } else if (evt.kind === 'ACTIVITY') {
          const act = await this.prisma.withTenantContext(ctx, (tx) =>
            tx.activity.create({
              data: {
                organizationId: ctx.orgId,
                branchId: ctx.branchId!,
                studentId: String(evt.payload.student_id),
                roomId: String(evt.payload.room_id),
                type: String(evt.payload.type ?? 'NOTE'),
                data: (evt.payload.data ?? {}) as Prisma.InputJsonValue,
                occurredAt: evt.occurred_at ? new Date(evt.occurred_at) : new Date(),
                staffId: ctx.userId,
                clientEventId: evt.client_event_id,
              },
            }),
          );
          serverIds = { activity_id: act.id };
        }

        await this.prisma.syncReceipt.create({
          data: {
            organizationId: ctx.orgId,
            clientEventId: evt.client_event_id,
            result: serverIds,
          },
        });

        results.push({
          client_event_id: evt.client_event_id,
          status: 'APPLIED',
          server_ids: serverIds,
        });
      } catch (err) {
        results.push({
          client_event_id: evt.client_event_id,
          status: 'REJECTED',
          error: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }

    return { results };
  }

  async getTeacherRooms(ctx: TenantContext) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const membership = await tx.membership.findFirst({
        where: {
          userId: ctx.userId,
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
        },
      });
      const assignedIds = membership?.assignedRoomIds ?? [];
      const rooms = await tx.room.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          ...(assignedIds.length > 0 && ctx.role === 'TEACHER'
            ? { id: { in: assignedIds } }
            : {}),
        },
      });
      const roomIds = rooms.map((r) => r.id);
      const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const [assignments, events] = roomIds.length
        ? await Promise.all([
            tx.roomAssignment.findMany({
              where: { organizationId: ctx.orgId, roomId: { in: roomIds }, assignedTo: null },
              include: {
                student: {
                  include: { allergies: true },
                },
              },
            }),
            tx.attendanceEvent.findMany({
              where: {
                organizationId: ctx.orgId,
                roomId: { in: roomIds },
                occurredAt: { gte: last24Hours },
              },
              orderBy: { occurredAt: 'desc' },
            }),
          ])
        : [[], []];

      const latestByRoomStudent = new Map<string, string>();
      for (const e of events) {
        const key = `${e.roomId}:${e.studentId}`;
        if (!latestByRoomStudent.has(key)) {
          latestByRoomStudent.set(key, e.type);
        }
      }

      const enrichedRooms = rooms.map((r) => {
        const roomAssignments = assignments.filter((a) => a.roomId === r.id);
        let checkedInCount = 0;
        let checkedOutCount = 0;
        let allergyCount = 0;
        for (const a of roomAssignments) {
          const st = latestByRoomStudent.get(`${r.id}:${a.studentId}`);
          if (st === 'CHECK_IN' || st === 'TRANSFER_IN') checkedInCount += 1;
          else if (st === 'CHECK_OUT') checkedOutCount += 1;
          if ((a.student.allergies ?? []).some((al) => (al.allergens ?? []).length > 0)) {
            allergyCount += 1;
          }
        }
        return {
          ...r,
          total_students: roomAssignments.length,
          checked_in_count: checkedInCount,
          checked_out_count: checkedOutCount,
          allergy_count: allergyCount,
        };
      });

      return { rooms: enrichedRooms };
    });
  }

  async joinClassByCode(ctx: TenantContext, classCode: string) {
    const normalized = classCode.trim().toUpperCase();
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const room = await tx.room.findFirst({
        where: {
          organizationId: ctx.orgId,
          classCode: normalized,
        },
      });
      if (!room) {
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          'NOT_FOUND',
          'No class found with that code.',
        );
      }

      const membership = await tx.membership.findFirst({
        where: {
          userId: ctx.userId,
          organizationId: ctx.orgId,
          branchId: room.branchId,
        },
      });
      if (membership && !membership.assignedRoomIds.includes(room.id)) {
        await tx.membership.update({
          where: { id: membership.id },
          data: {
            assignedRoomIds: [...membership.assignedRoomIds, room.id],
          },
        });
      }

      await this.audit.logTx(tx, ctx, {
        entityType: 'room',
        entityId: room.id,
        action: 'TEACHER_JOINED_CLASS',
        afterState: { class_code: normalized, room_name: room.name },
      });

      const roster = await this.getRoomRoster(ctx, room.id);
      return {
        room: {
          id: room.id,
          name: room.name,
          class_code: room.classCode,
          age_band: room.ageBand,
          max_ratio: room.maxRatio,
        },
        roster: roster.roster,
      };
    });
  }

  async getRoomRoster(ctx: TenantContext, roomId: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const assignments = await tx.roomAssignment.findMany({
        where: { roomId, organizationId: ctx.orgId, assignedTo: null },
        include: {
          student: {
            include: {
              allergies: true,
              approvedPickups: true,
              guardianships: {
                where: { approvedByAdmin: true },
                include: {
                  guardian: { select: { id: true, fullName: true, phone: true } },
                },
              },
            },
          },
        },
      });

      const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const events = await tx.attendanceEvent.findMany({
        where: {
          organizationId: ctx.orgId,
          roomId,
          occurredAt: { gte: last24Hours },
        },
        orderBy: { occurredAt: 'desc' },
      });

      const latestByStudent = new Map<string, string>();
      for (const e of events) {
        if (!latestByStudent.has(e.studentId)) {
          latestByStudent.set(e.studentId, e.type);
        }
      }

      const roster = await Promise.all(
        assignments.map(async (a) => {
          const pickups = [...a.student.approvedPickups];
          for (const g of a.student.guardianships) {
            const upperRel = g.relation.toUpperCase();
            if (upperRel !== 'FATHER' && upperRel !== 'MOTHER') continue;
            const relLabel = upperRel === 'FATHER' ? 'Father' : 'Mother';
            const exists = pickups.some(
              (p) =>
                p.fullName.toLowerCase() === g.guardian.fullName.toLowerCase() &&
                p.relation.toLowerCase() === relLabel.toLowerCase(),
            );
            if (!exists) {
              const created = await tx.approvedPickup.create({
                data: {
                  organizationId: ctx.orgId,
                  branchId: a.student.branchId,
                  studentId: a.student.id,
                  fullName: g.guardian.fullName,
                  relation: relLabel,
                  phone: g.guardian.phone ?? null,
                },
              });
              pickups.unshift(created);
            }
          }

          return {
            student_id: a.student.id,
            first_name: a.student.firstName,
            last_name: a.student.lastName,
            attendance_status: latestByStudent.get(a.student.id) ?? 'NOT_CHECKED_IN',
            allergy_badges: a.student.allergies.flatMap((al) =>
              al.allergens.map((allergen) => ({
                label: allergen,
                color: '#DC2626',
                non_dismissible: true,
              })),
            ),
            approved_pickups: pickups.map((p) => ({
              id: p.id,
              name: p.fullName,
              relation: p.relation,
              phone: p.phone ?? null,
            })),
            parents: a.student.guardianships.map((g) => ({
              id: g.id,
              name: g.guardian.fullName,
              relation: g.relation,
              phone: g.guardian.phone ?? null,
            })),
          };
        }),
      );

      return {
        room_id: roomId,
        roster,
      };
    });
  }

  async getRoomRatio(ctx: TenantContext, roomId: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const room = await tx.room.findFirst({
        where: { id: roomId, organizationId: ctx.orgId },
      });
      if (!room) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Room not found.');
      }

      const roster = await this.getRoomRoster(ctx, roomId);
      const children = roster.roster.filter(
        (r) => r.attendance_status === 'CHECK_IN' || r.attendance_status === 'TRANSFER_IN',
      ).length;

      const staffQualified = await tx.timeEntry.count({
        where: {
          organizationId: ctx.orgId,
          roomId,
          clockOut: null,
          staff: { isQualified: true },
        },
      });

      const ratio = staffQualified > 0 ? Number((children / staffQualified).toFixed(2)) : children;
      const breach = children > 0 && (staffQualified === 0 || children / staffQualified > room.maxRatio);

      return {
        room_id: room.id,
        children,
        staff_qualified: staffQualified,
        ratio,
        max_ratio: room.maxRatio,
        breach,
      };
    });
  }
}
