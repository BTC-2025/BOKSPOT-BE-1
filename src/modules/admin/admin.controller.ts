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
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { AdminPrincipal } from './admin.constants';
import { AdminAccountsService } from './admin-accounts.service';
import { AdminAuthService } from './admin-auth.service';
import { AdminDashboardService, DashboardDatePreset } from './admin-dashboard.service';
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
  ChangeAdminPasswordDto,
  CreateAdminRoleDto,
  InviteAdminDto,
  MfaActionWithPasswordDto,
  UpdateAdminProfileDto,
  UpdateAdminRoleDto,
  UpdateAdminScopesDto,
  VerifyMfaDto,
} from './dto/admin.dto';
import { UpdateAdminAccountDto } from './dto/admin-accounts.dto';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminRolesGuard, AdminScopeGuard } from './guards/admin-rbac.guards';

@ApiTags('admin')
@Public() // Opt out of customer JwtAuthGuard; AdminAuthGuard enforces strict ADMIN_SESSION tokens
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminAuthService: AdminAuthService,
    private readonly adminService: AdminService,
    private readonly adminAccountsService: AdminAccountsService,
    private readonly dashboardService: AdminDashboardService,
  ) {}

  @Post('auth/login')
  @ApiOperation({ summary: 'Unified Admin & Super Admin login' })
  async login(@Body() dto: AdminLoginDto, @Req() req: any) {
    return this.adminAuthService.login(dto.email, dto.password, dto.mfaCode, {
      ipAddress: req.ip,
      userAgent: req.headers?.['user-agent'],
    });
  }

  @Get('auth/invite-preview')
  @ApiOperation({ summary: 'Preview invited admin email and role from invite token' })
  async previewInvite(@Query('token') token: string) {
    return this.adminAuthService.previewInvite(token);
  }

  @Post('auth/accept-invite')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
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

  @Patch('auth/profile')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update authenticated admin name, phone, and avatar URL' })
  async updateProfile(@CurrentAdmin() admin: AdminPrincipal, @Body() dto: UpdateAdminProfileDto) {
    return this.adminAuthService.updateProfile(admin, dto);
  }

  @Post('auth/change-password')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change authenticated admin password and revoke prior sessions' })
  async changePassword(
    @CurrentAdmin() admin: AdminPrincipal,
    @Body() dto: ChangeAdminPasswordDto,
    @Req() req: any,
  ) {
    return this.adminAuthService.changePassword(admin, dto, {
      ipAddress: req.ip,
      userAgent: req.headers?.['user-agent'],
    });
  }

  @Post('auth/mfa/setup')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize TOTP MFA secret & QR code for current admin' })
  async setupMfa(@CurrentAdmin() admin: AdminPrincipal) {
    return this.adminAuthService.setupMfa(admin);
  }

  @Post('auth/mfa/verify')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify TOTP code, enable MFA, and generate recovery codes' })
  async verifyMfa(@CurrentAdmin() admin: AdminPrincipal, @Body() dto: VerifyMfaDto) {
    return this.adminAuthService.verifyAndEnableMfa(admin, dto.code);
  }

  @Post('auth/mfa/disable')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Disable MFA with password re-authentication and TOTP/recovery code' })
  async disableMfa(@CurrentAdmin() admin: AdminPrincipal, @Body() dto: MfaActionWithPasswordDto) {
    return this.adminAuthService.disableMfa(admin, dto.password, dto.code);
  }

  @Post('auth/mfa/recovery-codes/regenerate')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Regenerate 8 one-time MFA recovery codes with re-authentication' })
  async regenerateRecoveryCodes(
    @CurrentAdmin() admin: AdminPrincipal,
    @Body() dto: MfaActionWithPasswordDto,
  ) {
    return this.adminAuthService.regenerateRecoveryCodes(admin, dto.password, dto.code);
  }

  @Get('auth/sessions')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions for the authenticated admin' })
  async listSessions(@CurrentAdmin() admin: AdminPrincipal) {
    return this.adminAuthService.listSessions(admin);
  }

  @Post('auth/sessions/revoke-others')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all other active sessions for the authenticated admin' })
  async revokeOtherSessions(@CurrentAdmin() admin: AdminPrincipal) {
    return this.adminAuthService.revokeOtherSessions(admin);
  }

  @Post('auth/sessions/:sessionId/revoke')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific active session for the authenticated admin' })
  async revokeOwnSession(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param('sessionId') sessionId: string,
  ) {
    return this.adminAuthService.revokeSession(admin, sessionId);
  }

  @Get('accounts')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard, AdminScopeGuard)
  @AdminPermissions('admin.accounts.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all platform admin accounts' })
  async listAdmins() {
    return this.adminService.listAdmins();
  }

  @Get('accounts/stats')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get admin accounts KPI summary counts' })
  async getAccountsStats() {
    return this.adminAccountsService.getStats();
  }

  @Get('accounts/directory')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Server-side filtered, sorted, paginated admin directory' })
  async getAccountsDirectory(
    @Query('search') search?: string,
    @Query('departmentId') departmentId?: string,
    @Query('roleCode') roleCode?: string,
    @Query('status') status?: string,
    @Query('mfa') mfa?: string,
    @Query('lastLogin') lastLogin?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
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

  @Get('accounts/:id')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get full individual admin profile, effective access, and session count' })
  async getAccountDetails(@Param('id') id: string) {
    return this.adminAccountsService.getAccountDetails(id);
  }

  @Patch('accounts/:id')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update admin profile, department, and compatible role' })
  async updateAccount(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateAdminAccountDto,
  ) {
    return this.adminAccountsService.updateAccount(actor, id, dto);
  }

  @Get('accounts/:id/sessions')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List sessions for an admin account' })
  async getAccountSessions(@Param('id') id: string) {
    return this.adminAccountsService.listAccountSessions(id);
  }

  @Post('accounts/:id/sessions/:sessionId/revoke')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific session for an admin account' })
  async revokeAccountSession(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
  ) {
    return this.adminAccountsService.revokeAccountSession(actor, id, sessionId);
  }

  @Get('accounts/:id/activity')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.audit.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get paginated audit activity history for an admin account' })
  async getAccountActivity(
    @Param('id') id: string,
    @Query('action') action?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminAccountsService.getAccountActivity(id, {
      action,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 15,
    });
  }

  @Post('accounts/:id/resend-invite')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Regenerate one-time invite token for a pending INVITED admin' })
  async resendInvite(@CurrentAdmin() actor: AdminPrincipal, @Param('id') id: string) {
    return this.adminAccountsService.resendInvite(actor, id);
  }

  @Post('accounts/:id/revoke-invite')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('admin.accounts.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a pending admin invitation' })
  async revokeInvite(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.adminAccountsService.revokeInvite(actor, id, reason);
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

  @Get('notifications')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List database-backed notifications for the authenticated admin' })
  async listNotifications(@CurrentAdmin() admin: AdminPrincipal, @Query('limit') limit?: string) {
    return this.adminService.listNotifications(admin, limit ? parseInt(limit, 10) : 25);
  }

  @Patch('notifications/read-all')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mark all admin notifications as read' })
  async markAllNotificationsRead(@CurrentAdmin() admin: AdminPrincipal) {
    return this.adminService.markAllNotificationsRead(admin);
  }

  @Patch('notifications/:id/read')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mark a single admin notification as read' })
  async markNotificationRead(@CurrentAdmin() admin: AdminPrincipal, @Param('id') id: string) {
    return this.adminService.markNotificationRead(admin, id);
  }

  @Get('search')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Permission-aware global search across Customers, Businesses, Bookings, Tickets, and Admins' })
  async globalSearch(@CurrentAdmin() admin: AdminPrincipal, @Query('q') q?: string) {
    return this.adminService.globalSearch(admin, q || '');
  }

  @Get('system-health')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Check live backend, PostgreSQL, and Redis health status' })
  async systemHealth() {
    return this.adminService.getSystemHealth();
  }

  // ---- Super Admin Dashboard APIs ----

  @Get('dashboard/filters')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get available city and category filter options' })
  async dashboardFilters() {
    return this.dashboardService.getFilterOptions();
  }

  @Get('dashboard/overview')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get Super Admin dashboard KPI metrics' })
  async dashboardOverview(
    @Query('city') city?: string,
    @Query('category') category?: string,
    @Query('preset') preset?: DashboardDatePreset,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.dashboardService.getOverview({ city, category, preset, startDate, endDate });
  }

  @Get('dashboard/booking-trends')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current vs previous period booking value trends' })
  async dashboardBookingTrends(
    @Query('city') city?: string,
    @Query('category') category?: string,
    @Query('preset') preset?: DashboardDatePreset,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('metric') metric?: 'gmv' | 'earnings' | 'refunds',
  ) {
    return this.dashboardService.getBookingTrends({
      city,
      category,
      preset,
      startDate,
      endDate,
      metric,
    });
  }

  @Get('dashboard/booking-status')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get booking status breakdown' })
  async dashboardBookingStatus(
    @Query('city') city?: string,
    @Query('category') category?: string,
    @Query('preset') preset?: DashboardDatePreset,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.dashboardService.getBookingStatus({ city, category, preset, startDate, endDate });
  }

  @Get('dashboard/pending-actions')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get actionable pending counts across workflows' })
  async dashboardPendingActions(
    @Query('city') city?: string,
    @Query('category') category?: string,
  ) {
    return this.dashboardService.getPendingActions({ city, category });
  }

  @Get('dashboard/recent-bookings')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get latest 5 bookings for Super Admin dashboard' })
  async dashboardRecentBookings(
    @Query('city') city?: string,
    @Query('category') category?: string,
    @Query('preset') preset?: DashboardDatePreset,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: string,
  ) {
    return this.dashboardService.getRecentBookings(
      { city, category, preset, startDate, endDate },
      limit ? parseInt(limit, 10) : 5,
    );
  }

  @Get('dashboard/top-categories')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get top performing categories by bookings and revenue' })
  async dashboardTopCategories(
    @Query('city') city?: string,
    @Query('category') category?: string,
    @Query('preset') preset?: DashboardDatePreset,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: string,
  ) {
    return this.dashboardService.getTopCategories(
      { city, category, preset, startDate, endDate },
      limit ? parseInt(limit, 10) : 5,
    );
  }

  @Get('dashboard/top-businesses')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get top performing businesses by booking value' })
  async dashboardTopBusinesses(
    @Query('city') city?: string,
    @Query('category') category?: string,
    @Query('preset') preset?: DashboardDatePreset,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: string,
  ) {
    return this.dashboardService.getTopBusinesses(
      { city, category, preset, startDate, endDate },
      limit ? parseInt(limit, 10) : 5,
    );
  }

  @Get('dashboard/activity')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get recent readable platform activity events' })
  async dashboardActivity(@Query('limit') limit?: string) {
    return this.dashboardService.getActivity(limit ? parseInt(limit, 10) : 10);
  }

  @Get('dashboard/alerts')
  @UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
  @AdminRoles('SUPER_ADMIN')
  @AdminPermissions('analytics.global.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get live system alerts (DB, Redis, failed payments)' })
  async dashboardAlerts() {
    return this.dashboardService.getAlerts();
  }
}

