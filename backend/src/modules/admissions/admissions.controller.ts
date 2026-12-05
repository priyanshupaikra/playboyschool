import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Tenant } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/guards/rbac.guard';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  ConvertInquirySchema,
  CreateInquirySchema,
  CreatePacketSchema,
  SendOfferSchema,
  UpdateInquiryStageSchema,
} from './admissions.schemas';
import { AdmissionsService } from './admissions.service';

@Controller('admissions')
@Roles('HQ_SUPER_ADMIN', 'BRANCH_ADMIN')
export class AdmissionsController {
  constructor(private readonly admissionsService: AdmissionsService) {}

  @Get('dashboard')
  dashboard(@Tenant() ctx: TenantContext) {
    return this.admissionsService.getDashboard(ctx);
  }

  @Get('inquiries')
  listInquiries(
    @Tenant() ctx: TenantContext,
    @Query('stage') stage?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.admissionsService.listInquiries(
      ctx,
      stage,
      Number(page) || 1,
      Number(pageSize) || 25,
    );
  }

  @Post('inquiries')
  @HttpCode(HttpStatus.CREATED)
  createInquiry(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(CreateInquirySchema))
    body: ReturnType<typeof CreateInquirySchema.parse>,
  ) {
    return this.admissionsService.createInquiry(ctx, body);
  }

  @Patch('inquiries/:id/stage')
  updateStage(
    @Tenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateInquiryStageSchema))
    body: ReturnType<typeof UpdateInquiryStageSchema.parse>,
  ) {
    return this.admissionsService.updateStage(ctx, id, body.stage);
  }

  @Get('waitlist')
  waitlist(@Tenant() ctx: TenantContext) {
    return this.admissionsService.getWaitlist(ctx);
  }

  @Post('offers')
  @HttpCode(HttpStatus.CREATED)
  sendOffer(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(SendOfferSchema)) body: ReturnType<typeof SendOfferSchema.parse>,
  ) {
    return this.admissionsService.sendOffer(ctx, body);
  }

  @Post(':id/convert')
  @HttpCode(HttpStatus.CREATED)
  convert(
    @Tenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ConvertInquirySchema))
    body: ReturnType<typeof ConvertInquirySchema.parse>,
  ) {
    return this.admissionsService.convertToStudent(ctx, id, body);
  }

  @Get('packets')
  listPackets(@Tenant() ctx: TenantContext) {
    return this.admissionsService.listPackets(ctx);
  }

  @Post('packets')
  @HttpCode(HttpStatus.CREATED)
  createPacket(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(CreatePacketSchema))
    body: ReturnType<typeof CreatePacketSchema.parse>,
  ) {
    return this.admissionsService.createPacket(ctx, body);
  }
}
