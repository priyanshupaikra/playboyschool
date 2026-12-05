import { Injectable } from '@nestjs/common';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class StudentService {
  constructor(private readonly prisma: PrismaService) {}

  async getSchedule(ctx: TenantContext) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const assignments = await tx.roomAssignment.findMany({
        where: { organizationId: ctx.orgId, studentId: ctx.userId, assignedTo: null },
        include: { room: true },
      });
      return {
        student_id: ctx.userId,
        rooms: assignments.map((a) => a.room),
      };
    });
  }

  async getAttendance(ctx: TenantContext) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const events = await tx.attendanceEvent.findMany({
        where: { organizationId: ctx.orgId, studentId: ctx.userId },
        orderBy: { occurredAt: 'desc' },
        take: 30,
      });
      return { student_id: ctx.userId, events };
    });
  }

  async getFeedback(ctx: TenantContext) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const items = await tx.activity.findMany({
        where: {
          organizationId: ctx.orgId,
          studentId: ctx.userId,
          type: 'NOTE',
          deletedAt: null,
        },
        orderBy: { occurredAt: 'desc' },
        take: 30,
      });
      return { student_id: ctx.userId, feedback: items };
    });
  }

  async getAchievements(ctx: TenantContext) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const items = await tx.activity.findMany({
        where: {
          organizationId: ctx.orgId,
          studentId: ctx.userId,
          type: 'MILESTONE',
          deletedAt: null,
        },
        orderBy: { occurredAt: 'desc' },
        take: 30,
      });
      return { student_id: ctx.userId, achievements: items };
    });
  }
}
