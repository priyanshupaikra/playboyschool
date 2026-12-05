import { HttpStatus, Injectable } from '@nestjs/common';
import { InvoiceStatus, LedgerEntryType } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { ApiException } from '../../common/errors/api-error';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { RedisService } from '../../common/redis/redis.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.module';

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly realtime: RealtimeService,
  ) {}

  async createPlan(
    ctx: TenantContext,
    input: { name: string; frequency: string; amount_minor: number; currency: string },
  ) {
    if (!ctx.branchId) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Branch context required.');
    }
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const plan = await tx.tuitionPlan.create({
        data: {
          organizationId: ctx.orgId,
          branchId: ctx.branchId!,
          name: input.name,
          frequency: input.frequency,
          amountMinor: BigInt(input.amount_minor),
          currency: input.currency,
        },
      });
      return {
        ...plan,
        amount_minor: Number(plan.amountMinor),
        amountMinor: undefined,
      };
    });
  }

  async importRates(ctx: TenantContext, csv: string, dryRun: boolean) {
    const lines = csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: Array<{ name: string; frequency: string; amount_minor: number; currency: string }> =
      [];

    for (const line of lines.slice(1)) {
      const [name, frequency, amountStr, currency] = line.split(',').map((s) => s.trim());
      if (!name || !amountStr) continue;
      parsed.push({
        name,
        frequency: frequency || 'MONTHLY',
        amount_minor: Number(amountStr) || 0,
        currency: currency || 'INR',
      });
    }

    if (dryRun) {
      return { dry_run: true, valid_rows: parsed.length, preview: parsed };
    }

    const created = [];
    for (const row of parsed) {
      created.push(await this.createPlan(ctx, row));
    }
    return { dry_run: false, imported_count: created.length, plans: created };
  }

  async createCharge(
    ctx: TenantContext,
    idempotencyKey: string | undefined,
    input: {
      student_id: string;
      payer_id: string;
      description: string;
      amount_minor: number;
      currency: string;
      due_date?: string;
    },
  ) {
    if (!idempotencyKey) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Idempotency-Key header is required.',
      );
    }

    const cacheKey = `idem:charge:${ctx.orgId}:${idempotencyKey}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    if (!ctx.branchId) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Branch context required.');
    }

    const result = await this.prisma.withTenantContext(ctx, async (tx) => {
      const dueDate = input.due_date ? new Date(input.due_date) : new Date();
      const invoice = await tx.invoice.create({
        data: {
          organizationId: ctx.orgId,
          branchId: ctx.branchId!,
          studentId: input.student_id,
          status: InvoiceStatus.ISSUED,
          totalMinor: BigInt(input.amount_minor),
          currency: input.currency,
          dueDate,
          lines: {
            create: {
              description: input.description,
              amountMinor: BigInt(input.amount_minor),
            },
          },
        },
        include: { lines: true },
      });

      const ledger = await tx.ledgerEntry.create({
        data: {
          organizationId: ctx.orgId,
          branchId: ctx.branchId!,
          invoiceId: invoice.id,
          payerId: input.payer_id,
          entryType: LedgerEntryType.DEBIT,
          amountMinor: BigInt(input.amount_minor),
          currency: input.currency,
          reason: input.description,
        },
      });

      await this.audit.logTx(tx, ctx, {
        entityType: 'invoice',
        entityId: invoice.id,
        action: 'LEDGER_DEBIT_POSTED',
        afterState: { amount_minor: input.amount_minor, payer_id: input.payer_id },
      });

      this.realtime.emit('invoice.updated', ctx.orgId, ctx.branchId, {
        invoice_id: invoice.id,
        status: invoice.status,
      });

      return {
        invoice: this.serializeInvoice(invoice),
        ledger_entry_id: ledger.id,
      };
    });

    await this.redis.set(cacheKey, JSON.stringify(result), 86400);
    return result;
  }

  async createAttendanceCharge(
    ctx: TenantContext,
    idempotencyKey: string | undefined,
    input: {
      student_id: string;
      payer_id: string;
      overtime_minutes: number;
      rate_per_minute_minor: number;
      currency: string;
    },
  ) {
    const amountMinor = input.overtime_minutes * input.rate_per_minute_minor;
    return this.createCharge(ctx, idempotencyKey ?? `att-${input.student_id}-${Date.now()}`, {
      student_id: input.student_id,
      payer_id: input.payer_id,
      description: `Overtime pickup (${input.overtime_minutes} mins)`,
      amount_minor: amountMinor,
      currency: input.currency,
    });
  }

  async applyLateFee(
    ctx: TenantContext,
    input: { invoice_id: string; amount_minor: number; reason: string },
  ) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id: input.invoice_id, organizationId: ctx.orgId },
      });
      if (!invoice) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Invoice not found.');
      }

      const newTotal = invoice.totalMinor + BigInt(input.amount_minor);
      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          totalMinor: newTotal,
          status: InvoiceStatus.OVERDUE,
          lines: {
            create: {
              description: input.reason,
              amountMinor: BigInt(input.amount_minor),
            },
          },
        },
        include: { lines: true },
      });

      const primaryGuardian = await tx.guardianship.findFirst({
        where: { studentId: invoice.studentId, isPrimary: true },
      });

      await tx.ledgerEntry.create({
        data: {
          organizationId: ctx.orgId,
          branchId: invoice.branchId,
          invoiceId: invoice.id,
          payerId: primaryGuardian?.guardianId ?? ctx.userId,
          entryType: LedgerEntryType.DEBIT,
          amountMinor: BigInt(input.amount_minor),
          currency: invoice.currency,
          reason: input.reason,
        },
      });

      await this.audit.logTx(tx, ctx, {
        entityType: 'invoice',
        entityId: invoice.id,
        action: 'LATE_FEE_APPLIED',
        afterState: { added_minor: input.amount_minor, total_minor: Number(newTotal) },
      });

      return this.serializeInvoice(updated);
    });
  }

  async listInvoices(ctx: TenantContext, page = 1, pageSize = 25) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const where = {
        organizationId: ctx.orgId,
        ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
      };

      const [items, total] = await Promise.all([
        tx.invoice.findMany({
          where,
          include: { lines: true, payments: true },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        tx.invoice.count({ where }),
      ]);

      return {
        items: items.map((inv) => this.serializeInvoice(inv)),
        total,
        page,
        page_size: pageSize,
      };
    });
  }

  async runAutopay(ctx: TenantContext, input: { invoice_id?: string; trigger_now: boolean }) {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const invoices = await tx.invoice.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          ...(input.invoice_id ? { id: input.invoice_id } : {}),
          status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.OVERDUE] },
        },
      });

      const attempts = [];
      for (const inv of invoices) {
        if (!input.trigger_now) continue;
        const attempt = await tx.autopayAttempt.create({
          data: {
            invoiceId: inv.id,
            attemptNumber: 1,
            status: 'SCHEDULED',
          },
        });
        attempts.push(attempt);
      }

      return {
        queued_count: attempts.length,
        attempts,
      };
    });
  }

  async exportReport(ctx: TenantContext, type: 'tax' | 'settlement') {
    return this.prisma.withTenantContext(ctx, async (tx) => {
      const payments = await tx.payment.findMany({
        where: {
          organizationId: ctx.orgId,
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
          status: 'SETTLED',
        },
        orderBy: { createdAt: 'desc' },
      });

      const totalMinor = payments.reduce((sum, p) => sum + Number(p.amountMinor), 0);
      return {
        report_type: type,
        generated_at: new Date().toISOString(),
        payment_count: payments.length,
        total_minor: totalMinor,
      };
    });
  }

  serializeInvoice(inv: {
    id: string;
    organizationId: string;
    branchId: string;
    studentId: string;
    status: InvoiceStatus;
    totalMinor: bigint;
    currency: string;
    dueDate: Date;
    createdAt: Date;
    lines?: Array<{ id: string; description: string; amountMinor: bigint }>;
    payments?: Array<{ id: string; amountMinor: bigint; status: string; createdAt: Date }>;
  }) {
    return {
      id: inv.id,
      organization_id: inv.organizationId,
      branch_id: inv.branchId,
      student_id: inv.studentId,
      status: inv.status,
      total_minor: Number(inv.totalMinor),
      currency: inv.currency,
      due_date: inv.dueDate.toISOString().slice(0, 10),
      created_at: inv.createdAt.toISOString(),
      ...(inv.lines
        ? {
            lines: inv.lines.map((l) => ({
              id: l.id,
              description: l.description,
              amount_minor: Number(l.amountMinor),
            })),
          }
        : {}),
      ...(inv.payments
        ? {
            payments: inv.payments.map((p) => ({
              id: p.id,
              amount_minor: Number(p.amountMinor),
              status: p.status,
              created_at: p.createdAt.toISOString(),
            })),
          }
        : {}),
    };
  }
}
