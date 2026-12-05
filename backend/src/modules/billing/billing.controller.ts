import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { Tenant } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/guards/rbac.guard';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  AttendanceChargesSchema,
  AutopayConfigSchema,
  CreateChargeSchema,
  CreateTuitionPlanSchema,
  ImportRatesSchema,
  LateFeeSchema,
} from './billing.schemas';
import { BillingService } from './billing.service';

@Controller('billing')
@Roles('HQ_SUPER_ADMIN', 'BRANCH_ADMIN', 'ACCOUNTANT')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Post('plans')
  @HttpCode(HttpStatus.CREATED)
  createPlan(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(CreateTuitionPlanSchema))
    body: ReturnType<typeof CreateTuitionPlanSchema.parse>,
  ) {
    return this.billingService.createPlan(ctx, body);
  }

  @Post('rates/import')
  @HttpCode(HttpStatus.OK)
  importRates(
    @Tenant() ctx: TenantContext,
    @Query('dry_run') dryRun: string | undefined,
    @Body(new ZodValidationPipe(ImportRatesSchema))
    body: ReturnType<typeof ImportRatesSchema.parse>,
  ) {
    return this.billingService.importRates(ctx, body.csv, dryRun === 'true');
  }

  @Post('charges')
  @HttpCode(HttpStatus.CREATED)
  createCharge(
    @Tenant() ctx: TenantContext,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(CreateChargeSchema))
    body: ReturnType<typeof CreateChargeSchema.parse>,
  ) {
    return this.billingService.createCharge(ctx, idempotencyKey, body);
  }

  @Post('charges/attendance')
  @HttpCode(HttpStatus.CREATED)
  createAttendanceCharge(
    @Tenant() ctx: TenantContext,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(AttendanceChargesSchema))
    body: ReturnType<typeof AttendanceChargesSchema.parse>,
  ) {
    return this.billingService.createAttendanceCharge(ctx, idempotencyKey, body);
  }

  @Post('late-fees')
  @HttpCode(HttpStatus.CREATED)
  applyLateFee(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(LateFeeSchema)) body: ReturnType<typeof LateFeeSchema.parse>,
  ) {
    return this.billingService.applyLateFee(ctx, body);
  }

  @Get('invoices')
  listInvoices(
    @Tenant() ctx: TenantContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.billingService.listInvoices(ctx, Number(page) || 1, Number(pageSize) || 25);
  }

  @Post('autopay')
  @HttpCode(HttpStatus.OK)
  autopay(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(AutopayConfigSchema))
    body: ReturnType<typeof AutopayConfigSchema.parse>,
  ) {
    return this.billingService.runAutopay(ctx, body);
  }

  @Get('exports/:type')
  exportReport(@Tenant() ctx: TenantContext, @Param('type') type: 'tax' | 'settlement') {
    return this.billingService.exportReport(ctx, type);
  }
}
