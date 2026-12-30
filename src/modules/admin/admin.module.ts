import { Global, Module } from '@nestjs/common';
import { AdminAccessController } from './admin-access.controller';
import { AdminAccessService } from './admin-access.service';
import { AdminAccountsService } from './admin-accounts.service';
import { AdminActivityController } from './admin-activity.controller';
import { AdminActivityService } from './admin-activity.service';
import { AdminAuditService } from './admin-audit.service';
import { AdminAuthService } from './admin-auth.service';
import { AdminController } from './admin.controller';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminDepartmentsController } from './admin-departments.controller';
import { AdminDepartmentsService } from './admin-departments.service';
import { AdminInvitationsController } from './admin-invitations.controller';
import { AdminInvitationsService } from './admin-invitations.service';
import { AdminMailService } from './admin-mail.service';
import { AdminRolesController } from './admin-roles.controller';
import { AdminRolesService } from './admin-roles.service';
import { AdminService } from './admin.service';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminRolesGuard, AdminScopeGuard } from './guards/admin-rbac.guards';

@Global()
@Module({
  controllers: [
    AdminController,
    AdminDepartmentsController,
    AdminRolesController,
    AdminInvitationsController,
    AdminAccessController,
    AdminActivityController,
  ],
  providers: [
    AdminService,
    AdminAccessService,
    AdminActivityService,
    AdminAccountsService,
    AdminAuthService,
    AdminAuditService,
    AdminDashboardService,
    AdminDepartmentsService,
    AdminRolesService,
    AdminInvitationsService,
    AdminMailService,
    AdminAuthGuard,
    AdminRolesGuard,
    AdminPermissionsGuard,
    AdminScopeGuard,
  ],
  exports: [
    AdminService,
    AdminAccessService,
    AdminActivityService,
    AdminAccountsService,
    AdminAuthService,
    AdminAuditService,
    AdminDashboardService,
    AdminDepartmentsService,
    AdminRolesService,
    AdminInvitationsService,
    AdminMailService,
    AdminAuthGuard,
    AdminRolesGuard,
    AdminPermissionsGuard,
    AdminScopeGuard,
  ],
})
export class AdminModule {}
