import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { TenantContext } from '../common/middleware/tenant-context.middleware';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Executes a callback inside a transaction with PostgreSQL RLS session variables set.
   * Ensures every query is scoped by organization_id, branch_id, role, and user_id.
   */
  async withTenantContext<T>(
    ctx: TenantContext,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.org_id', ${ctx.orgId}, true)`;
      await tx.$executeRaw`SELECT set_config('app.branch_id', ${ctx.branchId ?? ''}, true)`;
      await tx.$executeRaw`SELECT set_config('app.role', ${ctx.role}, true)`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${ctx.userId}, true)`;
      return fn(tx);
    });
  }
}
