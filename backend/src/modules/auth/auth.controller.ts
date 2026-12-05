import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { FastifyRequest } from 'fastify';

@Controller()
export class AuthController {
  @Post('auth/login')
  login(@Body() body: { email?: string; phone?: string }) {
    return {
      message: 'Auth login endpoint scaffolded',
      identifier: body?.email ?? body?.phone ?? null,
    };
  }

  @Post('auth/staff-pin')
  staffPin(@Body() body: { pin: string; device_id: string }) {
    return {
      message: 'Staff PIN quick-switch endpoint scaffolded',
      device_id: body?.device_id ?? null,
    };
  }

  @Get('me')
  me(@Req() req: FastifyRequest) {
    return {
      tenantContext: req.tenantContext ?? null,
    };
  }
}
