import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service';
import { NotificationClientService } from './notifications/notification-client.service';
import { RedisService } from './redis/redis.service';

@Global()
@Module({
  providers: [AuditService, RedisService, NotificationClientService],
  exports: [AuditService, RedisService, NotificationClientService],
})
export class CommonModule {}
