import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AdminActivityService } from './admin-activity.service';
import { AdminPrincipal } from './admin.constants';
import {
  AdminPermissions,
  AdminRoles,
  CurrentAdmin,
} from './decorators/admin-auth.decorator';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminRolesGuard } from './guards/admin-rbac.guards';

@ApiTags('admin-activity-logs')
@Public()
@UseGuards(AdminAuthGuard, AdminRolesGuard, AdminPermissionsGuard)
@AdminRoles('SUPER_ADMIN')
@AdminPermissions('admin.audit.read')
@ApiBearerAuth()
@Controller('admin/activity-logs')
export class AdminActivityController {
  constructor(private readonly activityService: AdminActivityService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get Activity Logs KPI counts and previous-period comparison' })
  async stats(
    @Query('datePreset') datePreset?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.activityService.getStats({ datePreset, dateFrom, dateTo });
  }

  @Get('filters')
  @ApiOperation({ summary: 'Get filter options for Activity Logs' })
  async filters() {
    return this.activityService.getFilterOptions();
  }

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ summary: 'Export filtered Activity Logs as formula-safe CSV' })
  async exportCsv(
    @CurrentAdmin() actor: AdminPrincipal,
    @Res() res: Response,
    @Query('search') search?: string,
    @Query('department') department?: string,
    @Query('module') module?: string,
    @Query('action') action?: string,
    @Query('result') result?: string,
    @Query('severity') severity?: string,
    @Query('role') role?: string,
    @Query('adminId') adminId?: string,
    @Query('ipAddress') ipAddress?: string,
    @Query('datePreset') datePreset?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('quickFilter') quickFilter?: string,
  ) {
    const csv = await this.activityService.exportCsv(actor, {
      search,
      department,
      module,
      action,
      result,
      severity,
      role,
      adminId,
      ipAddress,
      datePreset,
      dateFrom,
      dateTo,
      quickFilter,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Disposition', `attachment; filename="bokspot-activity-logs-${stamp}.csv"`);
    res.send(csv);
  }

  @Get()
  @ApiOperation({ summary: 'List Activity Logs with server-side filtering and pagination' })
  async list(
    @Query('search') search?: string,
    @Query('department') department?: string,
    @Query('module') module?: string,
    @Query('action') action?: string,
    @Query('result') result?: string,
    @Query('severity') severity?: string,
    @Query('role') role?: string,
    @Query('adminId') adminId?: string,
    @Query('ipAddress') ipAddress?: string,
    @Query('datePreset') datePreset?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('quickFilter') quickFilter?: string,
    @Query('sortOrder') sortOrder?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.activityService.listLogs({
      search,
      department,
      module,
      action,
      result,
      severity,
      role,
      adminId,
      ipAddress,
      datePreset,
      dateFrom,
      dateTo,
      quickFilter,
      sortOrder,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 25,
    });
  }

  @Get(':id/related')
  @ApiOperation({ summary: 'Get recent related activity events for the same affected resource' })
  async related(@Param('id') id: string) {
    return this.activityService.getRelatedLogs(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get full activity event details and before/after changes' })
  async findOne(@Param('id') id: string) {
    return this.activityService.getLogById(id);
  }
}

