import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { AdminPrincipal } from './admin.constants';
import { AdminInvitationsService } from './admin-invitations.service';
import {
  AdminPermissions,
  AdminRoles,
  CurrentAdmin,
} from './decorators/admin-auth.decorator';
import {
  CreateAdminInvitationDto,
  ResendAdminInvitationDto,
  RevokeAdminInvitationDto,
} from './dto/invitation.dto';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminRolesGuard } from './guards/admin-rbac.guards';

@ApiTags('admin-invitations')
@Public()
@UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
@AdminRoles('SUPER_ADMIN')
@AdminPermissions('admin.accounts.manage')
@ApiBearerAuth()
@Controller('admin/invitations')
export class AdminInvitationsController {
  constructor(private readonly invitationsService: AdminInvitationsService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get invitation KPI summary counts' })
  async stats() {
    return this.invitationsService.getStats();
  }

  @Get('preview-access')
  @ApiOperation({ summary: 'Preview effective access for a department and role' })
  async previewAccess(
    @Query('roleId') roleId: string,
    @Query('departmentId') departmentId?: string,
  ) {
    return this.invitationsService.previewEffectiveAccess(roleId, departmentId);
  }

  @Get('directory')
  @ApiOperation({ summary: 'List invitations with server-side filtering, sorting, and pagination' })
  async directory(
    @Query('search') search?: string,
    @Query('departmentId') departmentId?: string,
    @Query('roleId') roleId?: string,
    @Query('status') status?: string,
    @Query('invitedById') invitedById?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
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

  @Get(':id')
  @ApiOperation({ summary: 'Get invitation details, effective access preview, and timeline' })
  async details(@Param('id') id: string) {
    return this.invitationsService.getDetails(id);
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Create and send a new admin invitation' })
  async create(
    @CurrentAdmin() actor: AdminPrincipal,
    @Body() dto: CreateAdminInvitationDto,
  ) {
    return this.invitationsService.createInvitation(actor, dto);
  }

  @Post(':id/resend')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Resend pending or expired invitation with fresh single-use token' })
  async resend(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: ResendAdminInvitationDto,
  ) {
    return this.invitationsService.resendInvitation(actor, id, dto);
  }

  @Post(':id/revoke')
  @ApiOperation({ summary: 'Revoke a pending invitation with reason' })
  async revoke(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: RevokeAdminInvitationDto,
  ) {
    return this.invitationsService.revokeInvitation(actor, id, dto.reason);
  }
}

