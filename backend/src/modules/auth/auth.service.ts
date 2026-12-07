import { HttpStatus, Injectable } from '@nestjs/common';
import { randomBytes, randomInt } from 'node:crypto';
import { AuditService } from '../../common/audit/audit.service';
import { ApiException } from '../../common/errors/api-error';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { RedisService } from '../../common/redis/redis.service';
import { hashSecret, signJwt, verifySecret } from '../../common/security/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';

const ACCESS_TOKEN_TTL_SEC = 900; // 15 minutes
const REFRESH_TOKEN_TTL_SEC = 30 * 24 * 60 * 60; // 30 days
const OTP_TTL_SEC = 300; // 5 minutes

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  async login(input: {
    email?: string;
    phone?: string;
    password?: string;
    otp?: string;
    branch_id?: string;
  }) {
    const envSuperEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
    const envSuperPass = process.env.SUPER_ADMIN_PASSWORD;
    if (
      envSuperEmail &&
      envSuperPass &&
      input.email?.trim().toLowerCase() === envSuperEmail
    ) {
      if (input.password !== envSuperPass) {
        throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid credentials.');
      }
      const org = await this.prisma.organization.findFirst();
      const branch = org
        ? await this.prisma.branch.findFirst({ where: { organizationId: org.id } })
        : null;
      const superUser = await this.prisma.user.upsert({
        where: { email: envSuperEmail },
        update: {
          fullName: process.env.SUPER_ADMIN_NAME || 'Platform Super Admin',
        },
        create: {
          email: envSuperEmail,
          fullName: process.env.SUPER_ADMIN_NAME || 'Platform Super Admin',
          passwordHash: hashSecret(envSuperPass),
        },
      });
      return this.issueTokenPair({
        userId: superUser.id,
        orgId: org?.id ?? '00000000-0000-0000-0000-000000000001',
        branchId: branch?.id ?? null,
        role: 'HQ_SUPER_ADMIN',
        branchIds: branch ? [branch.id] : [],
      });
    }

    const isDevOtpBypass = process.env.DEVELOPMENT === 'true' && input.otp === '123456';

    let user = await this.prisma.user.findFirst({
      where: input.email ? { email: input.email } : { phone: input.phone },
      include: { memberships: true },
    });

    if (!user && isDevOtpBypass) {
      user = await this.prisma.user.findFirst({
        where: { memberships: { some: {} } },
        include: { memberships: true },
      });
      if (!user) {
        return this.issueTokenPair({
          userId: '00000000-0000-0000-0000-000000000002',
          orgId: '00000000-0000-0000-0000-000000000001',
          branchId: null,
          role: 'PARENT',
          branchIds: [],
        });
      }
    }

    if (!user) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid credentials.');
    }

    if (input.otp) {
      const identifier = input.email ?? input.phone ?? user.id;
      const storedOtp = await this.redis.get(`otp:${identifier}`);
      if (!isDevOtpBypass && (!storedOtp || storedOtp !== input.otp)) {
        throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid or expired OTP.');
      }
      await this.redis.del(`otp:${identifier}`);
    } else if (user.passwordHash) {
      if (!input.password || !verifySecret(input.password, user.passwordHash)) {
        throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid credentials.');
      }
    }

    if (user.memberships.length === 0) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN_ROLE',
        'User has no active organization membership.',
      );
    }

    const activeMembership =
      (input.branch_id
        ? user.memberships.find((m) => m.branchId === input.branch_id)
        : undefined) ?? user.memberships[0];

    const branchIds = user.memberships
      .map((m) => m.branchId)
      .filter((id): id is string => Boolean(id));

    return this.issueTokenPair({
      userId: user.id,
      orgId: activeMembership.organizationId,
      branchId: activeMembership.branchId,
      role: activeMembership.role,
      branchIds,
    });
  }

  async refresh(refreshToken: string) {
    const raw = await this.redis.get(`refresh:${refreshToken}`);
    if (!raw) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHORIZED',
        'Invalid or expired refresh token.',
      );
    }

    await this.redis.del(`refresh:${refreshToken}`);
    const session = JSON.parse(raw) as {
      userId: string;
      orgId: string;
      branchId: string | null;
      role: string;
      branchIds: string[];
    };

    return this.issueTokenPair(session);
  }

  async handleOtp(input: { email?: string; phone?: string; code?: string }) {
    const identifier = (input.email ?? input.phone)!.trim();
    const isDevOtp = process.env.DEVELOPMENT === 'true';

    if (!isDevOtp) {
      const registeredUser = await this.prisma.user.findFirst({
        where: input.email ? { email: identifier } : { phone: identifier },
        include: { memberships: true },
      });

      if (!registeredUser || registeredUser.memberships.length === 0) {
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          'NOT_FOUND',
          input.phone ? 'This phone number is not registered.' : 'This email is not registered.',
        );
      }
    }

    if (!input.code) {
      const code = isDevOtp ? '123456' : String(randomInt(100000, 999999));
      await this.redis.set(`otp:${identifier}`, code, OTP_TTL_SEC);
      return {
        status: 'OTP_DISPATCHED',
        identifier,
        expires_in_seconds: OTP_TTL_SEC,
        ...(process.env.NODE_ENV !== 'production' || isDevOtp ? { dev_otp: code } : {}),
      };
    }

    return this.login({
      email: input.email ? identifier : undefined,
      phone: input.phone ? identifier : undefined,
      otp: input.code,
    });
  }

  async acceptInvite(input: {
    email?: string;
    phone?: string;
    full_name: string;
    password: string;
    pin?: string;
    invite_token?: string;
  }) {
    const existing = await this.prisma.user.findFirst({
      where: input.email ? { email: input.email } : { phone: input.phone },
      include: { memberships: true },
    });

    if (!existing) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Invited user record not found.',
      );
    }

    const updated = await this.prisma.user.update({
      where: { id: existing.id },
      data: {
        fullName: input.full_name,
        passwordHash: hashSecret(input.password),
        ...(input.pin ? { pinHash: hashSecret(input.pin) } : {}),
      },
      include: { memberships: true },
    });

    const activeMembership = updated.memberships[0];
    if (!activeMembership) {
      return { status: 'SIGNED_UP', user_id: updated.id };
    }

    const branchIds = updated.memberships
      .map((m) => m.branchId)
      .filter((id): id is string => Boolean(id));

    const tokens = await this.issueTokenPair({
      userId: updated.id,
      orgId: activeMembership.organizationId,
      branchId: activeMembership.branchId,
      role: activeMembership.role,
      branchIds,
    });

    return {
      status: 'SIGNED_UP',
      ...tokens,
    };
  }

  async staffPinSwitch(ctx: TenantContext, input: { pin: string; device_id: string }) {
    const memberships = await this.prisma.withTenantContext(ctx, (tx) =>
      tx.membership.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          role: { in: ['TEACHER', 'STAFF', 'BRANCH_ADMIN'] },
        },
        include: { user: true },
      }),
    );

    const matched = memberships.find(
      (m) => m.user.pinHash && verifySecret(input.pin, m.user.pinHash),
    );

    if (!matched) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid staff PIN.');
    }

    const accessToken = signJwt(
      {
        sub: matched.userId,
        org_id: matched.organizationId,
        branch_id: matched.branchId,
        role: matched.role,
        branch_ids: matched.branchId ? [matched.branchId] : [],
      },
      ACCESS_TOKEN_TTL_SEC,
    );

    await this.prisma.deviceSession.upsert({
      where: {
        userId_deviceId: {
          userId: matched.userId,
          deviceId: input.device_id,
        },
      },
      update: { lastSeen: new Date() },
      create: {
        userId: matched.userId,
        deviceId: input.device_id,
        platform: 'kiosk',
      },
    });

    await this.audit.log(ctx, {
      entityType: 'user',
      entityId: matched.userId,
      action: 'STAFF_PIN_SWITCH',
      deviceId: input.device_id,
      afterState: { staff_id: matched.userId, role: matched.role },
    });

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_SEC,
      staff: {
        id: matched.userId,
        full_name: matched.user.fullName,
        role: matched.role,
        assigned_room_ids: matched.assignedRoomIds,
      },
      device_id: input.device_id,
    };
  }

  async getMe(ctx: TenantContext) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: ctx.userId },
        select: { id: true, email: true, phone: true, fullName: true, createdAt: true },
      });

      const memberships = await tx.membership.findMany({
        where: { userId: ctx.userId, organizationId: ctx.orgId },
      });

      const organization = await tx.organization.findUnique({
        where: { id: ctx.orgId },
        select: { id: true, name: true },
      });

      const branch = ctx.branchId
        ? await tx.branch.findUnique({
            where: { id: ctx.branchId },
            select: { id: true, name: true, settings: true },
          })
        : null;

      const activeMembership =
        memberships.find((m) => m.branchId === ctx.branchId && m.role === ctx.role) ??
        memberships[0];

      const guardianship =
        ctx.role === 'PARENT'
          ? await tx.guardianship.findFirst({
              where: { guardianId: ctx.userId, organizationId: ctx.orgId },
              orderBy: { approvedByAdmin: 'desc' },
            })
          : null;

      return {
        user,
        organization_id: ctx.orgId,
        organization_name: organization?.name ?? null,
        branch_id: ctx.branchId,
        branch_name: branch?.name ?? null,
        role: ctx.role,
        parent_relation: guardianship?.relation ?? null,
        assigned_room_ids: activeMembership?.assignedRoomIds ?? [],
        branch_ids: ctx.branchIds,
        feature_flags: branch?.settings ?? {},
      };
    });
  }

  async updateMe(
    ctx: TenantContext,
    input: { full_name?: string; phone?: string; email?: string },
  ) {
    return this.prisma.user.update({
      where: { id: ctx.userId },
      data: {
        ...(input.full_name !== undefined ? { fullName: input.full_name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
      },
      select: { id: true, email: true, phone: true, fullName: true },
    });
  }

  async registerDevice(
    ctx: TenantContext,
    input: { device_id: string; platform: string; push_token?: string },
  ) {
    return this.prisma.deviceSession.upsert({
      where: {
        userId_deviceId: {
          userId: ctx.userId,
          deviceId: input.device_id,
        },
      },
      update: {
        platform: input.platform,
        pushToken: input.push_token ?? null,
        lastSeen: new Date(),
      },
      create: {
        userId: ctx.userId,
        deviceId: input.device_id,
        platform: input.platform,
        pushToken: input.push_token ?? null,
      },
    });
  }

  private async issueTokenPair(session: {
    userId: string;
    orgId: string;
    branchId: string | null;
    role: string;
    branchIds: string[];
  }) {
    const accessToken = signJwt(
      {
        sub: session.userId,
        org_id: session.orgId,
        branch_id: session.branchId,
        role: session.role,
        branch_ids: session.branchIds,
      },
      ACCESS_TOKEN_TTL_SEC,
    );

    const refreshToken = randomBytes(32).toString('hex');
    await this.redis.set(
      `refresh:${refreshToken}`,
      JSON.stringify(session),
      REFRESH_TOKEN_TTL_SEC,
    );

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_SEC,
    };
  }
}
