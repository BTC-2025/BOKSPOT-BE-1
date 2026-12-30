import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { AdminPrincipal } from './admin.constants';
import { AdminRolesService } from './admin-roles.service';
import {
  AdminPermissions,
  AdminRoles,
  CurrentAdmin,
} from './decorators/admin-auth.decorator';
import {
  AssignMemberToRoleDto,
  CreateRoleV2Dto,
  DuplicateRoleDto,
  UpdateRolePermissionsV2Dto,
  UpdateRoleV2Dto,
} from './dto/role.dto';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminRolesGuard } from './guards/admin-rbac.guards';

@ApiTags('admin-roles')
@Public()
@UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
@AdminRoles('SUPER_ADMIN')
@AdminPermissions('admin.roles.manage')
@ApiBearerAuth()
@Controller('admin/roles')
export class AdminRolesController {
  constructor(private readonly rolesService: AdminRolesService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get role KPI summary statistics' })
  async stats() {
    return this.rolesService.getStats();
  }

  @Get('catalogue')
  @ApiOperation({ summary: 'Get centralized module & permission catalogue' })
  async catalogue() {
    return this.rolesService.getCatalogue();
  }

  @Get('directory')
  @ApiOperation({ summary: 'List roles with department, type, status filters, and pagination' })
  async directory(
    @Query('departmentId') departmentId?: string,
    @Query('search') search?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.rolesService.listDirectory({
      departmentId,
      search,
      type,
      status,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get role details by ID' })
  async findOne(@Param('id') id: string) {
    return this.rolesService.getRoleById(id);
  }

  @Post('v2')
  @ApiOperation({ summary: 'Create a custom role with department scoping' })
  async createV2(@CurrentAdmin() actor: AdminPrincipal, @Body() dto: CreateRoleV2Dto) {
    return this.rolesService.createRole(actor, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit role metadata, department, or active status' })
  async update(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateRoleV2Dto,
  ) {
    return this.rolesService.updateRole(actor, id, dto);
  }

  @Post(':id/duplicate')
  @ApiOperation({ summary: 'Duplicate an eligible role without copying members' })
  async duplicate(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: DuplicateRoleDto,
  ) {
    return this.rolesService.duplicateRole(actor, id, dto);
  }

  @Post(':id/archive')
  @ApiOperation({ summary: 'Archive a custom role preserving audit history' })
  async archive(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.rolesService.archiveRole(actor, id, reason);
  }

  @Put(':id/permissions-matrix')
  @ApiOperation({ summary: 'Atomically update role permissions with concurrency check' })
  async updatePermissions(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateRolePermissionsV2Dto,
  ) {
    return this.rolesService.updatePermissions(actor, id, dto);
  }

  @Get(':id/members')
  @ApiOperation({ summary: 'List admin accounts assigned to this role' })
  async members(
    @Param('id') id: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.rolesService.listRoleMembers(id, {
      search,
      status,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
    });
  }

  @Post(':id/members')
  @ApiOperation({ summary: 'Assign an eligible admin account to this role' })
  async assignMember(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: AssignMemberToRoleDto,
  ) {
    return this.rolesService.assignMemberToRole(actor, id, dto);
  }

  @Get(':id/activity')
  @ApiOperation({ summary: 'Get role-related audit activity logs' })
  async activity(
    @Param('id') id: string,
    @Query('action') action?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.rolesService.getRoleActivity(id, {
      action,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 15,
    });
  }
}

