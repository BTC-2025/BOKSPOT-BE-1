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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminAccessController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const public_decorator_1 = require("../../common/decorators/public.decorator");
const admin_access_service_1 = require("./admin-access.service");
const admin_auth_decorator_1 = require("./decorators/admin-auth.decorator");
const access_management_dto_1 = require("./dto/access-management.dto");
const admin_auth_guard_1 = require("./guards/admin-auth.guard");
const admin_rbac_guards_1 = require("./guards/admin-rbac.guards");
let AdminAccessController = class AdminAccessController {
    constructor(accessService) {
        this.accessService = accessService;
    }
    async directory(search, departmentId, roleId, status, page, limit) {
        return this.accessService.getDirectory({
            search,
            departmentId,
            roleId,
            status,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 12,
        });
    }
    async cities() {
        return this.accessService.getEligibleCities();
    }
    async categories() {
        return this.accessService.getEligibleCategories();
    }
    async businesses(search, cities, categories, page, limit) {
        return this.accessService.getEligibleBusinesses({
            search,
            cities: cities ? cities.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
            categories: categories
                ? categories.split(',').map((s) => s.trim()).filter(Boolean)
                : undefined,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 10,
        });
    }
    async overview(city, category, businessId, departmentId, roleId, status, validity, search, page, limit) {
        return this.accessService.getAccessOverview({
            city,
            category,
            businessId,
            departmentId,
            roleId,
            status,
            validity,
            search,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 10,
        });
    }
    async employeeAccess(adminId) {
        return this.accessService.getEmployeeAccess(adminId);
    }
    async updateEmployeeAccess(actor, adminId, dto) {
        return this.accessService.updateEmployeeAccess(actor, adminId, dto);
    }
    async extendAccess(actor, adminId, dto) {
        return this.accessService.extendAccess(actor, adminId, dto.validUntil, dto.reason);
    }
    async revokeAccess(actor, adminId, dto) {
        return this.accessService.revokeAccess(actor, adminId, dto.reason);
    }
    async history(adminId, page, limit) {
        return this.accessService.getAccessHistory(adminId, {
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 15,
        });
    }
};
exports.AdminAccessController = AdminAccessController;
__decorate([
    (0, common_1.Get)('directory'),
    (0, swagger_1.ApiOperation)({ summary: 'List administrators for Access Management left directory' }),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('departmentId')),
    __param(2, (0, common_1.Query)('roleId')),
    __param(3, (0, common_1.Query)('status')),
    __param(4, (0, common_1.Query)('page')),
    __param(5, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "directory", null);
__decorate([
    (0, common_1.Get)('cities'),
    (0, swagger_1.ApiOperation)({ summary: 'Get eligible platform cities from merchant and service records' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "cities", null);
__decorate([
    (0, common_1.Get)('categories'),
    (0, swagger_1.ApiOperation)({ summary: 'Get eligible platform categories and subcategories' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "categories", null);
__decorate([
    (0, common_1.Get)('businesses'),
    (0, swagger_1.ApiOperation)({ summary: 'Get eligible businesses filtered by cities and categories' }),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('cities')),
    __param(2, (0, common_1.Query)('categories')),
    __param(3, (0, common_1.Query)('page')),
    __param(4, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "businesses", null);
__decorate([
    (0, common_1.Get)('overview'),
    (0, swagger_1.ApiOperation)({ summary: 'Access Overview audit directory and summary stats' }),
    __param(0, (0, common_1.Query)('city')),
    __param(1, (0, common_1.Query)('category')),
    __param(2, (0, common_1.Query)('businessId')),
    __param(3, (0, common_1.Query)('departmentId')),
    __param(4, (0, common_1.Query)('roleId')),
    __param(5, (0, common_1.Query)('status')),
    __param(6, (0, common_1.Query)('validity')),
    __param(7, (0, common_1.Query)('search')),
    __param(8, (0, common_1.Query)('page')),
    __param(9, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "overview", null);
__decorate([
    (0, common_1.Get)('employees/:adminId'),
    (0, swagger_1.ApiOperation)({ summary: 'Get individual administrator scope configuration and effective access' }),
    __param(0, (0, common_1.Param)('adminId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "employeeAccess", null);
__decorate([
    (0, common_1.Put)('employees/:adminId'),
    (0, swagger_1.ApiOperation)({ summary: 'Atomically update employee city, category, business, and validity scopes' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('adminId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, access_management_dto_1.UpdateEmployeeAccessDto]),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "updateEmployeeAccess", null);
__decorate([
    (0, common_1.Post)('employees/:adminId/extend'),
    (0, swagger_1.ApiOperation)({ summary: 'Extend temporary or custom access expiration' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('adminId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, access_management_dto_1.ExtendAccessDto]),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "extendAccess", null);
__decorate([
    (0, common_1.Post)('employees/:adminId/revoke'),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke operational access for an administrator' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('adminId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, access_management_dto_1.RevokeAccessDto]),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "revokeAccess", null);
__decorate([
    (0, common_1.Get)('employees/:adminId/history'),
    (0, swagger_1.ApiOperation)({ summary: 'Get employee-specific access change history' }),
    __param(0, (0, common_1.Param)('adminId')),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], AdminAccessController.prototype, "history", null);
exports.AdminAccessController = AdminAccessController = __decorate([
    (0, swagger_1.ApiTags)('admin-access-management'),
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin/access'),
    __metadata("design:paramtypes", [admin_access_service_1.AdminAccessService])
], AdminAccessController);
