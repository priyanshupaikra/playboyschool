import { Injectable } from '@nestjs/common';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getRatios(ctx: TenantContext, branchOverride?: string) {
    const targetBranch =
      ctx.role === 'HQ_SUPER_ADMIN' && branchOverride ? branchOverride : ctx.branchId;

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const rooms = await tx.room.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(targetBranch ? { branchId: targetBranch } : {}),
        },
        include: {
          assignments: {
            where: { assignedTo: null },
            select: { studentId: true },
          },
        },
      });

      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);

      const results = await Promise.all(
        rooms.map(async (room) => {
          const studentIds = room.assignments.map((a) => a.studentId);
          // Latest attendance event today per student in this room
          const events = await tx.attendanceEvent.findMany({
            where: {
              organizationId: ctx.orgId,
              branchId: room.branchId,
              roomId: room.id,
              studentId: { in: studentIds.length ? studentIds : ['00000000-0000-0000-0000-000000000000'] },
              occurredAt: { gte: todayStart },
            },
            orderBy: { occurredAt: 'desc' },
          });

          const latestByStudent = new Map<string, string>();
          for (const ev of events) {
            if (!latestByStudent.has(ev.studentId)) {
              latestByStudent.set(ev.studentId, ev.type);
            }
          }

          let checkedInCount = 0;
          for (const type of latestByStudent.values()) {
            if (type === 'CHECK_IN' || type === 'TRANSFER_IN') {
              checkedInCount++;
            }
          }

          const activeStaff = await tx.timeEntry.count({
            where: {
              organizationId: ctx.orgId,
              branchId: room.branchId,
              roomId: room.id,
              clockOut: null,
              staff: { isQualified: true },
            },
          });

          const ratio =
            activeStaff > 0 ? Number((checkedInCount / activeStaff).toFixed(2)) : checkedInCount;
          const breach =
            checkedInCount > 0 && (activeStaff === 0 || checkedInCount / activeStaff > room.maxRatio);

          return {
            room_id: room.id,
            room_name: room.name,
            branch_id: room.branchId,
            children: checkedInCount,
            staff_qualified: activeStaff,
            ratio,
            max_ratio: room.maxRatio,
            breach,
          };
        }),
      );

      return { rooms: results };
    });
  }

  async getActivitiesSummary(ctx: TenantContext, dateParam?: string) {
    const targetDate = dateParam ? new Date(dateParam) : new Date();
    const start = new Date(targetDate);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);

    return this.prisma.withTenantContext(ctx, async (tx) => {
      const activities = await tx.activity.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          deletedAt: null,
          occurredAt: { gte: start, lt: end },
        },
        select: { roomId: true, type: true },
      });

      const byRoom: Record<string, Record<string, number>> = {};
      const totals: Record<string, number> = {};

      for (const act of activities) {
        if (!byRoom[act.roomId]) byRoom[act.roomId] = {};
        byRoom[act.roomId][act.type] = (byRoom[act.roomId][act.type] ?? 0) + 1;
        totals[act.type] = (totals[act.type] ?? 0) + 1;
      }

      return {
        date: start.toISOString().slice(0, 10),
        total_count: activities.length,
        by_type: totals,
        by_room: byRoom,
      };
    });
  }

  async getUpcomingBirthdays(ctx: TenantContext, days = 14) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const students = await tx.student.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          status: 'ACTIVE',
        },
        select: { id: true, firstName: true, lastName: true, dob: true, branchId: true },
      });

      const now = new Date();
      const upcoming = students
        .map((s) => {
          const nextBday = new Date(
            Date.UTC(now.getUTCFullYear(), s.dob.getUTCMonth(), s.dob.getUTCDate()),
          );
          if (nextBday < new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))) {
            nextBday.setUTCFullYear(nextBday.getUTCFullYear() + 1);
          }
          const diffDays = Math.round(
            (nextBday.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
          );
          return {
            student_id: s.id,
            first_name: s.firstName,
            last_name: s.lastName,
            dob: s.dob.toISOString().slice(0, 10),
            days_until: diffDays,
          };
        })
        .filter((s) => s.days_until >= 0 && s.days_until <= days)
        .sort((a, b) => a.days_until - b.days_until);

      return { days, birthdays: upcoming };
    });
  }
}
