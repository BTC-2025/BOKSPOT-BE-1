import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { buildTicketScopeWhere } from '../admin/admin-access.evaluator';
import { AdminPrincipal } from '../admin/admin.constants';

export interface Ticket {
  id: string;
  ticketCode?: string;
  targetType: 'ADMIN' | 'BUSINESS';
  merchantId?: string;
  merchantName?: string;
  categorySlug?: string;
  city?: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'PENDING' | 'RESOLVED';
  createdAt: string;
}

@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  private toTicket(row: any): Ticket {
    return {
      id: row.ticketCode || row.id,
      ticketCode: row.ticketCode,
      targetType: row.targetType,
      merchantId: row.merchantId ?? undefined,
      merchantName: row.merchantName ?? undefined,
      categorySlug: row.categorySlug ?? undefined,
      city: row.city ?? undefined,
      subject: row.subject,
      message: row.message,
      status: row.status,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    };
  }

  async findAll(filters?: { admin?: AdminPrincipal; category?: string; city?: string }): Promise<Ticket[]> {
    const scopeWhere = buildTicketScopeWhere(filters?.admin);
    const andConditions: any[] = [];
    if (Object.keys(scopeWhere).length > 0) {
      andConditions.push(scopeWhere);
    }
    if (filters?.category) {
      andConditions.push({ categorySlug: filters.category.trim().toLowerCase() });
    }
    if (filters?.city) {
      andConditions.push({ city: { equals: filters.city.trim(), mode: 'insensitive' } });
    }
    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const rows = await this.prisma.supportTicket.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toTicket(r));
  }

  async create(ticketData: Omit<Ticket, 'id' | 'status' | 'createdAt'>): Promise<Ticket> {
    const ticketCode = 'TKT-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    const row = await this.prisma.supportTicket.create({
      data: {
        ticketCode,
        targetType: ticketData.targetType,
        merchantId: ticketData.merchantId || null,
        merchantName: ticketData.merchantName || null,
        categorySlug: ticketData.categorySlug ? ticketData.categorySlug.trim().toLowerCase() : null,
        city: ticketData.city ? ticketData.city.trim().toLowerCase() : null,
        subject: ticketData.subject,
        message: ticketData.message,
        status: 'OPEN',
      },
    });
    try {
      await this.prisma.adminNotification.create({
        data: {
          recipientAdminId: null,
          type: 'TICKET_CREATED',
          title: `New Support Ticket (${ticketCode})`,
          message: ticketData.subject,
          link: '/superadmin/tickets',
        },
      });
    } catch {
      // Non-blocking notification
    }
    return this.toTicket(row);
  }

  async updateStatus(id: string, status: 'OPEN' | 'PENDING' | 'RESOLVED'): Promise<Ticket | null> {
    const existing = await this.prisma.supportTicket.findFirst({
      where: { OR: [{ ticketCode: id }, { id: /^[0-9a-f-]{36}$/i.test(id) ? id : '00000000-0000-0000-0000-000000000000' }] },
    });
    if (!existing) return null;

    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        status,
        resolvedAt: status === 'RESOLVED' ? new Date() : null,
      },
    });
    return this.toTicket(updated);
  }
}
