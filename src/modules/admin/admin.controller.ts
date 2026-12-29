import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { AdminPrincipal } from './admin.constants';
import { AdminAuthService } from './admin-auth.service';
import { AdminService } from './admin.service';
import {
  AdminPermissions,
  AdminRoles,
  CurrentAdmin,
} from './decorators/admin-auth.decorator';
import {
  AcceptAdminInviteDto,
  AdminLoginDto,
  AdminReasonDto,
  AssignRolePermissionsDto,
  CreateAdminRoleDto,
  InviteAdminDto,
  UpdateAdminRoleDto,
  UpdateAdminScopesDto,
  VerifyMfaDto,
} from './dto/admin.dto';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminRolesGuard, AdminScopeGuard } from './guards/admin-rbac.guards';

@ApiTags('admin')
@Public() // Opt out of customer JwtAuthGuard; AdminAuthGuard enforces strict ADMIN_SESSION tokens
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminAuthService: AdminAuthService,
    private readonly adminService: AdminService,
  ) {}

  @Post('auth/login')
  @ApiOperation({ summary: 'Unified Admin & Super Admin login' })
  async login(@Body() dto: AdminLoginDto, @Req() req: any) {
    return this.adminAuthService.login(dto.email, dto.password, dto.mfaCode, {
      ipAddress: req.ip,
      userAgent: req.headers?.['user-agent'],
    });
  }

  @Post('auth/accept-invite')
  @ApiOperation({ summary: 'Accept admin invitation and set password' })
  async acceptInvite(@Body() dto: AcceptAdminInviteDto) {
    return this.adminAuthService.acceptInvite(dto.token, dto.password, dto.name);
  }

  @Get('auth/me')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current authenticated admin profile, role, permissions & scopes' })
  async me(@CurrentAdmin() admin: AdminPrincipal) {
    return admin;
  }

  @Post('auth/mfa/setup')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize TOTP MFA secret for current admin' })
  async setupMfa(@CurrentAdmin() admin: AdminPrincipal) {
    return this.adminAuthService.setupMfa(admin);
  }

  @Post('auth/mfa/verify')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify TOTP code and enable MFA for current admin' })
  async verifyMfa(@CurrentAdmin() admin: AdminPrincipal, @Body() dto: VerifyMfaDto) {
    return this.adminAuthService.verifyAndEnableMfa(admin, dto.code);
  }

  @Get('accounts')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard, AdminScopeGuard)
  @AdminPermissions('admin.accounts.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all platform admin accounts' })
  async listAdmins() {
    return this.adminService.listAdmins();
  }

  @Post('accounts/invite')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard, AdminScopeGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Invite a new platform admin (Super Admin only)' })
  async inviteAdmin(@CurrentAdmin() actor: AdminPrincipal, @Body() dto: InviteAdminDto) {
    return this.adminService.inviteAdmin(actor, dto);
  }

  @Patch('accounts/:id/role')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard, AdminScopeGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Assign role to an admin account' })
  async updateAdminRole(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateAdminRoleDto,
  ) {
    return this.adminService.updateAdminRole(actor, id, dto);
  }

  @Put('accounts/:id/scopes')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard, AdminScopeGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Assign category and city scopes to an admin account' })
  async updateAdminScopes(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateAdminScopesDto,
  ) {
    return this.adminService.updateAdminScopes(actor, id, dto);
  }

  @Patch('accounts/:id/suspend')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard, AdminScopeGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Suspend an admin account and revoke active sessions' })
  async suspendAdmin(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: AdminReasonDto,
  ) {
    return this.adminService.suspendAdmin(actor, id, dto.reason);
  }

  @Patch('accounts/:id/reactivate')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard, AdminScopeGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reactivate a suspended admin account' })
  async reactivateAdmin(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: AdminReasonDto,
  ) {
    return this.adminService.reactivateAdmin(actor, id, dto.reason);
  }

  @Post('accounts/:id/revoke-sessions')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard, AdminScopeGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all active JWT sessions for an admin account' })
  async revokeSessions(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: AdminReasonDto,
  ) {
    return this.adminService.revokeSessions(actor, id, dto.reason);
  }

  @Get('roles')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminPermissions('admin.accounts.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all admin roles and assigned permissions' })
  async listRoles() {
    return this.adminService.listRoles();
  }

  @Get('permissions')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminPermissions('admin.accounts.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all granular platform permissions' })
  async listPermissions() {
    return this.adminService.listPermissions();
  }

  @Post('roles')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.roles.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a custom admin role' })
  async createRole(@CurrentAdmin() actor: AdminPrincipal, @Body() dto: CreateAdminRoleDto) {
    return this.adminService.createRole(actor, dto);
  }

  @Put('roles/:id/permissions')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.roles.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Assign permissions to an admin role' })
  async assignPermissions(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: AssignRolePermissionsDto,
  ) {
    return this.adminService.assignPermissionsToRole(actor, id, dto);
  }

  @Get('audit-logs')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminPermissions('admin.audit.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Query sanitized platform admin audit logs' })
  async listAuditLogs(
    @Query('action') action?: string,
    @Query('actorId') actorId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.listAuditLogs({
      action,
      actorId,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }
}

