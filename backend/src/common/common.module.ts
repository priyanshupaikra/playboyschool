import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service';
import { NotificationClientService } from './notifications/notification-client.service';
import { RedisService } from './redis/redis.service';
import { StorageService } from './storage/storage.service';

@Global()
@Module({
  providers: [AuditService, RedisService, NotificationClientService, StorageService],
  exports: [AuditService, RedisService, NotificationClientService, StorageService],
})
export class CommonModule {}
