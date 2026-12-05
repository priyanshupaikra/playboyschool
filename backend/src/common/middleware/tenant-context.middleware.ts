import { ForbiddenException, Injectable, NestMiddleware } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';

export interface TenantContext {
  orgId: string;
  branchId: string | null;
  role: string;
  userId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    tenantContext?: TenantContext;
  }
}

@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  use(req: FastifyRequest, _res: FastifyReply['raw'], next: () => void) {
    // TODO: Decode & verify JWT bearer token and populate tenantContext.
    // Enforce cross-branch 403 FORBIDDEN_BRANCH when X-Branch-Id is outside user memberships.
    const orgId = (req.headers['x-org-id'] as string | undefined) ?? null;
    const branchId = (req.headers['x-branch-id'] as string | undefined) ?? null;
    const role = (req.headers['x-role'] as string | undefined) ?? null;
    const userId = (req.headers['x-user-id'] as string | undefined) ?? null;

    if (orgId && role && userId) {
      req.tenantContext = { orgId, branchId, role, userId };
      return next();
    }

    // Allow local scaffolding smoke calls only when explicitly unauthenticated;
    // replace with strict 401/403 once JWT auth guard is wired.
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException({
        error: {
          code: 'FORBIDDEN_BRANCH',
          message: 'Missing tenant context.',
        },
      });
    }

    next();
  }
}
