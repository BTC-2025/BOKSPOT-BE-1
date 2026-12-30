import {
  Body,
  Controller,
  Delete,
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
import { AdminDepartmentsService } from './admin-departments.service';
import {
  AdminPermissions,
  AdminRoles,
  CurrentAdmin,
} from './decorators/admin-auth.decorator';
import {
  AddDepartmentMemberDto,
  AssignDepartmentManagerDto,
  CreateDepartmentDto,
  TransferDepartmentMemberDto,
  UpdateDepartmentDto,
  UpdateDepartmentMemberRoleDto,
  UpdateDepartmentModulesDto,
} from './dto/department.dto';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminRolesGuard } from './guards/admin-rbac.guards';

@ApiTags('admin-departments')
@Public()
@UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
@AdminRoles('SUPER_ADMIN')
@AdminPermissions('admin.accounts.manage')
@ApiBearerAuth()
@Controller('admin/departments')
export class AdminDepartmentsController {
  constructor(private readonly departmentsService: AdminDepartmentsService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get department KPI summary counts' })
  async getStats() {
    return this.departmentsService.getStats();
  }

  @Get('modules')
  @ApiOperation({ summary: 'List configurable platform modules and their permissions' })
  async getModules() {
    return this.departmentsService.getAvailableModules();
  }

  @Get()
  @ApiOperation({ summary: 'List departments with search, status filter, and pagination' })
  async list(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.departmentsService.listDepartments({
      search,
      status,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    });
  }

  @Post()
  @ApiOperation({ summary: 'Create a new platform department' })
  async create(@CurrentAdmin() actor: AdminPrincipal, @Body() dto: CreateDepartmentDto) {
    return this.departmentsService.createDepartment(actor, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get department details' })
  async findOne(@Param('id') id: string) {
    return this.departmentsService.getDepartmentById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update department details, status, or allowed modules' })
  async update(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departmentsService.updateDepartment(actor, id, dto);
  }

  @Post(':id/archive')
  @ApiOperation({ summary: 'Archive a department without deleting audit history' })
  async archive(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.departmentsService.archiveDepartment(actor, id, reason);
  }

  @Patch(':id/manager')
  @ApiOperation({ summary: 'Assign, replace, or remove department manager' })
  async assignManager(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: AssignDepartmentManagerDto,
  ) {
    return this.departmentsService.assignManager(actor, id, dto);
  }

  @Put(':id/modules')
  @ApiOperation({ summary: 'Configure allowed platform modules for the department' })
  async updateModules(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentModulesDto,
  ) {
    return this.departmentsService.updateModules(actor, id, dto);
  }

  @Get(':id/members')
  @ApiOperation({ summary: 'List department members with search, role/status filters, and pagination' })
  async listMembers(
    @Param('id') id: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('roleCode') roleCode?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.departmentsService.listMembers(id, {
      search,
      status,
      roleCode,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
    });
  }

  @Post(':id/members')
  @ApiOperation({ summary: 'Add an existing admin account to the department' })
  async addMember(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Body() dto: AddDepartmentMemberDto,
  ) {
    return this.departmentsService.addMember(actor, id, dto);
  }

  @Patch(':id/members/:adminId/role')
  @ApiOperation({ summary: 'Assign or change a department member role' })
  async updateMemberRole(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Param('adminId') adminId: string,
    @Body() dto: UpdateDepartmentMemberRoleDto,
  ) {
    return this.departmentsService.updateMemberRole(actor, id, adminId, dto);
  }

  @Post(':id/members/:adminId/transfer')
  @ApiOperation({ summary: 'Transfer a department member to another department' })
  async transferMember(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Param('adminId') adminId: string,
    @Body() dto: TransferDepartmentMemberDto,
  ) {
    return this.departmentsService.transferMember(actor, id, adminId, dto);
  }

  @Delete(':id/members/:adminId')
  @ApiOperation({ summary: 'Remove a member from the department without deleting their admin account' })
  async removeMember(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('id') id: string,
    @Param('adminId') adminId: string,
    @Query('reason') reason?: string,
  ) {
    return this.departmentsService.removeMember(actor, id, adminId, reason);
  }

  @Get(':id/roles')
  @ApiOperation({ summary: 'Get department roles and effective intersected permissions' })
  async getRoles(@Param('id') id: string) {
    return this.departmentsService.getDepartmentRoles(id);
  }

  @Get(':id/activity')
  @ApiOperation({ summary: 'Get department audit activity logs with filters and pagination' })
  async getActivity(
    @Param('id') id: string,
    @Query('action') action?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.departmentsService.getDepartmentActivity(id, {
      action,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 15,
    });
  }
}

