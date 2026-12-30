"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminModule = void 0;
const common_1 = require("@nestjs/common");
const admin_access_controller_1 = require("./admin-access.controller");
const admin_access_service_1 = require("./admin-access.service");
const admin_accounts_service_1 = require("./admin-accounts.service");
const admin_activity_controller_1 = require("./admin-activity.controller");
const admin_activity_service_1 = require("./admin-activity.service");
const admin_audit_service_1 = require("./admin-audit.service");
const admin_auth_service_1 = require("./admin-auth.service");
const admin_controller_1 = require("./admin.controller");
const admin_dashboard_service_1 = require("./admin-dashboard.service");
const admin_departments_controller_1 = require("./admin-departments.controller");
const admin_departments_service_1 = require("./admin-departments.service");
const admin_invitations_controller_1 = require("./admin-invitations.controller");
const admin_invitations_service_1 = require("./admin-invitations.service");
const admin_mail_service_1 = require("./admin-mail.service");
const admin_roles_controller_1 = require("./admin-roles.controller");
const admin_roles_service_1 = require("./admin-roles.service");
const admin_service_1 = require("./admin.service");
const admin_auth_guard_1 = require("./guards/admin-auth.guard");
const admin_rbac_guards_1 = require("./guards/admin-rbac.guards");
let AdminModule = class AdminModule {
};
exports.AdminModule = AdminModule;
exports.AdminModule = AdminModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        controllers: [
            admin_controller_1.AdminController,
            admin_departments_controller_1.AdminDepartmentsController,
            admin_roles_controller_1.AdminRolesController,
            admin_invitations_controller_1.AdminInvitationsController,
            admin_access_controller_1.AdminAccessController,
            admin_activity_controller_1.AdminActivityController,
        ],
        providers: [
            admin_service_1.AdminService,
            admin_access_service_1.AdminAccessService,
            admin_activity_service_1.AdminActivityService,
            admin_accounts_service_1.AdminAccountsService,
            admin_auth_service_1.AdminAuthService,
            admin_audit_service_1.AdminAuditService,
            admin_dashboard_service_1.AdminDashboardService,
            admin_departments_service_1.AdminDepartmentsService,
            admin_roles_service_1.AdminRolesService,
            admin_invitations_service_1.AdminInvitationsService,
            admin_mail_service_1.AdminMailService,
            admin_auth_guard_1.AdminAuthGuard,
            admin_rbac_guards_1.AdminRolesGuard,
            admin_rbac_guards_1.AdminPermissionsGuard,
            admin_rbac_guards_1.AdminScopeGuard,
        ],
        exports: [
            admin_service_1.AdminService,
            admin_access_service_1.AdminAccessService,
            admin_activity_service_1.AdminActivityService,
            admin_accounts_service_1.AdminAccountsService,
            admin_auth_service_1.AdminAuthService,
            admin_audit_service_1.AdminAuditService,
            admin_dashboard_service_1.AdminDashboardService,
            admin_departments_service_1.AdminDepartmentsService,
            admin_roles_service_1.AdminRolesService,
            admin_invitations_service_1.AdminInvitationsService,
            admin_mail_service_1.AdminMailService,
            admin_auth_guard_1.AdminAuthGuard,
            admin_rbac_guards_1.AdminRolesGuard,
            admin_rbac_guards_1.AdminPermissionsGuard,
            admin_rbac_guards_1.AdminScopeGuard,
        ],
    })
], AdminModule);
