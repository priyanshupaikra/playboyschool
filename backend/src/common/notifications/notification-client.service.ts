import { Injectable, Logger } from '@nestjs/common';

export interface NotificationDispatchPayload {
  event: string;
  organization_id: string;
  branch_id: string | null;
  mode: 'GROUP' | 'DIRECT';
  title: string;
  body: string;
  audiences: string[];
  channels: Array<'IN_APP' | 'WEB_PUSH' | 'FCM_PUSH'>;
  recipients: Array<{
    user_id: string;
    email?: string | null;
    push_tokens: Array<{ platform: string; token: string }>;
  }>;
  scheduled_at?: string | null;
}

@Injectable()
export class NotificationClientService {
  private readonly logger = new Logger(NotificationClientService.name);

  async dispatch(payload: NotificationDispatchPayload): Promise<{ forwarded: boolean }> {
    const baseUrl = process.env.NOTIFICATION_SERVICE_URL?.trim();
    if (!baseUrl) {
      return { forwarded: false };
    }

    const endpoint = `${baseUrl.replace(/\/$/, '')}/api/v1/notifications/dispatch`;
    const apiKey = process.env.NOTIFICATION_SERVICE_API_KEY?.trim();

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'x-api-key': apiKey } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        this.logger.warn(`Notification microservice returned HTTP ${res.status}`);
        return { forwarded: false };
      }
      return { forwarded: true };
    } catch (err) {
      this.logger.warn(
        `Notification microservice unreachable: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
      return { forwarded: false };
    }
  }
}
