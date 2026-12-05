import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TenantContext } from '../middleware/tenant-context.middleware';

export interface AuditEntryInput {
  entityType: string;
  entityId: string;
  action: string;
  beforeState?: Prisma.InputJsonValue;
  afterState?: Prisma.InputJsonValue;
  reason?: string;
  ipAddress?: string;
  deviceId?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async logTx(
    tx: Prisma.TransactionClient,
    ctx: TenantContext,
    entry: AuditEntryInput,
  ) {
    return tx.auditLog.create({
      data: {
        organizationId: ctx.orgId,
        branchId: ctx.branchId,
        actorId: ctx.userId,
        actorRole: ctx.role,
        entityType: entry.entityType,
        entityId: entry.entityId,
        action: entry.action,
        beforeState: entry.beforeState,
        afterState: entry.afterState,
        reason: entry.reason,
        ipAddress: entry.ipAddress,
        deviceId: entry.deviceId,
      },
    });
  }

  async log(ctx: TenantContext, entry: AuditEntryInput) {
    return this.prisma.withTenantContext(ctx, (tx) => this.logTx(tx, ctx, entry));
  }
}
