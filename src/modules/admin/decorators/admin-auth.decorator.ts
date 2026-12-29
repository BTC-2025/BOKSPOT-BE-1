import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { AdminPermissionKey, AdminPrincipal } from '../admin.constants';

export const ADMIN_ROLES_KEY = 'admin_roles';
export const ADMIN_PERMISSIONS_KEY = 'admin_permissions';
export const ADMIN_SCOPE_KEY = 'admin_scope';

export interface AdminScopeOptions {
  categoryParam?: string;
  cityParam?: string;
}

export const AdminRoles = (...roles: string[]) => SetMetadata(ADMIN_ROLES_KEY, roles);

export const AdminPermissions = (...permissions: AdminPermissionKey[]) =>
  SetMetadata(ADMIN_PERMISSIONS_KEY, permissions);

export const AdminScopeCheck = (options: AdminScopeOptions) =>
  SetMetadata(ADMIN_SCOPE_KEY, options);

export const CurrentAdmin = createParamDecorator(
  (data: keyof AdminPrincipal | undefined, ctx: ExecutionContext): AdminPrincipal | unknown => {
    const request = ctx.switchToHttp().getRequest();
    const admin = request.admin as AdminPrincipal | undefined;
    if (!admin) return undefined;
    return data ? admin[data] : admin;
  },
);

