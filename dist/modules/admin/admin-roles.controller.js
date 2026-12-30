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
exports.AdminRolesController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const public_decorator_1 = require("../../common/decorators/public.decorator");
const admin_roles_service_1 = require("./admin-roles.service");
const admin_auth_decorator_1 = require("./decorators/admin-auth.decorator");
const role_dto_1 = require("./dto/role.dto");
const admin_auth_guard_1 = require("./guards/admin-auth.guard");
const admin_rbac_guards_1 = require("./guards/admin-rbac.guards");
let AdminRolesController = class AdminRolesController {
    constructor(rolesService) {
        this.rolesService = rolesService;
    }
    async stats() {
        return this.rolesService.getStats();
    }
    async catalogue() {
        return this.rolesService.getCatalogue();
    }
    async directory(departmentId, search, type, status, page, limit) {
        return this.rolesService.listDirectory({
            departmentId,
            search,
            type,
            status,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
        });
    }
    async findOne(id) {
        return this.rolesService.getRoleById(id);
    }
    async createV2(actor, dto) {
        return this.rolesService.createRole(actor, dto);
    }
    async update(actor, id, dto) {
        return this.rolesService.updateRole(actor, id, dto);
    }
    async duplicate(actor, id, dto) {
        return this.rolesService.duplicateRole(actor, id, dto);
    }
    async archive(actor, id, reason) {
        return this.rolesService.archiveRole(actor, id, reason);
    }
    async updatePermissions(actor, id, dto) {
        return this.rolesService.updatePermissions(actor, id, dto);
    }
    async members(id, search, status, page, limit) {
        return this.rolesService.listRoleMembers(id, {
            search,
            status,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 10,
        });
    }
    async assignMember(actor, id, dto) {
        return this.rolesService.assignMemberToRole(actor, id, dto);
    }
    async activity(id, action, page, limit) {
        return this.rolesService.getRoleActivity(id, {
            action,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 15,
        });
    }
};
exports.AdminRolesController = AdminRolesController;
__decorate([
    (0, common_1.Get)('stats'),
    (0, swagger_1.ApiOperation)({ summary: 'Get role KPI summary statistics' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "stats", null);
__decorate([
    (0, common_1.Get)('catalogue'),
    (0, swagger_1.ApiOperation)({ summary: 'Get centralized module & permission catalogue' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "catalogue", null);
__decorate([
    (0, common_1.Get)('directory'),
    (0, swagger_1.ApiOperation)({ summary: 'List roles with department, type, status filters, and pagination' }),
    __param(0, (0, common_1.Query)('departmentId')),
    __param(1, (0, common_1.Query)('search')),
    __param(2, (0, common_1.Query)('type')),
    __param(3, (0, common_1.Query)('status')),
    __param(4, (0, common_1.Query)('page')),
    __param(5, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "directory", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Get role details by ID' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "findOne", null);
__decorate([
    (0, common_1.Post)('v2'),
    (0, swagger_1.ApiOperation)({ summary: 'Create a custom role with department scoping' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, role_dto_1.CreateRoleV2Dto]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "createV2", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Edit role metadata, department, or active status' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, role_dto_1.UpdateRoleV2Dto]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/duplicate'),
    (0, swagger_1.ApiOperation)({ summary: 'Duplicate an eligible role without copying members' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, role_dto_1.DuplicateRoleDto]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "duplicate", null);
__decorate([
    (0, common_1.Post)(':id/archive'),
    (0, swagger_1.ApiOperation)({ summary: 'Archive a custom role preserving audit history' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)('reason')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "archive", null);
__decorate([
    (0, common_1.Put)(':id/permissions-matrix'),
    (0, swagger_1.ApiOperation)({ summary: 'Atomically update role permissions with concurrency check' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, role_dto_1.UpdateRolePermissionsV2Dto]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "updatePermissions", null);
__decorate([
    (0, common_1.Get)(':id/members'),
    (0, swagger_1.ApiOperation)({ summary: 'List admin accounts assigned to this role' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('search')),
    __param(2, (0, common_1.Query)('status')),
    __param(3, (0, common_1.Query)('page')),
    __param(4, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "members", null);
__decorate([
    (0, common_1.Post)(':id/members'),
    (0, swagger_1.ApiOperation)({ summary: 'Assign an eligible admin account to this role' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, role_dto_1.AssignMemberToRoleDto]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "assignMember", null);
__decorate([
    (0, common_1.Get)(':id/activity'),
    (0, swagger_1.ApiOperation)({ summary: 'Get role-related audit activity logs' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('action')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminRolesController.prototype, "activity", null);
exports.AdminRolesController = AdminRolesController = __decorate([
    (0, swagger_1.ApiTags)('admin-roles'),
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.roles.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin/roles'),
    __metadata("design:paramtypes", [admin_roles_service_1.AdminRolesService])
], AdminRolesController);
