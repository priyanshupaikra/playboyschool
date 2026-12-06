import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Tenant } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/guards/rbac.guard';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  AbsentSchema,
  CheckInSchema,
  CheckOutSchema,
  TeacherSyncSchema,
  TransferSchema,
  VerifyPickupSchema,
} from './attendance.schemas';
import { AttendanceService } from './attendance.service';

@Controller()
@Roles('HQ_SUPER_ADMIN', 'BRANCH_ADMIN', 'TEACHER', 'STAFF')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('teacher/bootstrap')
  bootstrap(@Tenant() ctx: TenantContext) {
    return this.attendanceService.getTeacherBootstrap(ctx);
  }

  @Get('teacher/changes')
  changes(@Tenant() ctx: TenantContext, @Query('cursor') cursor?: string) {
    return this.attendanceService.getTeacherChanges(ctx, cursor);
  }

  @Post('teacher/sync')
  @HttpCode(HttpStatus.OK)
  sync(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(TeacherSyncSchema))
    body: ReturnType<typeof TeacherSyncSchema.parse>,
  ) {
    return this.attendanceService.syncEvents(ctx, body.events);
  }

  @Get('teacher/rooms')
  rooms(@Tenant() ctx: TenantContext) {
    return this.attendanceService.getTeacherRooms(ctx);
  }

  @Post('teacher/join-class')
  @HttpCode(HttpStatus.OK)
  joinClass(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(z.object({ class_code: z.string().min(4) })))
    body: { class_code: string },
  ) {
    return this.attendanceService.joinClassByCode(ctx, body.class_code);
  }

  @Get('teacher/rooms/:id/roster')
  roster(@Tenant() ctx: TenantContext, @Param('id') id: string) {
    return this.attendanceService.getRoomRoster(ctx, id);
  }

  @Get('teacher/rooms/:id/ratio')
  ratio(@Tenant() ctx: TenantContext, @Param('id') id: string) {
    return this.attendanceService.getRoomRatio(ctx, id);
  }

  @Post('attendance/check-in')
  @HttpCode(HttpStatus.CREATED)
  checkIn(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(CheckInSchema)) body: ReturnType<typeof CheckInSchema.parse>,
  ) {
    return this.attendanceService.checkIn(ctx, body);
  }

  @Post('attendance/check-out')
  @HttpCode(HttpStatus.OK)
  checkOut(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(CheckOutSchema)) body: ReturnType<typeof CheckOutSchema.parse>,
  ) {
    return this.attendanceService.checkOut(ctx, body);
  }

  @Post('attendance/transfer')
  @HttpCode(HttpStatus.OK)
  transfer(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(TransferSchema)) body: ReturnType<typeof TransferSchema.parse>,
  ) {
    return this.attendanceService.transfer(ctx, body);
  }

  @Post('attendance/absent')
  @HttpCode(HttpStatus.CREATED)
  absent(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(AbsentSchema)) body: ReturnType<typeof AbsentSchema.parse>,
  ) {
    return this.attendanceService.markAbsent(ctx, body);
  }

  @Get('attendance/today')
  today(@Tenant() ctx: TenantContext, @Query('room') room?: string) {
    return this.attendanceService.getTodayAttendance(ctx, room);
  }

  @Post('pickups/verify')
  @HttpCode(HttpStatus.OK)
  verifyPickup(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(VerifyPickupSchema))
    body: ReturnType<typeof VerifyPickupSchema.parse>,
  ) {
    return this.attendanceService.verifyPickup(ctx, body);
  }
}
