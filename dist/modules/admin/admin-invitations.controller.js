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
exports.AdminInvitationsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const public_decorator_1 = require("../../common/decorators/public.decorator");
const admin_invitations_service_1 = require("./admin-invitations.service");
const admin_auth_decorator_1 = require("./decorators/admin-auth.decorator");
const invitation_dto_1 = require("./dto/invitation.dto");
const admin_auth_guard_1 = require("./guards/admin-auth.guard");
const admin_rbac_guards_1 = require("./guards/admin-rbac.guards");
let AdminInvitationsController = class AdminInvitationsController {
    constructor(invitationsService) {
        this.invitationsService = invitationsService;
    }
    async stats() {
        return this.invitationsService.getStats();
    }
    async previewAccess(roleId, departmentId) {
        return this.invitationsService.previewEffectiveAccess(roleId, departmentId);
    }
    async directory(search, departmentId, roleId, status, invitedById, dateFrom, dateTo, sortBy, sortOrder, page, limit) {
        return this.invitationsService.listDirectory({
            search,
            departmentId,
            roleId,
            status,
            invitedById,
            dateFrom,
            dateTo,
            sortBy,
            sortOrder,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 10,
        });
    }
    async details(id) {
        return this.invitationsService.getDetails(id);
    }
    async create(actor, dto) {
        return this.invitationsService.createInvitation(actor, dto);
    }
    async resend(actor, id, dto) {
        return this.invitationsService.resendInvitation(actor, id, dto);
    }
    async revoke(actor, id, dto) {
        return this.invitationsService.revokeInvitation(actor, id, dto.reason);
    }
};
exports.AdminInvitationsController = AdminInvitationsController;
__decorate([
    (0, common_1.Get)('stats'),
    (0, swagger_1.ApiOperation)({ summary: 'Get invitation KPI summary counts' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminInvitationsController.prototype, "stats", null);
__decorate([
    (0, common_1.Get)('preview-access'),
    (0, swagger_1.ApiOperation)({ summary: 'Preview effective access for a department and role' }),
    __param(0, (0, common_1.Query)('roleId')),
    __param(1, (0, common_1.Query)('departmentId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminInvitationsController.prototype, "previewAccess", null);
__decorate([
    (0, common_1.Get)('directory'),
    (0, swagger_1.ApiOperation)({ summary: 'List invitations with server-side filtering, sorting, and pagination' }),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('departmentId')),
    __param(2, (0, common_1.Query)('roleId')),
    __param(3, (0, common_1.Query)('status')),
    __param(4, (0, common_1.Query)('invitedById')),
    __param(5, (0, common_1.Query)('dateFrom')),
    __param(6, (0, common_1.Query)('dateTo')),
    __param(7, (0, common_1.Query)('sortBy')),
    __param(8, (0, common_1.Query)('sortOrder')),
    __param(9, (0, common_1.Query)('page')),
    __param(10, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminInvitationsController.prototype, "directory", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Get invitation details, effective access preview, and timeline' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminInvitationsController.prototype, "details", null);
__decorate([
    (0, common_1.Post)(),
    (0, throttler_1.Throttle)({ default: { limit: 20, ttl: 60000 } }),
    (0, swagger_1.ApiOperation)({ summary: 'Create and send a new admin invitation' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, invitation_dto_1.CreateAdminInvitationDto]),
    __metadata("design:returntype", Promise)
], AdminInvitationsController.prototype, "create", null);
__decorate([
    (0, common_1.Post)(':id/resend'),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60000 } }),
    (0, swagger_1.ApiOperation)({ summary: 'Resend pending or expired invitation with fresh single-use token' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, invitation_dto_1.ResendAdminInvitationDto]),
    __metadata("design:returntype", Promise)
], AdminInvitationsController.prototype, "resend", null);
__decorate([
    (0, common_1.Post)(':id/revoke'),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke a pending invitation with reason' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, invitation_dto_1.RevokeAdminInvitationDto]),
    __metadata("design:returntype", Promise)
], AdminInvitationsController.prototype, "revoke", null);
exports.AdminInvitationsController = AdminInvitationsController = __decorate([
    (0, swagger_1.ApiTags)('admin-invitations'),
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin/invitations'),
    __metadata("design:paramtypes", [admin_invitations_service_1.AdminInvitationsService])
], AdminInvitationsController);
