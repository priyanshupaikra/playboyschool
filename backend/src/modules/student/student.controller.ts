import { Controller, Get } from '@nestjs/common';
import { Tenant } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/guards/rbac.guard';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { StudentService } from './student.service';

@Controller('student')
@Roles('STUDENT', 'HQ_SUPER_ADMIN', 'BRANCH_ADMIN')
export class StudentController {
  constructor(private readonly studentService: StudentService) {}

  @Get('schedule')
  schedule(@Tenant() ctx: TenantContext) {
    return this.studentService.getSchedule(ctx);
  }

  @Get('attendance')
  attendance(@Tenant() ctx: TenantContext) {
    return this.studentService.getAttendance(ctx);
  }

  @Get('feedback')
  feedback(@Tenant() ctx: TenantContext) {
    return this.studentService.getFeedback(ctx);
  }

  @Get('achievements')
  achievements(@Tenant() ctx: TenantContext) {
    return this.studentService.getAchievements(ctx);
  }
}
