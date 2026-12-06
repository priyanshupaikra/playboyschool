import { HttpStatus, Injectable } from '@nestjs/common';
import { AudienceScope, Prisma, ThreadKind } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../../common/audit/audit.service';
import { ApiException } from '../../common/errors/api-error';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { NotificationClientService } from '../../common/notifications/notification-client.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';

@Injectable()
export class MessagingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly notificationClient: NotificationClientService,
  ) {}

  async listThreads(ctx: TenantContext) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const threads = await tx.thread.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
        },
        include: {
          messages: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      return { threads };
    });
  }

  async createThread(
    ctx: TenantContext,
    input: { kind: 'TEACHER' | 'STAFF' | 'ADMIN'; student_id?: string; family_id?: string },
  ) {
    if (!ctx.branchId) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Branch context required.');
    }

    return this.prisma.withTenantContext(ctx, (tx) =>
      tx.thread.create({
        data: {
          organizationId: ctx.orgId,
          branchId: ctx.branchId!,
          kind: input.kind as ThreadKind,
          studentId: input.student_id ?? null,
          familyId: input.family_id ?? null,
        },
      }),
    );
  }

  async sendMessage(
    ctx: TenantContext,
    threadId: string,
    input: { topic: string; body: string; is_urgent: boolean },
  ) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const thread = await tx.thread.findFirst({
        where: { id: threadId, organizationId: ctx.orgId },
      });
      if (!thread) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Thread not found.');
      }

      const branch = await tx.branch.findUnique({
        where: { id: thread.branchId },
        select: { settings: true },
      });
      const settings = (branch?.settings ?? {}) as Record<string, unknown>;
      const quietHours = settings.quiet_hours as { start?: string; end?: string } | undefined;
      const inQuietHours = this.isQuietHours(quietHours) && !input.is_urgent;

      const message = await tx.message.create({
        data: {
          organizationId: ctx.orgId,
          branchId: thread.branchId,
          threadId: thread.id,
          senderId: ctx.userId,
          topic: input.topic,
          body: input.body,
          isUrgent: input.is_urgent,
        },
      });

      this.realtime.emit('chat.message', ctx.orgId, thread.branchId, {
        thread_id: thread.id,
        message_id: message.id,
        deferred_by_quiet_hours: inQuietHours,
      });

      return {
        ...message,
        delivery_status: inQuietHours ? 'QUEUED_FOR_MORNING' : 'DELIVERED',
      };
    });
  }

  async deleteMessage(ctx: TenantContext, messageId: string) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const existing = await tx.message.findFirst({
        where: { id: messageId, organizationId: ctx.orgId, deletedAt: null },
      });
      if (!existing) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Message not found.');
      }

      await tx.message.update({
        where: { id: messageId },
        data: { deletedAt: new Date(), body: '[Message deleted]' },
      });

      await this.audit.logTx(tx, ctx, {
        entityType: 'message',
        entityId: messageId,
        action: 'MESSAGE_TOMBSTONED',
      });
    });
  }

  async postAnnouncement(
    ctx: TenantContext,
    input: { title: string; body: string; audience_scope: 'BRANCH' | 'ROOM'; room_id?: string },
  ) {
    if (!ctx.branchId) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Branch context required.');
    }

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const item = await tx.feedItem.create({
        data: {
          organizationId: ctx.orgId,
          branchId: ctx.branchId!,
          type: 'ANNOUNCEMENT',
          audienceScope: input.audience_scope as AudienceScope,
          roomId: input.room_id ?? null,
          authorId: ctx.userId,
          payload: { title: input.title, body: input.body },
        },
      });

      this.realtime.emit('feed.new', ctx.orgId, ctx.branchId, {
        feed_item_id: item.id,
        type: 'ANNOUNCEMENT',
      });

      return item;
    });
  }

  async publishNewsletter(
    ctx: TenantContext,
    input: { title: string; body: string; channels: string[] },
  ) {
    const newsletterId = randomUUID();
    await this.audit.log(ctx, {
      entityType: 'newsletter',
      entityId: newsletterId,
      action: 'NEWSLETTER_QUEUED',
      afterState: input as unknown as Prisma.InputJsonValue,
    });
    return {
      id: newsletterId,
      status: 'QUEUED',
      channels: input.channels,
      title: input.title,
    };
  }

  async getSettings(ctx: TenantContext) {
    if (!ctx.branchId) return { quiet_hours: null };
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const branch = await tx.branch.findUnique({
        where: { id: ctx.branchId! },
        select: { settings: true },
      });
      const settings = (branch?.settings ?? {}) as Record<string, unknown>;
      return { quiet_hours: settings.quiet_hours ?? { start: '21:00', end: '07:00' } };
    });
  }

  async updateSettings(ctx: TenantContext, quietHours: { start: string; end: string }) {
    if (!ctx.branchId) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Branch context required.');
    }
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const branch = await tx.branch.findUnique({ where: { id: ctx.branchId! } });
      if (!branch) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Branch not found.');
      }
      const settings = (branch.settings ?? {}) as Record<string, unknown>;
      await tx.branch.update({
        where: { id: branch.id },
        data: {
          settings: {
            ...settings,
            quiet_hours: quietHours,
          } as Prisma.InputJsonValue,
        },
      });
      return { quiet_hours: quietHours };
    });
  }

  private isQuietHours(quietHours?: { start?: string; end?: string }): boolean {
    if (!quietHours?.start || !quietHours?.end) return false;
    const now = new Date();
    const hhmm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
    if (quietHours.start > quietHours.end) {
      return hhmm >= quietHours.start || hhmm < quietHours.end;
    }
    return hhmm >= quietHours.start && hhmm < quietHours.end;
  }

  async sendBroadcast(
    ctx: TenantContext,
    input: {
      mode: 'GROUP' | 'DIRECT';
      title: string;
      body: string;
      audiences: string[];
      recipient_email?: string;
      channels: string[];
      scheduled_at?: string;
    },
  ) {
    if (!ctx.branchId) {
      const firstBranch = await this.prisma.branch.findFirst({
        where: { organizationId: ctx.orgId },
      });
      if (!firstBranch) {
        throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'No branch found.');
      }
      ctx = { ...ctx, branchId: firstBranch.id };
    }

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const sender = await tx.user.findUnique({
        where: { id: ctx.userId },
        select: { fullName: true },
      });

      const item = await tx.feedItem.create({
        data: {
          organizationId: ctx.orgId,
          branchId: ctx.branchId!,
          type: 'BROADCAST',
          audienceScope: AudienceScope.BRANCH,
          authorId: ctx.userId,
          payload: {
            mode: input.mode,
            title: input.title,
            body: input.body,
            audiences: input.audiences,
            recipient_email: input.recipient_email ?? null,
            channels: input.channels,
            scheduled_at: input.scheduled_at ?? null,
            sender_name: sender?.fullName ?? ctx.role,
          } as Prisma.InputJsonValue,
        },
      });

      await this.audit.logTx(tx, ctx, {
        entityType: 'feed_item',
        entityId: item.id,
        action: 'BROADCAST_SENT',
        afterState: {
          mode: input.mode,
          title: input.title,
          audiences: input.audiences,
          channels: input.channels,
        },
      });

      this.realtime.emit('feed.new', ctx.orgId, ctx.branchId, {
        feed_item_id: item.id,
        type: 'BROADCAST',
        title: input.title,
        audiences: input.audiences,
      });

      const targetMemberships = await tx.membership.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(input.audiences.length > 0 ? { role: { in: input.audiences as never[] } } : {}),
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              deviceSessions: {
                where: { pushToken: { not: null } },
                select: { platform: true, pushToken: true },
              },
            },
          },
        },
      });

      const recipients = targetMemberships
        .filter(
          (m) =>
            input.mode !== 'DIRECT' ||
            !input.recipient_email ||
            m.user.email?.toLowerCase() === input.recipient_email.toLowerCase(),
        )
        .map((m) => ({
          user_id: m.user.id,
          email: m.user.email,
          push_tokens: m.user.deviceSessions
            .filter((d) => Boolean(d.pushToken))
            .map((d) => ({ platform: d.platform, token: d.pushToken! })),
        }));

      void this.notificationClient.dispatch({
        event: 'broadcast.dispatch',
        organization_id: ctx.orgId,
        branch_id: ctx.branchId,
        mode: input.mode,
        title: input.title,
        body: input.body,
        audiences: input.audiences,
        channels: input.channels as Array<'IN_APP' | 'WEB_PUSH' | 'FCM_PUSH'>,
        recipients,
        scheduled_at: input.scheduled_at ?? null,
      });

      return {
        id: item.id,
        status: input.scheduled_at ? 'SCHEDULED' : 'SENT',
        title: input.title,
        audiences: input.audiences,
        channels: input.channels,
        created_at: item.createdAt,
      };
    });
  }

  async listBroadcasts(ctx: TenantContext) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const items = await tx.feedItem.findMany({
        where: {
          organizationId: ctx.orgId,
          type: 'BROADCAST',
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });

      const visible = items.filter((item) => {
        if (ctx.role === 'HQ_SUPER_ADMIN' || ctx.role === 'BRANCH_ADMIN') return true;
        const payload = (item.payload ?? {}) as { audiences?: string[] };
        const audiences = Array.isArray(payload.audiences) ? payload.audiences : [];
        return audiences.includes(ctx.role) || (ctx.role === 'STAFF' && audiences.includes('TEACHER'));
      });

      return {
        broadcasts: visible.map((i) => ({
          id: i.id,
          created_at: i.createdAt,
          ...(i.payload as Record<string, unknown>),
        })),
      };
    });
  }
}
