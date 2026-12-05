import { HttpStatus, Injectable } from '@nestjs/common';
import { InvoiceStatus, LedgerEntryType, Prisma } from '@prisma/client';
import { ApiException } from '../../common/errors/api-error';
import { verifyHmacSignature } from '../../common/security/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.module';

@Injectable()
export class WebhooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async handleProviderWebhook(
    provider: string,
    signature: string | undefined,
    payload: Record<string, unknown>,
  ) {
    const normalizedProvider = provider.toLowerCase();
    if (!['stripe', 'razorpay'].includes(normalizedProvider)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Unsupported PSP.');
    }

    const secret =
      normalizedProvider === 'razorpay'
        ? process.env.RAZORPAY_WEBHOOK_SECRET
        : process.env.STRIPE_WEBHOOK_SECRET;

    if (secret) {
      if (!signature || !verifyHmacSignature(JSON.stringify(payload), signature, secret)) {
        throw new ApiException(
          HttpStatus.UNAUTHORIZED,
          'UNAUTHORIZED',
          'Invalid webhook signature.',
        );
      }
    }

    const providerEventId = String(
      payload.id ?? payload.event_id ?? payload.provider_event_id ?? '',
    );
    if (!providerEventId) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_ERROR',
        'Missing provider_event_id.',
      );
    }

    const existing = await this.prisma.webhookEvent.findUnique({
      where: {
        provider_providerEventId: {
          provider: normalizedProvider,
          providerEventId,
        },
      },
    });

    if (existing) {
      return { status: 'DUPLICATE', provider: normalizedProvider, provider_event_id: providerEventId };
    }

    await this.prisma.webhookEvent.create({
      data: {
        provider: normalizedProvider,
        providerEventId,
        payload: payload as Prisma.InputJsonValue,
      },
    });

    const eventType = String(payload.event ?? payload.type ?? '');
    const invoiceId = payload.invoice_id ? String(payload.invoice_id) : undefined;
    const payerId = payload.payer_id ? String(payload.payer_id) : undefined;
    const amountMinor = payload.amount_minor ? BigInt(Number(payload.amount_minor)) : undefined;

    if (
      (eventType === 'payment.captured' || eventType === 'payment_intent.succeeded') &&
      invoiceId
    ) {
      const invoice = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
      if (invoice) {
        await this.prisma.$transaction(async (tx) => {
          await tx.payment.create({
            data: {
              organizationId: invoice.organizationId,
              branchId: invoice.branchId,
              invoiceId: invoice.id,
              payerId: payerId ?? invoice.studentId,
              amountMinor: amountMinor ?? invoice.totalMinor,
              providerRef: providerEventId,
              status: 'SETTLED',
            },
          });

          await tx.invoice.update({
            where: { id: invoice.id },
            data: { status: InvoiceStatus.PAID },
          });

          await tx.ledgerEntry.create({
            data: {
              organizationId: invoice.organizationId,
              branchId: invoice.branchId,
              invoiceId: invoice.id,
              payerId: payerId ?? invoice.studentId,
              entryType: LedgerEntryType.CREDIT,
              amountMinor: amountMinor ?? invoice.totalMinor,
              currency: invoice.currency,
              reason: `PSP webhook settlement (${normalizedProvider})`,
            },
          });
        });

        this.realtime.emit('invoice.updated', invoice.organizationId, invoice.branchId, {
          invoice_id: invoice.id,
          status: 'PAID',
        });
      }
    }

    return {
      status: 'PROCESSED',
      provider: normalizedProvider,
      provider_event_id: providerEventId,
    };
  }
}
