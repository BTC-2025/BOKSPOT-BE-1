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
exports.AdminController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const public_decorator_1 = require("../../common/decorators/public.decorator");
const admin_accounts_service_1 = require("./admin-accounts.service");
const admin_auth_service_1 = require("./admin-auth.service");
const admin_dashboard_service_1 = require("./admin-dashboard.service");
const admin_service_1 = require("./admin.service");
const admin_auth_decorator_1 = require("./decorators/admin-auth.decorator");
const admin_dto_1 = require("./dto/admin.dto");
const admin_accounts_dto_1 = require("./dto/admin-accounts.dto");
const admin_auth_guard_1 = require("./guards/admin-auth.guard");
const admin_rbac_guards_1 = require("./guards/admin-rbac.guards");
let AdminController = class AdminController {
    constructor(adminAuthService, adminService, adminAccountsService, dashboardService) {
        this.adminAuthService = adminAuthService;
        this.adminService = adminService;
        this.adminAccountsService = adminAccountsService;
        this.dashboardService = dashboardService;
    }
    async login(dto, req) {
        return this.adminAuthService.login(dto.email, dto.password, dto.mfaCode, {
            ipAddress: req.ip,
            userAgent: req.headers?.['user-agent'],
        });
    }
    async previewInvite(token) {
        return this.adminAuthService.previewInvite(token);
    }
    async acceptInvite(dto) {
        return this.adminAuthService.acceptInvite(dto.token, dto.password, dto.name);
    }
    async me(admin) {
        return admin;
    }
    async updateProfile(admin, dto) {
        return this.adminAuthService.updateProfile(admin, dto);
    }
    async changePassword(admin, dto, req) {
        return this.adminAuthService.changePassword(admin, dto, {
            ipAddress: req.ip,
            userAgent: req.headers?.['user-agent'],
        });
    }
    async setupMfa(admin) {
        return this.adminAuthService.setupMfa(admin);
    }
    async verifyMfa(admin, dto) {
        return this.adminAuthService.verifyAndEnableMfa(admin, dto.code);
    }
    async disableMfa(admin, dto) {
        return this.adminAuthService.disableMfa(admin, dto.password, dto.code);
    }
    async regenerateRecoveryCodes(admin, dto) {
        return this.adminAuthService.regenerateRecoveryCodes(admin, dto.password, dto.code);
    }
    async listSessions(admin) {
        return this.adminAuthService.listSessions(admin);
    }
    async revokeOtherSessions(admin) {
        return this.adminAuthService.revokeOtherSessions(admin);
    }
    async revokeOwnSession(admin, sessionId) {
        return this.adminAuthService.revokeSession(admin, sessionId);
    }
    async listAdmins() {
        return this.adminService.listAdmins();
    }
    async getAccountsStats() {
        return this.adminAccountsService.getStats();
    }
    async getAccountsDirectory(search, departmentId, roleCode, status, mfa, lastLogin, sortBy, sortOrder, page, limit) {
        return this.adminAccountsService.listDirectory({
            search,
            departmentId,
            roleCode,
            status,
            mfa,
            lastLogin,
            sortBy,
            sortOrder,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 10,
        });
    }
    async getAccountDetails(id) {
        return this.adminAccountsService.getAccountDetails(id);
    }
    async updateAccount(actor, id, dto) {
        return this.adminAccountsService.updateAccount(actor, id, dto);
    }
    async getAccountSessions(id) {
        return this.adminAccountsService.listAccountSessions(id);
    }
    async revokeAccountSession(actor, id, sessionId) {
        return this.adminAccountsService.revokeAccountSession(actor, id, sessionId);
    }
    async getAccountActivity(id, action, page, limit) {
        return this.adminAccountsService.getAccountActivity(id, {
            action,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 15,
        });
    }
    async resendInvite(actor, id) {
        return this.adminAccountsService.resendInvite(actor, id);
    }
    async revokeInvite(actor, id, reason) {
        return this.adminAccountsService.revokeInvite(actor, id, reason);
    }
    async inviteAdmin(actor, dto) {
        return this.adminService.inviteAdmin(actor, dto);
    }
    async updateAdminRole(actor, id, dto) {
        return this.adminService.updateAdminRole(actor, id, dto);
    }
    async updateAdminScopes(actor, id, dto) {
        return this.adminService.updateAdminScopes(actor, id, dto);
    }
    async suspendAdmin(actor, id, dto) {
        return this.adminService.suspendAdmin(actor, id, dto.reason);
    }
    async reactivateAdmin(actor, id, dto) {
        return this.adminService.reactivateAdmin(actor, id, dto.reason);
    }
    async revokeSessions(actor, id, dto) {
        return this.adminService.revokeSessions(actor, id, dto.reason);
    }
    async listRoles() {
        return this.adminService.listRoles();
    }
    async listPermissions() {
        return this.adminService.listPermissions();
    }
    async createRole(actor, dto) {
        return this.adminService.createRole(actor, dto);
    }
    async assignPermissions(actor, id, dto) {
        return this.adminService.assignPermissionsToRole(actor, id, dto);
    }
    async listAuditLogs(action, actorId, limit) {
        return this.adminService.listAuditLogs({
            action,
            actorId,
            limit: limit ? parseInt(limit, 10) : 50,
        });
    }
    async listNotifications(admin, limit) {
        return this.adminService.listNotifications(admin, limit ? parseInt(limit, 10) : 25);
    }
    async markAllNotificationsRead(admin) {
        return this.adminService.markAllNotificationsRead(admin);
    }
    async markNotificationRead(admin, id) {
        return this.adminService.markNotificationRead(admin, id);
    }
    async globalSearch(admin, q) {
        return this.adminService.globalSearch(admin, q || '');
    }
    async systemHealth() {
        return this.adminService.getSystemHealth();
    }
    // ---- Super Admin Dashboard APIs ----
    async dashboardFilters() {
        return this.dashboardService.getFilterOptions();
    }
    async dashboardOverview(city, category, preset, startDate, endDate) {
        return this.dashboardService.getOverview({ city, category, preset, startDate, endDate });
    }
    async dashboardBookingTrends(city, category, preset, startDate, endDate, metric) {
        return this.dashboardService.getBookingTrends({
            city,
            category,
            preset,
            startDate,
            endDate,
            metric,
        });
    }
    async dashboardBookingStatus(city, category, preset, startDate, endDate) {
        return this.dashboardService.getBookingStatus({ city, category, preset, startDate, endDate });
    }
    async dashboardPendingActions(city, category) {
        return this.dashboardService.getPendingActions({ city, category });
    }
    async dashboardRecentBookings(city, category, preset, startDate, endDate, limit) {
        return this.dashboardService.getRecentBookings({ city, category, preset, startDate, endDate }, limit ? parseInt(limit, 10) : 5);
    }
    async dashboardTopCategories(city, category, preset, startDate, endDate, limit) {
        return this.dashboardService.getTopCategories({ city, category, preset, startDate, endDate }, limit ? parseInt(limit, 10) : 5);
    }
    async dashboardTopBusinesses(city, category, preset, startDate, endDate, limit) {
        return this.dashboardService.getTopBusinesses({ city, category, preset, startDate, endDate }, limit ? parseInt(limit, 10) : 5);
    }
    async dashboardActivity(limit) {
        return this.dashboardService.getActivity(limit ? parseInt(limit, 10) : 10);
    }
    async dashboardAlerts() {
        return this.dashboardService.getAlerts();
    }
};
exports.AdminController = AdminController;
__decorate([
    (0, common_1.Post)('auth/login'),
    (0, swagger_1.ApiOperation)({ summary: 'Unified Admin & Super Admin login' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_dto_1.AdminLoginDto, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "login", null);
__decorate([
    (0, common_1.Get)('auth/invite-preview'),
    (0, swagger_1.ApiOperation)({ summary: 'Preview invited admin email and role from invite token' }),
    __param(0, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "previewInvite", null);
__decorate([
    (0, common_1.Post)('auth/accept-invite'),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60000 } }),
    (0, swagger_1.ApiOperation)({ summary: 'Accept admin invitation and set password' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_dto_1.AcceptAdminInviteDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "acceptInvite", null);
__decorate([
    (0, common_1.Get)('auth/me'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get current authenticated admin profile, role, permissions & scopes' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "me", null);
__decorate([
    (0, common_1.Patch)('auth/profile'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Update authenticated admin name, phone, and avatar URL' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, admin_dto_1.UpdateAdminProfileDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "updateProfile", null);
__decorate([
    (0, common_1.Post)('auth/change-password'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Change authenticated admin password and revoke prior sessions' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, admin_dto_1.ChangeAdminPasswordDto, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "changePassword", null);
__decorate([
    (0, common_1.Post)('auth/mfa/setup'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Initialize TOTP MFA secret & QR code for current admin' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "setupMfa", null);
__decorate([
    (0, common_1.Post)('auth/mfa/verify'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Verify TOTP code, enable MFA, and generate recovery codes' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, admin_dto_1.VerifyMfaDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "verifyMfa", null);
__decorate([
    (0, common_1.Post)('auth/mfa/disable'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Disable MFA with password re-authentication and TOTP/recovery code' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, admin_dto_1.MfaActionWithPasswordDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "disableMfa", null);
__decorate([
    (0, common_1.Post)('auth/mfa/recovery-codes/regenerate'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Regenerate 8 one-time MFA recovery codes with re-authentication' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, admin_dto_1.MfaActionWithPasswordDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "regenerateRecoveryCodes", null);
__decorate([
    (0, common_1.Get)('auth/sessions'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'List active sessions for the authenticated admin' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listSessions", null);
__decorate([
    (0, common_1.Post)('auth/sessions/revoke-others'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke all other active sessions for the authenticated admin' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "revokeOtherSessions", null);
__decorate([
    (0, common_1.Post)('auth/sessions/:sessionId/revoke'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke a specific active session for the authenticated admin' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('sessionId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "revokeOwnSession", null);
__decorate([
    (0, common_1.Get)('accounts'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard, admin_rbac_guards_1.AdminScopeGuard),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'List all platform admin accounts' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listAdmins", null);
__decorate([
    (0, common_1.Get)('accounts/stats'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get admin accounts KPI summary counts' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getAccountsStats", null);
__decorate([
    (0, common_1.Get)('accounts/directory'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Server-side filtered, sorted, paginated admin directory' }),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('departmentId')),
    __param(2, (0, common_1.Query)('roleCode')),
    __param(3, (0, common_1.Query)('status')),
    __param(4, (0, common_1.Query)('mfa')),
    __param(5, (0, common_1.Query)('lastLogin')),
    __param(6, (0, common_1.Query)('sortBy')),
    __param(7, (0, common_1.Query)('sortOrder')),
    __param(8, (0, common_1.Query)('page')),
    __param(9, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getAccountsDirectory", null);
__decorate([
    (0, common_1.Get)('accounts/:id'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get full individual admin profile, effective access, and session count' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getAccountDetails", null);
__decorate([
    (0, common_1.Patch)('accounts/:id'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Update admin profile, department, and compatible role' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, admin_accounts_dto_1.UpdateAdminAccountDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "updateAccount", null);
__decorate([
    (0, common_1.Get)('accounts/:id/sessions'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'List sessions for an admin account' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getAccountSessions", null);
__decorate([
    (0, common_1.Post)('accounts/:id/sessions/:sessionId/revoke'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke a specific session for an admin account' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Param)('sessionId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "revokeAccountSession", null);
__decorate([
    (0, common_1.Get)('accounts/:id/activity'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.audit.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get paginated audit activity history for an admin account' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('action')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getAccountActivity", null);
__decorate([
    (0, common_1.Post)('accounts/:id/resend-invite'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Regenerate one-time invite token for a pending INVITED admin' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "resendInvite", null);
__decorate([
    (0, common_1.Post)('accounts/:id/revoke-invite'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke a pending admin invitation' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)('reason')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "revokeInvite", null);
__decorate([
    (0, common_1.Post)('accounts/invite'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard, admin_rbac_guards_1.AdminScopeGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Invite a new platform admin (Super Admin only)' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, admin_dto_1.InviteAdminDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "inviteAdmin", null);
__decorate([
    (0, common_1.Patch)('accounts/:id/role'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard, admin_rbac_guards_1.AdminScopeGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Assign role to an admin account' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, admin_dto_1.UpdateAdminRoleDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "updateAdminRole", null);
__decorate([
    (0, common_1.Put)('accounts/:id/scopes'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard, admin_rbac_guards_1.AdminScopeGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Assign category and city scopes to an admin account' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, admin_dto_1.UpdateAdminScopesDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "updateAdminScopes", null);
__decorate([
    (0, common_1.Patch)('accounts/:id/suspend'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard, admin_rbac_guards_1.AdminScopeGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Suspend an admin account and revoke active sessions' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, admin_dto_1.AdminReasonDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "suspendAdmin", null);
__decorate([
    (0, common_1.Patch)('accounts/:id/reactivate'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard, admin_rbac_guards_1.AdminScopeGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Reactivate a suspended admin account' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, admin_dto_1.AdminReasonDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "reactivateAdmin", null);
__decorate([
    (0, common_1.Post)('accounts/:id/revoke-sessions'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard, admin_rbac_guards_1.AdminScopeGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke all active JWT sessions for an admin account' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, admin_dto_1.AdminReasonDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "revokeSessions", null);
__decorate([
    (0, common_1.Get)('roles'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'List all admin roles and assigned permissions' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listRoles", null);
__decorate([
    (0, common_1.Get)('permissions'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.accounts.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'List all granular platform permissions' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listPermissions", null);
__decorate([
    (0, common_1.Post)('roles'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.roles.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Create a custom admin role' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, admin_dto_1.CreateAdminRoleDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "createRole", null);
__decorate([
    (0, common_1.Put)('roles/:id/permissions'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.roles.manage'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Assign permissions to an admin role' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, admin_dto_1.AssignRolePermissionsDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "assignPermissions", null);
__decorate([
    (0, common_1.Get)('audit-logs'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.audit.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Query sanitized platform admin audit logs' }),
    __param(0, (0, common_1.Query)('action')),
    __param(1, (0, common_1.Query)('actorId')),
    __param(2, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listAuditLogs", null);
__decorate([
    (0, common_1.Get)('notifications'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'List database-backed notifications for the authenticated admin' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listNotifications", null);
__decorate([
    (0, common_1.Patch)('notifications/read-all'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Mark all admin notifications as read' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "markAllNotificationsRead", null);
__decorate([
    (0, common_1.Patch)('notifications/:id/read'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Mark a single admin notification as read' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "markNotificationRead", null);
__decorate([
    (0, common_1.Get)('search'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Permission-aware global search across Customers, Businesses, Bookings, Tickets, and Admins' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Query)('q')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "globalSearch", null);
__decorate([
    (0, common_1.Get)('system-health'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Check live backend, PostgreSQL, and Redis health status' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "systemHealth", null);
__decorate([
    (0, common_1.Get)('dashboard/filters'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get available city and category filter options' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardFilters", null);
__decorate([
    (0, common_1.Get)('dashboard/overview'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get Super Admin dashboard KPI metrics' }),
    __param(0, (0, common_1.Query)('city')),
    __param(1, (0, common_1.Query)('category')),
    __param(2, (0, common_1.Query)('preset')),
    __param(3, (0, common_1.Query)('startDate')),
    __param(4, (0, common_1.Query)('endDate')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardOverview", null);
__decorate([
    (0, common_1.Get)('dashboard/booking-trends'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get current vs previous period booking value trends' }),
    __param(0, (0, common_1.Query)('city')),
    __param(1, (0, common_1.Query)('category')),
    __param(2, (0, common_1.Query)('preset')),
    __param(3, (0, common_1.Query)('startDate')),
    __param(4, (0, common_1.Query)('endDate')),
    __param(5, (0, common_1.Query)('metric')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardBookingTrends", null);
__decorate([
    (0, common_1.Get)('dashboard/booking-status'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get booking status breakdown' }),
    __param(0, (0, common_1.Query)('city')),
    __param(1, (0, common_1.Query)('category')),
    __param(2, (0, common_1.Query)('preset')),
    __param(3, (0, common_1.Query)('startDate')),
    __param(4, (0, common_1.Query)('endDate')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardBookingStatus", null);
__decorate([
    (0, common_1.Get)('dashboard/pending-actions'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get actionable pending counts across workflows' }),
    __param(0, (0, common_1.Query)('city')),
    __param(1, (0, common_1.Query)('category')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardPendingActions", null);
__decorate([
    (0, common_1.Get)('dashboard/recent-bookings'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get latest 5 bookings for Super Admin dashboard' }),
    __param(0, (0, common_1.Query)('city')),
    __param(1, (0, common_1.Query)('category')),
    __param(2, (0, common_1.Query)('preset')),
    __param(3, (0, common_1.Query)('startDate')),
    __param(4, (0, common_1.Query)('endDate')),
    __param(5, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardRecentBookings", null);
__decorate([
    (0, common_1.Get)('dashboard/top-categories'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get top performing categories by bookings and revenue' }),
    __param(0, (0, common_1.Query)('city')),
    __param(1, (0, common_1.Query)('category')),
    __param(2, (0, common_1.Query)('preset')),
    __param(3, (0, common_1.Query)('startDate')),
    __param(4, (0, common_1.Query)('endDate')),
    __param(5, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardTopCategories", null);
__decorate([
    (0, common_1.Get)('dashboard/top-businesses'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get top performing businesses by booking value' }),
    __param(0, (0, common_1.Query)('city')),
    __param(1, (0, common_1.Query)('category')),
    __param(2, (0, common_1.Query)('preset')),
    __param(3, (0, common_1.Query)('startDate')),
    __param(4, (0, common_1.Query)('endDate')),
    __param(5, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardTopBusinesses", null);
__decorate([
    (0, common_1.Get)('dashboard/activity'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get recent readable platform activity events' }),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardActivity", null);
__decorate([
    (0, common_1.Get)('dashboard/alerts'),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('analytics.global.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Get live system alerts (DB, Redis, failed payments)' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboardAlerts", null);
exports.AdminController = AdminController = __decorate([
    (0, swagger_1.ApiTags)('admin'),
    (0, public_decorator_1.Public)() // Opt out of customer JwtAuthGuard; AdminAuthGuard enforces strict ADMIN_SESSION tokens
    ,
    (0, common_1.Controller)('admin'),
    __metadata("design:paramtypes", [admin_auth_service_1.AdminAuthService,
        admin_service_1.AdminService,
        admin_accounts_service_1.AdminAccountsService,
        admin_dashboard_service_1.AdminDashboardService])
], AdminController);
