import { CanActivate, ExecutionContext, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FastifyRequest } from 'fastify';
import { ApiException } from '../errors/api-error';

export type XorbayRole =
  | 'HQ_SUPER_ADMIN'
  | 'BRANCH_ADMIN'
  | 'TEACHER'
  | 'STAFF'
  | 'ACCOUNTANT'
  | 'PARENT'
  | 'STUDENT';

export const ROLES_KEY = 'xorbay_roles';
export const Roles = (...roles: XorbayRole[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<XorbayRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const role = request.tenantContext?.role as XorbayRole | undefined;

    if (!role || !requiredRoles.includes(role)) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN_ROLE',
        'Insufficient role permissions for this resource.',
        { required_roles: requiredRoles, actual_role: role ?? null },
      );
    }

    return true;
  }
}
