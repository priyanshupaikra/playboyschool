import { Controller, Get, Query } from '@nestjs/common';
import { Tenant } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/guards/rbac.guard';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { AdminService } from './admin.service';

@Controller('admin')
@Roles('HQ_SUPER_ADMIN', 'BRANCH_ADMIN')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('ratios')
  getRatios(@Tenant() ctx: TenantContext, @Query('branch') branch?: string) {
    return this.adminService.getRatios(ctx, branch);
  }

  @Get('activities/summary')
  getActivitiesSummary(@Tenant() ctx: TenantContext, @Query('date') date?: string) {
    return this.adminService.getActivitiesSummary(ctx, date);
  }

  @Get('students/birthdays')
  getBirthdays(@Tenant() ctx: TenantContext, @Query('days') days?: string) {
    const parsed = days ? Math.max(1, Math.min(365, Number(days) || 14)) : 14;
    return this.adminService.getUpcomingBirthdays(ctx, parsed);
  }
}
