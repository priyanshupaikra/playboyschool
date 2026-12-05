import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiException } from '../errors/api-error';
import { RbacGuard } from '../guards/rbac.guard';
import { TenantContextMiddleware } from '../middleware/tenant-context.middleware';
import { signJwt } from '../security/crypto.util';

describe('TenantContextMiddleware & RbacGuard', () => {
  const mockPrisma = {
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  } as unknown as ConstructorParameters<typeof TenantContextMiddleware>[0];

  it('blocks cross-branch access with 403 FORBIDDEN_BRANCH', async () => {
    const middleware = new TenantContextMiddleware(mockPrisma);
    const token = signJwt({
      sub: 'user-1',
      org_id: 'org-1',
      branch_id: 'branch-a',
      role: 'BRANCH_ADMIN',
      branch_ids: ['branch-a'],
    });

    const req = {
      headers: {
        authorization: `Bearer ${token}`,
        'x-branch-id': 'branch-b',
      },
      ip: '127.0.0.1',
    } as never;

    await expect(middleware.use(req, {} as never, jest.fn())).rejects.toThrow(ApiException);
    try {
      await middleware.use(req, {} as never, jest.fn());
    } catch (e) {
      expect((e as ApiException).getStatus()).toBe(403);
      expect((e as ApiException).getResponse()).toMatchObject({
        error: { code: 'FORBIDDEN_BRANCH' },
      });
    }
  });

  it('allows HQ_SUPER_ADMIN to switch branches via X-Branch-Id', async () => {
    const middleware = new TenantContextMiddleware(mockPrisma);
    const token = signJwt({
      sub: 'hq-1',
      org_id: 'org-1',
      branch_id: 'branch-a',
      role: 'HQ_SUPER_ADMIN',
      branch_ids: ['branch-a'],
    });

    const req: { headers: Record<string, string>; ip: string; tenantContext?: { branchId: string | null } } = {
      headers: {
        authorization: `Bearer ${token}`,
        'x-branch-id': 'branch-b',
      },
      ip: '127.0.0.1',
    };
    const next = jest.fn();

    await middleware.use(req as never, {} as never, next);
    expect(next).toHaveBeenCalled();
    expect(req.tenantContext?.branchId).toBe('branch-b');
  });

  it('enforces RbacGuard with 403 FORBIDDEN_ROLE', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['BRANCH_ADMIN']),
    } as unknown as Reflector;
    const guard = new RbacGuard(reflector);

    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ tenantContext: { role: 'PARENT' } }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(ctx)).toThrow(ApiException);
  });
});
