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
exports.AdminDepartmentsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const public_decorator_1 = require("../../common/decorators/public.decorator");
const admin_departments_service_1 = require("./admin-departments.service");
const admin_auth_decorator_1 = require("./decorators/admin-auth.decorator");
const department_dto_1 = require("./dto/department.dto");
const admin_auth_guard_1 = require("./guards/admin-auth.guard");
const admin_rbac_guards_1 = require("./guards/admin-rbac.guards");
let AdminDepartmentsController = class AdminDepartmentsController {
    constructor(departmentsService) {
        this.departmentsService = departmentsService;
    }
    async getStats() {
        return this.departmentsService.getStats();
    }
    async getModules() {
        return this.departmentsService.getAvailableModules();
    }
    async list(search, status, page, limit) {
        return this.departmentsService.listDepartments({
            search,
            status,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
        });
    }
    async create(actor, dto) {
        return this.departmentsService.createDepartment(actor, dto);
    }
    async findOne(id) {
        return this.departmentsService.getDepartmentById(id);
    }
    async update(actor, id, dto) {
        return this.departmentsService.updateDepartment(actor, id, dto);
    }
    async archive(actor, id, reason) {
        return this.departmentsService.archiveDepartment(actor, id, reason);
    }
    async assignManager(actor, id, dto) {
        return this.departmentsService.assignManager(actor, id, dto);
    }
    async updateModules(actor, id, dto) {
        return this.departmentsService.updateModules(actor, id, dto);
    }
    async listMembers(id, search, status, roleCode, page, limit) {
        return this.departmentsService.listMembers(id, {
            search,
            status,
            roleCode,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 10,
        });
    }
    async addMember(actor, id, dto) {
        return this.departmentsService.addMember(actor, id, dto);
    }
    async updateMemberRole(actor, id, adminId, dto) {
        return this.departmentsService.updateMemberRole(actor, id, adminId, dto);
    }
    async transferMember(actor, id, adminId, dto) {
        return this.departmentsService.transferMember(actor, id, adminId, dto);
    }
    async removeMember(actor, id, adminId, reason) {
        return this.departmentsService.removeMember(actor, id, adminId, reason);
    }
    async getRoles(id) {
        return this.departmentsService.getDepartmentRoles(id);
    }
    async getActivity(id, action, page, limit) {
        return this.departmentsService.getDepartmentActivity(id, {
            action,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 15,
        });
    }
};
exports.AdminDepartmentsController = AdminDepartmentsController;
__decorate([
    (0, common_1.Get)('stats'),
    (0, swagger_1.ApiOperation)({ summary: 'Get department KPI summary counts' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "getStats", null);
__decorate([
    (0, common_1.Get)('modules'),
    (0, swagger_1.ApiOperation)({ summary: 'List configurable platform modules and their permissions' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "getModules", null);
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'List departments with search, status filter, and pagination' }),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('status')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    (0, swagger_1.ApiOperation)({ summary: 'Create a new platform department' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, department_dto_1.CreateDepartmentDto]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Get department details' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "findOne", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Update department details, status, or allowed modules' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, department_dto_1.UpdateDepartmentDto]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/archive'),
    (0, swagger_1.ApiOperation)({ summary: 'Archive a department without deleting audit history' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)('reason')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "archive", null);
__decorate([
    (0, common_1.Patch)(':id/manager'),
    (0, swagger_1.ApiOperation)({ summary: 'Assign, replace, or remove department manager' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, department_dto_1.AssignDepartmentManagerDto]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "assignManager", null);
__decorate([
    (0, common_1.Put)(':id/modules'),
    (0, swagger_1.ApiOperation)({ summary: 'Configure allowed platform modules for the department' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, department_dto_1.UpdateDepartmentModulesDto]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "updateModules", null);
__decorate([
    (0, common_1.Get)(':id/members'),
    (0, swagger_1.ApiOperation)({ summary: 'List department members with search, role/status filters, and pagination' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('search')),
    __param(2, (0, common_1.Query)('status')),
    __param(3, (0, common_1.Query)('roleCode')),
    __param(4, (0, common_1.Query)('page')),
    __param(5, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "listMembers", null);
__decorate([
    (0, common_1.Post)(':id/members'),
    (0, swagger_1.ApiOperation)({ summary: 'Add an existing admin account to the department' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, department_dto_1.AddDepartmentMemberDto]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "addMember", null);
__decorate([
    (0, common_1.Patch)(':id/members/:adminId/role'),
    (0, swagger_1.ApiOperation)({ summary: 'Assign or change a department member role' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Param)('adminId')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, department_dto_1.UpdateDepartmentMemberRoleDto]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "updateMemberRole", null);
__decorate([
    (0, common_1.Post)(':id/members/:adminId/transfer'),
    (0, swagger_1.ApiOperation)({ summary: 'Transfer a department member to another department' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Param)('adminId')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, department_dto_1.TransferDepartmentMemberDto]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "transferMember", null);
__decorate([
    (0, common_1.Delete)(':id/members/:adminId'),
    (0, swagger_1.ApiOperation)({ summary: 'Remove a member from the department without deleting their admin account' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Param)('adminId')),
    __param(3, (0, common_1.Query)('reason')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "removeMember", null);
__decorate([
    (0, common_1.Get)(':id/roles'),
    (0, swagger_1.ApiOperation)({ summary: 'Get department roles and effective intersected permissions' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "getRoles", null);
__decorate([
    (0, common_1.Get)(':id/activity'),
    (0, swagger_1.ApiOperation)({ summary: 'Get department audit activity logs with filters and pagination' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('action')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminDepartmentsController.prototype, "getActivity", null);
exports.AdminDepartmentsController = AdminDepartmentsController = __decorate([
    (0, swagger_1.ApiTags)('admin-departments'),
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin/departments'),
    __metadata("design:paramtypes", [admin_departments_service_1.AdminDepartmentsService])
], AdminDepartmentsController);
