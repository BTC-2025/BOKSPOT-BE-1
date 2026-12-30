"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CurrentAdmin = exports.AdminScopeCheck = exports.AdminPermissions = exports.AdminRoles = exports.ADMIN_SCOPE_KEY = exports.ADMIN_PERMISSIONS_KEY = exports.ADMIN_ROLES_KEY = void 0;
const common_1 = require("@nestjs/common");
exports.ADMIN_ROLES_KEY = 'admin_roles';
exports.ADMIN_PERMISSIONS_KEY = 'admin_permissions';
exports.ADMIN_SCOPE_KEY = 'admin_scope';
const AdminRoles = (...roles) => (0, common_1.SetMetadata)(exports.ADMIN_ROLES_KEY, roles);
exports.AdminRoles = AdminRoles;
const AdminPermissions = (...permissions) => (0, common_1.SetMetadata)(exports.ADMIN_PERMISSIONS_KEY, permissions);
exports.AdminPermissions = AdminPermissions;
const AdminScopeCheck = (options) => (0, common_1.SetMetadata)(exports.ADMIN_SCOPE_KEY, options);
exports.AdminScopeCheck = AdminScopeCheck;
exports.CurrentAdmin = (0, common_1.createParamDecorator)((data, ctx) => {
    const request = ctx.switchToHttp().getRequest();
    const admin = request.admin;
    if (!admin)
        return undefined;
    return data ? admin[data] : admin;
});
