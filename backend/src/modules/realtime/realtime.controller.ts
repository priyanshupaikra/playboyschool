import { Controller, Get, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { Tenant } from '../../common/decorators/tenant.decorator';
import { TenantContext } from '../../common/middleware/tenant-context.middleware';
import { RealtimeService } from './realtime.service';

@Controller()
export class RealtimeController {
  constructor(private readonly realtimeService: RealtimeService) {}

  @Get('stream')
  @Sse('stream')
  stream(@Tenant() ctx: TenantContext): Observable<{ type: string; data: string }> {
    return this.realtimeService.streamForTenant(ctx.orgId, ctx.branchId);
  }
}
