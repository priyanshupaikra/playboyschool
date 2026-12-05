import { HttpStatus, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ApiException } from '../../common/errors/api-error';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { hashSecret } from '../../common/security/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SuperAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [organizations, branches, users, students, rooms, invoices] = await Promise.all([
      this.prisma.organization.count(),
      this.prisma.branch.count(),
      this.prisma.user.count(),
      this.prisma.student.count(),
      this.prisma.room.count(),
      this.prisma.invoice.count(),
    ]);

    return {
      kpis: {
        organizations,
        branches,
        users,
        students,
        rooms,
        invoices,
      },
    };
  }

  async listSchools() {
    const orgs = await this.prisma.organization.findMany({
      include: {
        branches: {
          include: {
            rooms: true,
            _count: {
              select: { students: true, memberships: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      schools: orgs.map((org) => ({
        id: org.id,
        name: org.name,
        region_pack: org.regionPack,
        timezone: org.timezone,
        currency: org.currency,
        created_at: org.createdAt,
        branches: org.branches.map((b) => ({
          id: b.id,
          name: b.name,
          room_count: b.rooms.length,
          student_count: b._count.students,
          staff_and_member_count: b._count.memberships,
          rooms: b.rooms.map((r) => ({
            id: r.id,
            name: r.name,
            age_band: r.ageBand,
            capacity: r.capacity,
            max_ratio: r.maxRatio,
          })),
        })),
      })),
    };
  }

  async onboardSchool(
    ctx: TenantContext,
    input: {
      school_name: string;
      region_pack: string;
      timezone: string;
      currency: string;
      branch_name: string;
      quiet_hours_start: string;
      quiet_hours_end: string;
      rooms: Array<{ name: string; age_band: string; capacity: number; max_ratio: number }>;
      admin_name: string;
      admin_email: string;
      admin_password: string;
    },
  ) {
    const existingAdmin = await this.prisma.user.findUnique({
      where: { email: input.admin_email },
    });
    if (existingAdmin) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'VALIDATION_ERROR',
        'A user with this admin email already exists.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: input.school_name,
          regionPack: input.region_pack,
          timezone: input.timezone,
          currency: input.currency,
        },
      });

      const branch = await tx.branch.create({
        data: {
          organizationId: org.id,
          name: input.branch_name,
          settings: {
            quick_scan: true,
            quiet_hours: {
              start: input.quiet_hours_start,
              end: input.quiet_hours_end,
            },
          },
        },
      });

      await tx.$executeRaw`SELECT set_config('app.org_id', ${org.id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.branch_id', ${branch.id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.role', 'HQ_SUPER_ADMIN', true)`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${ctx.userId}, true)`;

      const createdRooms = [];
      for (const r of input.rooms) {
        createdRooms.push(
          await tx.room.create({
            data: {
              organizationId: org.id,
              branchId: branch.id,
              name: r.name,
              ageBand: r.age_band,
              capacity: r.capacity,
              maxRatio: r.max_ratio,
            },
          }),
        );
      }

      const adminUser = await tx.user.create({
        data: {
          fullName: input.admin_name,
          email: input.admin_email,
          passwordHash: hashSecret(input.admin_password),
        },
      });

      await tx.membership.create({
        data: {
          userId: adminUser.id,
          organizationId: org.id,
          branchId: branch.id,
          role: Role.BRANCH_ADMIN,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: org.id,
          branchId: branch.id,
          actorId: ctx.userId,
          actorRole: ctx.role,
          entityType: 'organization',
          entityId: org.id,
          action: 'PLAY_SCHOOL_ONBOARDED',
          afterState: {
            school_name: org.name,
            branch_name: branch.name,
            room_count: createdRooms.length,
            admin_email: adminUser.email,
          },
        },
      });

      return {
        organization: org,
        branch,
        rooms: createdRooms,
        admin: {
          id: adminUser.id,
          full_name: adminUser.fullName,
          email: adminUser.email,
        },
      };
    });
  }

  async addBranch(
    ctx: TenantContext,
    orgId: string,
    input: { name: string; quick_scan: boolean },
  ) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'School not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      const branch = await tx.branch.create({
        data: {
          organizationId: org.id,
          name: input.name,
          settings: {
            quick_scan: input.quick_scan,
            quiet_hours: { start: '21:00', end: '07:00' },
          },
        },
      });

      await tx.$executeRaw`SELECT set_config('app.org_id', ${org.id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.branch_id', ${branch.id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.role', 'HQ_SUPER_ADMIN', true)`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${ctx.userId}, true)`;

      await tx.auditLog.create({
        data: {
          organizationId: org.id,
          branchId: branch.id,
          actorId: ctx.userId,
          actorRole: ctx.role,
          entityType: 'branch',
          entityId: branch.id,
          action: 'BRANCH_CREATED',
          afterState: { name: branch.name },
        },
      });

      return branch;
    });
  }

  async listUsers() {
    const users = await this.prisma.user.findMany({
      include: {
        memberships: {
          include: {
            organization: { select: { name: true } },
            branch: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return {
      users: users.map((u) => ({
        id: u.id,
        full_name: u.fullName,
        email: u.email,
        created_at: u.createdAt,
        memberships: u.memberships.map((m) => ({
          role: m.role,
          organization: m.organization.name,
          branch: m.branch?.name ?? 'All Branches',
        })),
      })),
    };
  }

  async createUser(
    ctx: TenantContext,
    input: {
      full_name: string;
      email: string;
      password: string;
      organization_id: string;
      branch_id?: string;
      role: Role;
      pin?: string;
    },
  ) {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ApiException(HttpStatus.CONFLICT, 'VALIDATION_ERROR', 'Email already in use.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.org_id', ${input.organization_id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.branch_id', ${input.branch_id ?? ''}, true)`;
      await tx.$executeRaw`SELECT set_config('app.role', 'HQ_SUPER_ADMIN', true)`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${ctx.userId}, true)`;

      const user = await tx.user.create({
        data: {
          fullName: input.full_name,
          email: input.email,
          passwordHash: hashSecret(input.password),
          pinHash: input.pin ? hashSecret(input.pin) : null,
        },
      });

      await tx.membership.create({
        data: {
          userId: user.id,
          organizationId: input.organization_id,
          branchId: input.branch_id ?? null,
          role: input.role,
        },
      });

      return {
        id: user.id,
        full_name: user.fullName,
        email: user.email,
        role: input.role,
      };
    });
  }

  async listAuditLogs() {
    const logs = await this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { logs };
  }
}
