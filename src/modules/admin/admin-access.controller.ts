import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { AdminAccessService } from './admin-access.service';
import { AdminPrincipal } from './admin.constants';
import {
  AdminPermissions,
  AdminRoles,
  CurrentAdmin,
} from './decorators/admin-auth.decorator';
import {
  ExtendAccessDto,
  RevokeAccessDto,
  UpdateEmployeeAccessDto,
} from './dto/access-management.dto';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminRolesGuard } from './guards/admin-rbac.guards';

@ApiTags('admin-access-management')
@Public()
@UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
@AdminRoles('SUPER_ADMIN')
@AdminPermissions('admin.accounts.manage')
@ApiBearerAuth()
@Controller('admin/access')
export class AdminAccessController {
  constructor(private readonly accessService: AdminAccessService) {}

  @Get('directory')
  @ApiOperation({ summary: 'List administrators for Access Management left directory' })
  async directory(
    @Query('search') search?: string,
    @Query('departmentId') departmentId?: string,
    @Query('roleId') roleId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.accessService.getDirectory({
      search,
      departmentId,
      roleId,
      status,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 12,
    });
  }

  @Get('cities')
  @ApiOperation({ summary: 'Get eligible platform cities from merchant and service records' })
  async cities() {
    return this.accessService.getEligibleCities();
  }

  @Get('categories')
  @ApiOperation({ summary: 'Get eligible platform categories and subcategories' })
  async categories() {
    return this.accessService.getEligibleCategories();
  }

  @Get('businesses')
  @ApiOperation({ summary: 'Get eligible businesses filtered by cities and categories' })
  async businesses(
    @Query('search') search?: string,
    @Query('cities') cities?: string,
    @Query('categories') categories?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.accessService.getEligibleBusinesses({
      search,
      cities: cities ? cities.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      categories: categories
        ? categories.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
    });
  }

  @Get('overview')
  @ApiOperation({ summary: 'Access Overview audit directory and summary stats' })
  async overview(
    @Query('city') city?: string,
    @Query('category') category?: string,
    @Query('businessId') businessId?: string,
    @Query('departmentId') departmentId?: string,
    @Query('roleId') roleId?: string,
    @Query('status') status?: string,
    @Query('validity') validity?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.accessService.getAccessOverview({
      city,
      category,
      businessId,
      departmentId,
      roleId,
      status,
      validity,
      search,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
    });
  }

  @Get('employees/:adminId')
  @ApiOperation({ summary: 'Get individual administrator scope configuration and effective access' })
  async employeeAccess(@Param('adminId') adminId: string) {
    return this.accessService.getEmployeeAccess(adminId);
  }

  @Put('employees/:adminId')
  @ApiOperation({ summary: 'Atomically update employee city, category, business, and validity scopes' })
  async updateEmployeeAccess(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('adminId') adminId: string,
    @Body() dto: UpdateEmployeeAccessDto,
  ) {
    return this.accessService.updateEmployeeAccess(actor, adminId, dto);
  }

  @Post('employees/:adminId/extend')
  @ApiOperation({ summary: 'Extend temporary or custom access expiration' })
  async extendAccess(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('adminId') adminId: string,
    @Body() dto: ExtendAccessDto,
  ) {
    return this.accessService.extendAccess(actor, adminId, dto.validUntil, dto.reason);
  }

  @Post('employees/:adminId/revoke')
  @ApiOperation({ summary: 'Revoke operational access for an administrator' })
  async revokeAccess(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param('adminId') adminId: string,
    @Body() dto: RevokeAccessDto,
  ) {
    return this.accessService.revokeAccess(actor, adminId, dto.reason);
  }

  @Get('employees/:adminId/history')
  @ApiOperation({ summary: 'Get employee-specific access change history' })
  async history(
    @Param('adminId') adminId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.accessService.getAccessHistory(adminId, {
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 15,
    });
  }
}

