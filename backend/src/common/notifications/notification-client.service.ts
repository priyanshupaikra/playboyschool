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

  /**
   * Formats a phone number into MSG91's expected numeric format (e.g. 919876543210).
   */
  formatMsg91Mobile(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
    return digits;
  }

  /**
   * Sends a login OTP SMS via MSG91 Flow API using SMS_LOGIN_OTP_TEMPLATE_ID.
   */
  async sendMsg91LoginOtp(phone: string, otp: string): Promise<{ sent: boolean; error?: string }> {
    const templateId =
      process.env.SMS_LOGIN_OTP_TEMPLATE_ID?.trim() ||
      process.env.SMS_DLT_TEMPLATE_ID?.trim();
    return this.sendMsg91Flow(phone, templateId, {
      otp,
      var: otp,
      var1: otp,
    });
  }

  /**
   * Sends login credentials SMS via MSG91 Flow API using SMS_CREDENTIALS_TEMPLATE_ID.
   */
  async sendMsg91Credentials(
    phone: string,
    vars: { name?: string; email?: string; password: string; url?: string },
  ): Promise<{ sent: boolean; error?: string }> {
    const templateId =
      process.env.SMS_CREDENTIALS_TEMPLATE_ID?.trim() ||
      process.env.SMS_DLT_TEMPLATE_ID?.trim();
    return this.sendMsg91Flow(phone, templateId, {
      name: vars.name ?? '',
      email: vars.email ?? '',
      password: vars.password,
      url: vars.url ?? '',
      var1: vars.email ?? vars.name ?? '',
      var2: vars.password,
    });
  }

  private async sendMsg91Flow(
    phone: string,
    templateId: string | undefined,
    variables: Record<string, string>,
  ): Promise<{ sent: boolean; error?: string }> {
    const authKey = process.env.SMS_PROVIDER_API_KEY?.trim();
    const senderId = process.env.SMS_SENDER_ID?.trim();
    if (!authKey || !templateId) {
      return { sent: false, error: 'MSG91 API key or template ID is not configured.' };
    }

    const mobiles = this.formatMsg91Mobile(phone);
    if (!mobiles) {
      return { sent: false, error: 'Invalid mobile number.' };
    }

    try {
      const res = await fetch('https://control.msg91.com/api/v5/flow/', {
        method: 'POST',
        headers: {
          authkey: authKey,
          'Content-Type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          template_id: templateId,
          ...(senderId ? { sender: senderId } : {}),
          short_url: '0',
          realTimeResponse: '1',
          recipients: [
            {
              mobiles,
              ...variables,
            },
          ],
        }),
      });

      const text = await res.text();
      if (!res.ok) {
        this.logger.warn(`MSG91 HTTP ${res.status}: ${text}`);
        return { sent: false, error: `MSG91 error (${res.status})` };
      }

      try {
        const parsed = JSON.parse(text) as { type?: string; message?: string };
        if (parsed.type === 'error') {
          this.logger.warn(`MSG91 rejected SMS: ${parsed.message || text}`);
          return { sent: false, error: parsed.message || 'MSG91 rejected SMS.' };
        }
      } catch {
        // Non-JSON 200 response
      }

      return { sent: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'unknown error';
      this.logger.warn(`MSG91 request failed: ${msg}`);
      return { sent: false, error: msg };
    }
  }
}
