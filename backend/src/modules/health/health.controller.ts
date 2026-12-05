import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/guards/public.decorator';

@Controller('health')
export class HealthController {
  @Public()
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'xorbay-api',
      timestamp: new Date().toISOString(),
    };
  }
}
