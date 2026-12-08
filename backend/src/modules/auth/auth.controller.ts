import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { Tenant } from '../../common/decorators/tenant.decorator';
import { Public } from '../../common/guards/public.decorator';
import { Roles } from '../../common/guards/rbac.guard';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  AcceptInviteSchema,
  ChangePasswordSchema,
  LoginSchema,
  OtpSchema,
  RefreshSchema,
  RegisterDeviceSchema,
  StaffPinSchema,
  UpdateMeSchema,
} from './auth.schemas';
import { AuthService } from './auth.service';

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  login(@Body(new ZodValidationPipe(LoginSchema)) body: ReturnType<typeof LoginSchema.parse>) {
    return this.authService.login(body);
  }

  @Public()
  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  refresh(
    @Body(new ZodValidationPipe(RefreshSchema)) body: ReturnType<typeof RefreshSchema.parse>,
  ) {
    return this.authService.refresh(body.refresh_token);
  }

  @Public()
  @Post('auth/otp')
  @HttpCode(HttpStatus.OK)
  otp(@Body(new ZodValidationPipe(OtpSchema)) body: ReturnType<typeof OtpSchema.parse>) {
    return this.authService.handleOtp(body);
  }

  @Public()
  @Post('auth/accept-invite')
  @HttpCode(HttpStatus.OK)
  acceptInvite(
    @Body(new ZodValidationPipe(AcceptInviteSchema))
    body: ReturnType<typeof AcceptInviteSchema.parse>,
  ) {
    return this.authService.acceptInvite(body);
  }

  @Post('auth/staff-pin')
  @HttpCode(HttpStatus.OK)
  @Roles('TEACHER', 'STAFF', 'BRANCH_ADMIN', 'HQ_SUPER_ADMIN')
  staffPin(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(StaffPinSchema)) body: ReturnType<typeof StaffPinSchema.parse>,
  ) {
    return this.authService.staffPinSwitch(ctx, body);
  }

  @Get('me')
  me(@Tenant() ctx: TenantContext) {
    return this.authService.getMe(ctx);
  }

  @Patch('me')
  updateMe(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(UpdateMeSchema)) body: ReturnType<typeof UpdateMeSchema.parse>,
  ) {
    return this.authService.updateMe(ctx, body);
  }

  @Post('devices')
  @HttpCode(HttpStatus.CREATED)
  registerDevice(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(RegisterDeviceSchema))
    body: ReturnType<typeof RegisterDeviceSchema.parse>,
  ) {
    return this.authService.registerDevice(ctx, body);
  }

  @Post('auth/change-password')
  @HttpCode(HttpStatus.OK)
  changePassword(
    @Tenant() ctx: TenantContext,
    @Body(new ZodValidationPipe(ChangePasswordSchema))
    body: ReturnType<typeof ChangePasswordSchema.parse>,
  ) {
    return this.authService.changePassword(ctx, body);
  }
}
