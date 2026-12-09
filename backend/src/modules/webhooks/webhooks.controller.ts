import { Body, Controller, Headers, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { Public } from '../../common/guards/public.decorator';
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Public()
  @Post(':provider')
  @HttpCode(HttpStatus.OK)
  handleWebhook(
    @Param('provider') provider: string,
    @Headers('x-razorpay-signature') rzpSig: string | undefined,
    @Headers('stripe-signature') stripeSig: string | undefined,
    @Headers('x-webhook-signature') genericSig: string | undefined,
    @Headers('x-webhook-timestamp') cfTimestamp: string | undefined,
    @Body() body: Record<string, unknown>,
    @Req() req: FastifyRequest & { rawBody?: Buffer | string },
  ) {
    const rawBody =
      typeof req.rawBody === 'string'
        ? req.rawBody
        : Buffer.isBuffer(req.rawBody)
          ? req.rawBody.toString('utf8')
          : undefined;
    return this.webhooksService.handleProviderWebhook(
      provider,
      rzpSig ?? stripeSig ?? genericSig,
      body ?? {},
      cfTimestamp,
      rawBody,
    );
  }
}
