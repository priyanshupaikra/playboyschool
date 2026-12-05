import { createParamDecorator, ExecutionContext, HttpStatus } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { ApiException } from '../errors/api-error';
import { TenantContext } from '../middleware/tenant-context.middleware';

export const Tenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext => {
    const request = ctx.switchToHttp().getRequest<FastifyRequest>();
    if (!request.tenantContext) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHORIZED',
        'Authentication required.',
      );
    }
    return request.tenantContext;
  },
);
