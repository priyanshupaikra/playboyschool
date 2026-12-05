import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service';
import { RedisService } from './redis/redis.service';

@Global()
@Module({
  providers: [AuditService, RedisService],
  exports: [AuditService, RedisService],
})
export class CommonModule {}
