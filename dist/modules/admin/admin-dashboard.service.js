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
exports.AdminDashboardService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const admin_service_1 = require("./admin.service");
const IST_OFFSET_MS = 330 * 60 * 1000; // Asia/Kolkata (+05:30)
const ELIGIBLE_GMV_STATUSES = ['CONFIRMED', 'COMPLETED', 'CHECKED_IN'];
function toIstParts(utcDate) {
    const ist = new Date(utcDate.getTime() + IST_OFFSET_MS);
    return {
        year: ist.getUTCFullYear(),
        month: ist.getUTCMonth(),
        day: ist.getUTCDate(),
    };
}
function istMidnightToUtc(year, month, day) {
    return new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS);
}
function istEndOfDayToUtc(year, month, day) {
    return new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS);
}
function calcGrowthPct(current, previous) {
    if (previous === 0)
        return null; // Avoid misleading % when previous period is 0
    return Math.round(((current - previous) / previous) * 1000) / 10;
}
function humanizeAuditAction(action, actorEmail, targetType) {
    const actor = actorEmail || 'System';
    switch (action) {
        case 'ADMIN_LOGIN_SUCCESS':
            return `${actor} signed in to the Admin console`;
        case 'ADMIN_LOGIN_FAILED':
            return `Failed login attempt for ${actor}`;
        case 'ADMIN_INVITED':
            return `${actor} sent a new admin invitation`;
        case 'ADMIN_INVITE_ACCEPTED':
            return `${actor} accepted their admin invitation`;
        case 'ADMIN_PROFILE_UPDATED':
            return `${actor} updated their profile details`;
        case 'ADMIN_PASSWORD_CHANGED':
            return `${actor} rotated their password and revoked prior sessions`;
        case 'ADMIN_MFA_ENABLED':
            return `${actor} enabled Two-Factor Authentication`;
        case 'ADMIN_MFA_DISABLED':
            return `${actor} disabled Two-Factor Authentication`;
        case 'ADMIN_MFA_RECOVERY_REGENERATED':
            return `${actor} regenerated MFA recovery codes`;
        case 'ADMIN_SESSION_REVOKED':
        case 'ADMIN_OTHER_SESSIONS_REVOKED':
            return `${actor} revoked active admin session(s)`;
        case 'ADMIN_SUSPENDED':
            return `${actor} suspended an admin account`;
        case 'ADMIN_REACTIVATED':
            return `${actor} reactivated an admin account`;
        case 'ADMIN_ROLE_UPDATED':
            return `${actor} updated an admin role`;
        case 'ROLE_PERMISSIONS_UPDATED':
            return `${actor} updated role permissions`;
        default:
            return `${actor} performed ${action.toLowerCase().replace(/_/g, ' ')} on ${targetType || 'platform'}`;
    }
}
let AdminDashboardService = class AdminDashboardService {
    constructor(prisma, adminService) {
        this.prisma = prisma;
        this.adminService = adminService;
    }
    resolveDateRange(query) {
        const now = new Date();
        const { year, month, day } = toIstParts(now);
        const preset = query.preset || 'last_30_days';
        let start;
        let end;
        if (preset === 'custom' && query.startDate && query.endDate) {
            const [sy, sm, sd] = query.startDate.split('-').map(Number);
            const [ey, em, ed] = query.endDate.split('-').map(Number);
            if (sy && sm && sd && ey && em && ed) {
                start = istMidnightToUtc(sy, sm - 1, sd);
                end = istEndOfDayToUtc(ey, em - 1, ed);
            }
            else {
                start = istMidnightToUtc(year, month, day - 29);
                end = istEndOfDayToUtc(year, month, day);
            }
        }
        else {
            switch (preset) {
                case 'today':
                    start = istMidnightToUtc(year, month, day);
                    end = istEndOfDayToUtc(year, month, day);
                    break;
                case 'yesterday':
                    start = istMidnightToUtc(year, month, day - 1);
                    end = istEndOfDayToUtc(year, month, day - 1);
                    break;
                case 'last_7_days':
                    start = istMidnightToUtc(year, month, day - 6);
                    end = istEndOfDayToUtc(year, month, day);
                    break;
                case 'this_month':
                    start = istMidnightToUtc(year, month, 1);
                    end = istEndOfDayToUtc(year, month, day);
                    break;
                case 'last_month':
                    start = istMidnightToUtc(year, month - 1, 1);
                    end = istEndOfDayToUtc(year, month, 0);
                    break;
                case 'this_year':
                    start = istMidnightToUtc(year, 0, 1);
                    end = istEndOfDayToUtc(year, month, day);
                    break;
                case 'last_30_days':
                default:
                    start = istMidnightToUtc(year, month, day - 29);
                    end = istEndOfDayToUtc(year, month, day);
                    break;
            }
        }
        const durationMs = Math.max(86_400_000, end.getTime() - start.getTime() + 1);
        const prevEnd = new Date(start.getTime() - 1);
        const prevStart = new Date(start.getTime() - durationMs);
        return { start, end, prevStart, prevEnd, preset };
    }
    buildBookingWhere(query, start, end) {
        const where = {
            deletedAt: null,
            createdAt: { gte: start, lte: end },
        };
        if (query.city) {
            where.merchant = { city: { equals: query.city.trim(), mode: 'insensitive' } };
        }
        if (query.category) {
            where.service = { category: { slug: query.category.trim().toLowerCase() } };
        }
        return where;
    }
    async getFilterOptions() {
        const [merchantCities, categories] = await Promise.all([
            this.prisma.merchant.findMany({
                where: { deletedAt: null, isActive: true },
                select: { city: true },
                distinct: ['city'],
                orderBy: { city: 'asc' },
            }),
            this.prisma.serviceCategory.findMany({
                where: { isActive: true, parentId: null },
                select: { id: true, name: true, slug: true },
                orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            }),
        ]);
        return {
            cities: merchantCities.map((m) => m.city).filter(Boolean),
            categories,
        };
    }
    async getOverview(query) {
        const { start, end, prevStart, prevEnd, preset } = this.resolveDateRange(query);
        const curBookingWhere = this.buildBookingWhere(query, start, end);
        const prevBookingWhere = this.buildBookingWhere(query, prevStart, prevEnd);
        const merchantWhere = { deletedAt: null, isActive: true };
        if (query.city)
            merchantWhere.city = { equals: query.city.trim(), mode: 'insensitive' };
        const ticketWhere = { status: { in: ['OPEN', 'PENDING'] } };
        if (query.city)
            ticketWhere.city = { equals: query.city.trim(), mode: 'insensitive' };
        if (query.category)
            ticketWhere.categorySlug = query.category.trim().toLowerCase();
        const [totalCustomers, newCustomersCur, newCustomersPrev, totalBusinesses, newBusinessesCur, newBusinessesPrev, totalBookingsCur, totalBookingsPrev, gmvCurAgg, gmvPrevAgg, openTickets, openTicketsCur, openTicketsPrev,] = await Promise.all([
            this.prisma.user.count({ where: { deletedAt: null, isActive: true } }),
            this.prisma.user.count({
                where: { deletedAt: null, isActive: true, createdAt: { gte: start, lte: end } },
            }),
            this.prisma.user.count({
                where: { deletedAt: null, isActive: true, createdAt: { gte: prevStart, lte: prevEnd } },
            }),
            this.prisma.merchant.count({ where: merchantWhere }),
            this.prisma.merchant.count({
                where: { ...merchantWhere, createdAt: { gte: start, lte: end } },
            }),
            this.prisma.merchant.count({
                where: { ...merchantWhere, createdAt: { gte: prevStart, lte: prevEnd } },
            }),
            this.prisma.booking.count({ where: curBookingWhere }),
            this.prisma.booking.count({ where: prevBookingWhere }),
            this.prisma.booking.aggregate({
                _sum: { totalAmount: true },
                where: { ...curBookingWhere, status: { in: [...ELIGIBLE_GMV_STATUSES] } },
            }),
            this.prisma.booking.aggregate({
                _sum: { totalAmount: true },
                where: { ...prevBookingWhere, status: { in: [...ELIGIBLE_GMV_STATUSES] } },
            }),
            this.prisma.supportTicket.count({ where: ticketWhere }),
            this.prisma.supportTicket.count({
                where: { ...ticketWhere, createdAt: { gte: start, lte: end } },
            }),
            this.prisma.supportTicket.count({
                where: { ...ticketWhere, createdAt: { gte: prevStart, lte: prevEnd } },
            }),
        ]);
        const gmvCurrent = Number(gmvCurAgg._sum.totalAmount || 0);
        const gmvPrevious = Number(gmvPrevAgg._sum.totalAmount || 0);
        return {
            range: { start: start.toISOString(), end: end.toISOString(), preset, timezone: 'Asia/Kolkata' },
            kpis: {
                totalCustomers: {
                    value: totalCustomers,
                    periodCount: newCustomersCur,
                    previousPeriodCount: newCustomersPrev,
                    growthPct: calcGrowthPct(newCustomersCur, newCustomersPrev),
                },
                totalBusinesses: {
                    value: totalBusinesses,
                    periodCount: newBusinessesCur,
                    previousPeriodCount: newBusinessesPrev,
                    growthPct: calcGrowthPct(newBusinessesCur, newBusinessesPrev),
                },
                totalBookings: {
                    value: totalBookingsCur,
                    previousValue: totalBookingsPrev,
                    growthPct: calcGrowthPct(totalBookingsCur, totalBookingsPrev),
                },
                gmv: {
                    value: gmvCurrent,
                    previousValue: gmvPrevious,
                    growthPct: calcGrowthPct(gmvCurrent, gmvPrevious),
                    currency: 'INR',
                },
                platformEarnings: {
                    value: 0,
                    previousValue: 0,
                    growthPct: null,
                    currency: 'INR',
                    integrated: false,
                    note: 'Commission/platform fee ledger is not yet recorded in Booking/Payment schema.',
                },
                openTickets: {
                    value: openTickets,
                    periodCount: openTicketsCur,
                    previousPeriodCount: openTicketsPrev,
                    growthPct: calcGrowthPct(openTicketsCur, openTicketsPrev),
                },
            },
        };
    }
    async getBookingTrends(query) {
        const { start, end, prevStart, prevEnd } = this.resolveDateRange(query);
        const metric = query.metric || 'gmv';
        // Build day buckets in Asia/Kolkata
        const bucketKeys = [];
        const curMap = new Map();
        const prevMap = new Map();
        const dayMs = 86_400_000;
        const totalDays = Math.min(366, Math.max(1, Math.ceil((end.getTime() - start.getTime()) / dayMs)));
        for (let i = 0; i < totalDays; i++) {
            const d = new Date(start.getTime() + i * dayMs + IST_OFFSET_MS);
            const key = d.toISOString().slice(0, 10);
            bucketKeys.push(key);
            curMap.set(key, 0);
        }
        if (metric === 'earnings') {
            return {
                metric,
                integrated: false,
                note: 'Platform commission ledger is not yet available in PostgreSQL.',
                points: bucketKeys.map((date) => ({ date, current: 0, previous: 0 })),
            };
        }
        if (metric === 'refunds') {
            const paymentWhereBase = {
                status: { in: ['REFUNDED', 'PARTIALLY_REFUNDED'] },
            };
            if (query.city || query.category) {
                paymentWhereBase.booking = {
                    deletedAt: null,
                    ...(query.city ? { merchant: { city: { equals: query.city.trim(), mode: 'insensitive' } } } : {}),
                    ...(query.category ? { service: { category: { slug: query.category.trim().toLowerCase() } } } : {}),
                };
            }
            const [curRefunds, prevRefunds] = await Promise.all([
                this.prisma.payment.findMany({
                    where: { ...paymentWhereBase, refundedAt: { gte: start, lte: end } },
                    select: { refundAmount: true, refundedAt: true },
                }),
                this.prisma.payment.findMany({
                    where: { ...paymentWhereBase, refundedAt: { gte: prevStart, lte: prevEnd } },
                    select: { refundAmount: true, refundedAt: true },
                }),
            ]);
            for (const r of curRefunds) {
                if (!r.refundedAt)
                    continue;
                const key = new Date(r.refundedAt.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
                curMap.set(key, (curMap.get(key) || 0) + Number(r.refundAmount || 0));
            }
            for (const r of prevRefunds) {
                if (!r.refundedAt)
                    continue;
                const offsetIdx = Math.floor((r.refundedAt.getTime() - prevStart.getTime()) / dayMs);
                const mappedKey = bucketKeys[offsetIdx];
                if (mappedKey) {
                    prevMap.set(mappedKey, (prevMap.get(mappedKey) || 0) + Number(r.refundAmount || 0));
                }
            }
            return {
                metric,
                integrated: true,
                points: bucketKeys.map((date) => ({
                    date,
                    current: curMap.get(date) || 0,
                    previous: prevMap.get(date) || 0,
                })),
            };
        }
        // Default: Gross Booking Value (GMV)
        const curWhere = {
            ...this.buildBookingWhere(query, start, end),
            status: { in: [...ELIGIBLE_GMV_STATUSES] },
        };
        const prevWhere = {
            ...this.buildBookingWhere(query, prevStart, prevEnd),
            status: { in: [...ELIGIBLE_GMV_STATUSES] },
        };
        const [curBookings, prevBookings] = await Promise.all([
            this.prisma.booking.findMany({
                where: curWhere,
                select: { totalAmount: true, createdAt: true },
            }),
            this.prisma.booking.findMany({
                where: prevWhere,
                select: { totalAmount: true, createdAt: true },
            }),
        ]);
        for (const b of curBookings) {
            const key = new Date(b.createdAt.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
            curMap.set(key, (curMap.get(key) || 0) + Number(b.totalAmount || 0));
        }
        for (const b of prevBookings) {
            const offsetIdx = Math.floor((b.createdAt.getTime() - prevStart.getTime()) / dayMs);
            const mappedKey = bucketKeys[offsetIdx];
            if (mappedKey) {
                prevMap.set(mappedKey, (prevMap.get(mappedKey) || 0) + Number(b.totalAmount || 0));
            }
        }
        return {
            metric,
            integrated: true,
            points: bucketKeys.map((date) => ({
                date,
                current: curMap.get(date) || 0,
                previous: prevMap.get(date) || 0,
            })),
        };
    }
    async getBookingStatus(query) {
        const { start, end } = this.resolveDateRange(query);
        const where = this.buildBookingWhere(query, start, end);
        const grouped = await this.prisma.booking.groupBy({
            by: ['status'],
            where,
            _count: { _all: true },
        });
        const total = grouped.reduce((acc, g) => acc + g._count._all, 0);
        const statusMap = new Map(grouped.map((g) => [g.status, g._count._all]));
        const coreStatuses = ['COMPLETED', 'CONFIRMED', 'PENDING', 'CANCELLED'];
        const otherStatuses = grouped
            .filter((g) => !coreStatuses.includes(g.status))
            .map((g) => ({
            status: g.status,
            count: g._count._all,
            percentage: total > 0 ? Math.round((g._count._all / total) * 1000) / 10 : 0,
        }));
        return {
            total,
            breakdown: [
                ...coreStatuses.map((status) => {
                    const count = statusMap.get(status) || 0;
                    return {
                        status,
                        count,
                        percentage: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
                    };
                }),
                ...otherStatuses,
            ],
        };
    }
    async getPendingActions(query) {
        const merchantWhere = { deletedAt: null, isActive: true, isVerified: false };
        if (query.city)
            merchantWhere.city = { equals: query.city.trim(), mode: 'insensitive' };
        const complaintWhere = {
            status: { in: ['OPEN', 'PENDING'] },
            targetType: 'ADMIN',
        };
        if (query.city)
            complaintWhere.city = { equals: query.city.trim(), mode: 'insensitive' };
        if (query.category)
            complaintWhere.categorySlug = query.category.trim().toLowerCase();
        const [unverifiedBusinesses, openComplaints] = await Promise.all([
            this.prisma.merchant.count({ where: merchantWhere }),
            this.prisma.supportTicket.count({ where: complaintWhere }),
        ]);
        return {
            items: [
                {
                    id: 'business-verification',
                    label: 'Business Verification',
                    count: unverifiedBusinesses,
                    available: true,
                    href: null,
                    note: 'Dedicated business verification queue page is planned for Phase 2B.',
                },
                {
                    id: 'listing-reviews',
                    label: 'Listing Reviews',
                    count: null,
                    available: false,
                    href: null,
                    note: 'Listing moderation workflow not yet implemented in schema.',
                },
                {
                    id: 'refund-requests',
                    label: 'Refund Requests',
                    count: null,
                    available: false,
                    href: null,
                    note: 'Refund request queue workflow not yet implemented.',
                },
                {
                    id: 'customer-complaints',
                    label: 'Customer Complaints',
                    count: openComplaints,
                    available: true,
                    href: '/superadmin/tickets',
                    note: null,
                },
                {
                    id: 'disputes',
                    label: 'Disputes',
                    count: null,
                    available: false,
                    href: null,
                    note: 'Dispute resolution model not yet implemented.',
                },
            ],
        };
    }
    async getRecentBookings(query, limit = 5) {
        const { start, end } = this.resolveDateRange(query);
        const where = this.buildBookingWhere(query, start, end);
        const rows = await this.prisma.booking.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: Math.min(20, Math.max(1, limit)),
            select: {
                id: true,
                bookingReference: true,
                status: true,
                totalAmount: true,
                currency: true,
                createdAt: true,
                scheduledStart: true,
                user: { select: { name: true, email: true } },
                merchant: { select: { name: true, city: true } },
                service: {
                    select: {
                        name: true,
                        category: { select: { name: true, slug: true } },
                    },
                },
            },
        });
        return {
            items: rows.map((r) => ({
                id: r.id,
                bookingReference: r.bookingReference,
                customerName: r.user?.name || 'Customer',
                businessName: r.merchant?.name || 'Business',
                city: r.merchant?.city || null,
                categoryName: r.service?.category?.name || r.service?.name || 'Service',
                bookingDate: r.createdAt.toISOString(),
                amount: Number(r.totalAmount || 0),
                currency: r.currency,
                status: r.status,
            })),
        };
    }
    async getTopCategories(query, limit = 5) {
        const { start, end } = this.resolveDateRange(query);
        const where = {
            ...this.buildBookingWhere(query, start, end),
            status: { notIn: ['CANCELLED', 'REFUNDED'] },
        };
        const grouped = await this.prisma.booking.groupBy({
            by: ['serviceId'],
            where,
            _count: { _all: true },
            _sum: { totalAmount: true },
        });
        if (grouped.length === 0) {
            return { totalBookings: 0, totalRevenue: 0, items: [] };
        }
        const services = await this.prisma.service.findMany({
            where: { id: { in: grouped.map((g) => g.serviceId) } },
            select: {
                id: true,
                category: { select: { id: true, name: true, slug: true } },
            },
        });
        const serviceCatMap = new Map(services.map((s) => [s.id, s.category]));
        const catAgg = new Map();
        let totalBookings = 0;
        let totalRevenue = 0;
        for (const row of grouped) {
            const cat = serviceCatMap.get(row.serviceId);
            if (!cat)
                continue;
            const count = row._count._all;
            const rev = Number(row._sum.totalAmount || 0);
            totalBookings += count;
            totalRevenue += rev;
            const existing = catAgg.get(cat.id);
            if (existing) {
                existing.bookings += count;
                existing.revenue += rev;
            }
            else {
                catAgg.set(cat.id, {
                    id: cat.id,
                    name: cat.name,
                    slug: cat.slug,
                    bookings: count,
                    revenue: rev,
                });
            }
        }
        const ranked = Array.from(catAgg.values())
            .sort((a, b) => b.bookings - a.bookings || b.revenue - a.revenue)
            .slice(0, limit)
            .map((item, idx) => ({
            rank: idx + 1,
            ...item,
            contributionPct: totalBookings > 0 ? Math.round((item.bookings / totalBookings) * 1000) / 10 : 0,
        }));
        return { totalBookings, totalRevenue, items: ranked };
    }
    async getTopBusinesses(query, limit = 5) {
        const { start, end } = this.resolveDateRange(query);
        const where = {
            ...this.buildBookingWhere(query, start, end),
            status: { notIn: ['CANCELLED', 'REFUNDED'] },
        };
        const grouped = await this.prisma.booking.groupBy({
            by: ['merchantId'],
            where,
            _count: { _all: true },
            _sum: { totalAmount: true },
            orderBy: { _sum: { totalAmount: 'desc' } },
            take: limit,
        });
        if (grouped.length === 0) {
            return { items: [] };
        }
        const merchantIds = grouped.map((g) => g.merchantId);
        const [merchants, ratings] = await Promise.all([
            this.prisma.merchant.findMany({
                where: { id: { in: merchantIds } },
                select: {
                    id: true,
                    name: true,
                    city: true,
                    isVerified: true,
                    services: {
                        take: 1,
                        select: { category: { select: { name: true } } },
                    },
                },
            }),
            this.prisma.review.groupBy({
                by: ['merchantId'],
                where: { merchantId: { in: merchantIds }, deletedAt: null },
                _avg: { rating: true },
                _count: { _all: true },
            }),
        ]);
        const merchantMap = new Map(merchants.map((m) => [m.id, m]));
        const ratingMap = new Map(ratings.map((r) => [
            r.merchantId,
            { avg: r._avg.rating ? Math.round(r._avg.rating * 10) / 10 : null, count: r._count._all },
        ]));
        return {
            items: grouped.map((g) => {
                const m = merchantMap.get(g.merchantId);
                const r = ratingMap.get(g.merchantId);
                return {
                    id: g.merchantId,
                    name: m?.name || 'Business',
                    city: m?.city || '—',
                    category: m?.services?.[0]?.category?.name || 'General',
                    isVerified: Boolean(m?.isVerified),
                    totalBookings: g._count._all,
                    gmv: Number(g._sum.totalAmount || 0),
                    rating: r?.avg ?? null,
                    reviewCount: r?.count ?? 0,
                };
            }),
        };
    }
    async getActivity(limit = 10) {
        const logs = await this.prisma.auditLog.findMany({
            orderBy: { createdAt: 'desc' },
            take: Math.min(30, Math.max(1, limit)),
            select: {
                id: true,
                actorEmail: true,
                actorRole: true,
                action: true,
                targetType: true,
                createdAt: true,
            },
        });
        return {
            items: logs.map((l) => ({
                id: l.id,
                action: l.action,
                description: humanizeAuditAction(l.action, l.actorEmail, l.targetType),
                actorRole: l.actorRole || null,
                createdAt: l.createdAt.toISOString(),
            })),
        };
    }
    async getAlerts() {
        const since24h = new Date(Date.now() - 86_400_000);
        const [health, failedPayments24h] = await Promise.all([
            this.adminService.getSystemHealth(),
            this.prisma.payment.count({
                where: { status: 'FAILED', createdAt: { gte: since24h } },
            }),
        ]);
        const alerts = [];
        if (health.database === 'down') {
            alerts.push({
                id: 'db-down',
                severity: 'critical',
                title: 'PostgreSQL Database Unavailable',
                message: 'Primary database health check failed.',
                source: 'Database',
            });
        }
        if (health.redis === 'down') {
            alerts.push({
                id: 'redis-down',
                severity: 'warning',
                title: 'Redis Cache & Queue Offline',
                message: 'Local Redis (127.0.0.1:6379) is not connected. Real-time slot locking and BullMQ workers are paused.',
                source: 'Redis',
            });
        }
        if (failedPayments24h > 0) {
            alerts.push({
                id: 'failed-payments',
                severity: 'warning',
                title: `${failedPayments24h} Failed Payment(s) in Last 24h`,
                message: 'Review failed payment transactions for customer follow-up.',
                source: 'Payments',
            });
        }
        return {
            health,
            failedPayments24h,
            alerts,
        };
    }
};
exports.AdminDashboardService = AdminDashboardService;
exports.AdminDashboardService = AdminDashboardService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        admin_service_1.AdminService])
], AdminDashboardService);
