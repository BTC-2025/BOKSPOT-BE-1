"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TicketsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const admin_access_evaluator_1 = require("../admin/admin-access.evaluator");
let TicketsService = class TicketsService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    toTicket(row) {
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
    async findAll(filters) {
        const scopeWhere = (0, admin_access_evaluator_1.buildTicketScopeWhere)(filters?.admin);
        const andConditions = [];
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
    async create(ticketData) {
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
        }
        catch {
            // Non-blocking notification
        }
        return this.toTicket(row);
    }
    async updateStatus(id, status) {
        const existing = await this.prisma.supportTicket.findFirst({
            where: { OR: [{ ticketCode: id }, { id: /^[0-9a-f-]{36}$/i.test(id) ? id : '00000000-0000-0000-0000-000000000000' }] },
        });
        if (!existing)
            return null;
        const updated = await this.prisma.supportTicket.update({
            where: { id: existing.id },
            data: {
                status,
                resolvedAt: status === 'RESOLVED' ? new Date() : null,
            },
        });
        return this.toTicket(updated);
    }
};
exports.TicketsService = TicketsService;
exports.TicketsService = TicketsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], TicketsService);
