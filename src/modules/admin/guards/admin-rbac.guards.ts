import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { canAdminAccessResource } from '../admin-access.evaluator';
import { AdminPrincipal } from '../admin.constants';
import {
  ADMIN_PERMISSIONS_KEY,
  ADMIN_ROLES_KEY,
  ADMIN_SCOPE_KEY,
  AdminScopeOptions,
} from '../decorators/admin-auth.decorator';

@Injectable()
export class AdminRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ADMIN_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const admin = context.switchToHttp().getRequest().admin as AdminPrincipal | undefined;
    if (!admin) throw new ForbiddenException('Admin authentication required');

    if (admin.roleCode === 'SUPER_ADMIN') return true;
    if (!requiredRoles.includes(admin.roleCode)) {
      throw new ForbiddenException(`Role ${admin.roleCode} is not authorized for this resource`);
    }
    return true;
  }
}

@Injectable()
export class AdminPermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPerms = this.reflector.getAllAndOverride<string[]>(ADMIN_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredPerms || requiredPerms.length === 0) return true;

    const admin = context.switchToHttp().getRequest().admin as AdminPrincipal | undefined;
    if (!admin) throw new ForbiddenException('Admin authentication required');

    if (admin.roleCode === 'SUPER_ADMIN') return true;

    const hasAll = requiredPerms.every((perm) => admin.permissions.includes(perm));
    if (!hasAll) {
      throw new ForbiddenException('Insufficient admin permissions');
    }
    return true;
  }
}

@Injectable()
export class AdminScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const scopeOptions = this.reflector.getAllAndOverride<AdminScopeOptions>(ADMIN_SCOPE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!scopeOptions) return true;

    const request = context.switchToHttp().getRequest();
    const admin = request.admin as AdminPrincipal | undefined;
    if (!admin) throw new ForbiddenException('Admin authentication required');

    if (admin.roleCode === 'SUPER_ADMIN') return true;
    if (admin.accessStatus && admin.accessStatus !== 'ACTIVE') {
      throw new ForbiddenException(`Operational access is ${admin.accessStatus.toLowerCase()}`);
    }

    const extractValue = (key?: string): string | undefined => {
      if (!key) return undefined;
      const raw = request.params?.[key] ?? request.query?.[key] ?? request.body?.[key];
      return typeof raw === 'string' && raw.trim() ? raw.trim().toLowerCase() : undefined;
    };

    const requestedCategory = extractValue(scopeOptions.categoryParam);
    const requestedCity = extractValue(scopeOptions.cityParam);

    if (
      (requestedCategory || requestedCity) &&
      !canAdminAccessResource(admin, {
        category: requestedCategory,
        city: requestedCity,
      })
    ) {
      throw new ForbiddenException('Access denied for requested city or category scope');
    }

    return true;
  }
}

