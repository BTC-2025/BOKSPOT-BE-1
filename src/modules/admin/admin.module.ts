import { Global, Module } from '@nestjs/common';
import { AdminAuditService } from './admin-audit.service';
import { AdminAuthService } from './admin-auth.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminRolesGuard, AdminScopeGuard } from './guards/admin-rbac.guards';

@Global()
@Module({
  controllers: [AdminController],
  providers: [
    AdminService,
    AdminAuthService,
    AdminAuditService,
    AdminAuthGuard,
    AdminRolesGuard,
    AdminPermissionsGuard,
    AdminScopeGuard,
  ],
  exports: [
    AdminService,
    AdminAuthService,
    AdminAuditService,
    AdminAuthGuard,
    AdminRolesGuard,
    AdminPermissionsGuard,
    AdminScopeGuard,
  ],
})
export class AdminModule {}

