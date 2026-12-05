import { Body, Controller, Headers, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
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
    @Body() body: Record<string, unknown>,
  ) {
    return this.webhooksService.handleProviderWebhook(
      provider,
      rzpSig ?? stripeSig ?? genericSig,
      body ?? {},
    );
  }
}
