import { Controller, Get, Post, Body, Patch, Param, Query, HttpException, HttpStatus, UseGuards } from '@nestjs/common';
import { TicketsService, Ticket } from './tickets.service';
import { Public } from '../../common/decorators/public.decorator';
import { AdminAuthGuard } from '../admin/guards/admin-auth.guard';
import { AdminPermissionsGuard, AdminScopeGuard } from '../admin/guards/admin-rbac.guards';
import { AdminPermissions, AdminScopeCheck, CurrentAdmin } from '../admin/decorators/admin-auth.decorator';
import { AdminPrincipal } from '../admin/admin.constants';

@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Public()
  @UseGuards(AdminAuthGuard, AdminPermissionsGuard, AdminScopeGuard)
  @AdminPermissions('tickets.read')
  @AdminScopeCheck({ categoryParam: 'category', cityParam: 'city' })
  @Get()
  findAll(
    @CurrentAdmin() admin: AdminPrincipal,
    @Query('category') category?: string,
    @Query('city') city?: string,
  ) {
    return this.ticketsService.findAll({ admin, category, city });
  }

  @Public()
  @Post()
  create(@Body() ticketData: Omit<Ticket, 'id' | 'status' | 'createdAt'>) {
    if (!ticketData.subject || !ticketData.message || !ticketData.targetType) {
      throw new HttpException('Missing required fields', HttpStatus.BAD_REQUEST);
    }
    return this.ticketsService.create(ticketData);
  }

  @Public()
  @UseGuards(AdminAuthGuard, AdminPermissionsGuard)
  @AdminPermissions('tickets.update')
  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body('status') status: 'OPEN' | 'PENDING' | 'RESOLVED'
  ) {
    if (!status || !['OPEN', 'PENDING', 'RESOLVED'].includes(status.toUpperCase())) {
      throw new HttpException('Invalid status', HttpStatus.BAD_REQUEST);
    }
    const updated = await this.ticketsService.updateStatus(id, status.toUpperCase() as any);
    if (!updated) {
      throw new HttpException('Ticket not found', HttpStatus.NOT_FOUND);
    }
    return updated;
  }
}
