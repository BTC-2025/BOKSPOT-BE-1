"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminScopeGuard = exports.AdminPermissionsGuard = exports.AdminRolesGuard = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const admin_access_evaluator_1 = require("../admin-access.evaluator");
const admin_auth_decorator_1 = require("../decorators/admin-auth.decorator");
let AdminRolesGuard = class AdminRolesGuard {
    constructor(reflector) {
        this.reflector = reflector;
    }
    canActivate(context) {
        const requiredRoles = this.reflector.getAllAndOverride(admin_auth_decorator_1.ADMIN_ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!requiredRoles || requiredRoles.length === 0)
            return true;
        const admin = context.switchToHttp().getRequest().admin;
        if (!admin)
            throw new common_1.ForbiddenException('Admin authentication required');
        if (admin.roleCode === 'SUPER_ADMIN')
            return true;
        if (!requiredRoles.includes(admin.roleCode)) {
            throw new common_1.ForbiddenException(`Role ${admin.roleCode} is not authorized for this resource`);
        }
        return true;
    }
};
exports.AdminRolesGuard = AdminRolesGuard;
exports.AdminRolesGuard = AdminRolesGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector])
], AdminRolesGuard);
let AdminPermissionsGuard = class AdminPermissionsGuard {
    constructor(reflector) {
        this.reflector = reflector;
    }
    canActivate(context) {
        const requiredPerms = this.reflector.getAllAndOverride(admin_auth_decorator_1.ADMIN_PERMISSIONS_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!requiredPerms || requiredPerms.length === 0)
            return true;
        const admin = context.switchToHttp().getRequest().admin;
        if (!admin)
            throw new common_1.ForbiddenException('Admin authentication required');
        if (admin.roleCode === 'SUPER_ADMIN')
            return true;
        const hasAll = requiredPerms.every((perm) => admin.permissions.includes(perm));
        if (!hasAll) {
            throw new common_1.ForbiddenException('Insufficient admin permissions');
        }
        return true;
    }
};
exports.AdminPermissionsGuard = AdminPermissionsGuard;
exports.AdminPermissionsGuard = AdminPermissionsGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector])
], AdminPermissionsGuard);
let AdminScopeGuard = class AdminScopeGuard {
    constructor(reflector) {
        this.reflector = reflector;
    }
    canActivate(context) {
        const scopeOptions = this.reflector.getAllAndOverride(admin_auth_decorator_1.ADMIN_SCOPE_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!scopeOptions)
            return true;
        const request = context.switchToHttp().getRequest();
        const admin = request.admin;
        if (!admin)
            throw new common_1.ForbiddenException('Admin authentication required');
        if (admin.roleCode === 'SUPER_ADMIN')
            return true;
        if (admin.accessStatus && admin.accessStatus !== 'ACTIVE') {
            throw new common_1.ForbiddenException(`Operational access is ${admin.accessStatus.toLowerCase()}`);
        }
        const extractValue = (key) => {
            if (!key)
                return undefined;
            const raw = request.params?.[key] ?? request.query?.[key] ?? request.body?.[key];
            return typeof raw === 'string' && raw.trim() ? raw.trim().toLowerCase() : undefined;
        };
        const requestedCategory = extractValue(scopeOptions.categoryParam);
        const requestedCity = extractValue(scopeOptions.cityParam);
        if ((requestedCategory || requestedCity) &&
            !(0, admin_access_evaluator_1.canAdminAccessResource)(admin, {
                category: requestedCategory,
                city: requestedCity,
            })) {
            throw new common_1.ForbiddenException('Access denied for requested city or category scope');
        }
        return true;
    }
};
exports.AdminScopeGuard = AdminScopeGuard;
exports.AdminScopeGuard = AdminScopeGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector])
], AdminScopeGuard);
