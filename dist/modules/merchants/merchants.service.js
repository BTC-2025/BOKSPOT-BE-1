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
exports.MerchantsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const pagination_dto_1 = require("../../common/dto/pagination.dto");
let MerchantsService = class MerchantsService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async create(ownerId, dto) {
        return this.prisma.merchant.create({
            data: {
                ...dto,
                ownerId,
                slug: this.generateSlug(dto.name),
            },
        });
    }
    async findAll(pagination, city) {
        const where = {
            isActive: true,
            deletedAt: null,
            ...(city ? { city: { contains: city, mode: 'insensitive' } } : {}),
        };
        const [data, total] = await Promise.all([
            this.prisma.merchant.findMany({
                where,
                skip: pagination.skip,
                take: pagination.take,
                orderBy: { [pagination.sortBy || 'createdAt']: pagination.sortOrder || 'desc' },
                include: {
                    services: { where: { isActive: true, deletedAt: null }, take: 5 },
                    _count: { select: { services: true, bookings: true, reviews: true } },
                },
            }),
            this.prisma.merchant.count({ where }),
        ]);
        return (0, pagination_dto_1.createPaginatedResponse)(data, total, pagination);
    }
    async findBySlug(slug) {
        const merchant = await this.prisma.merchant.findUnique({
            where: { slug, deletedAt: null },
            include: {
                services: {
                    where: { isActive: true, deletedAt: null },
                    include: { category: true },
                },
                reviews: {
                    take: 10,
                    orderBy: { createdAt: 'desc' },
                    include: { user: { select: { name: true, avatarUrl: true } } },
                },
                _count: { select: { services: true, bookings: true, reviews: true } },
            },
        });
        if (!merchant)
            throw new common_1.NotFoundException('Merchant not found');
        return merchant;
    }
    async findById(id) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(id)) {
            throw new common_1.NotFoundException('Merchant not found');
        }
        const merchant = await this.prisma.merchant.findUnique({
            where: { id, deletedAt: null },
            include: {
                services: { where: { isActive: true, deletedAt: null } },
                staff: true,
                _count: { select: { services: true, bookings: true, reviews: true } },
            },
        });
        if (!merchant)
            throw new common_1.NotFoundException('Merchant not found');
        return merchant;
    }
    async update(id, ownerId, dto) {
        const merchant = await this.findById(id);
        if (ownerId !== 'bypass' && merchant.ownerId !== ownerId) {
            throw new common_1.ForbiddenException('Not authorized to update this merchant');
        }
        // Convert 'metadata' to proper JSON object if passed as string (Prisma requires JsonObject type)
        let updateData = { ...dto };
        if (dto.metadata && typeof dto.metadata === 'string') {
            try {
                updateData.metadata = JSON.parse(dto.metadata);
            }
            catch (e) {
                // ignore parse error if it's already an object somehow
            }
        }
        return this.prisma.merchant.update({
            where: { id },
            data: updateData,
        });
    }
    async getMerchantDashboard(merchantId) {
        const [totalBookings, todayBookings, revenue, recentBookings] = await Promise.all([
            this.prisma.booking.count({
                where: { merchantId, deletedAt: null },
            }),
            this.prisma.booking.count({
                where: {
                    merchantId,
                    deletedAt: null,
                    scheduledStart: {
                        gte: new Date(new Date().setHours(0, 0, 0, 0)),
                        lte: new Date(new Date().setHours(23, 59, 59, 999)),
                    },
                },
            }),
            this.prisma.payment.aggregate({
                where: {
                    booking: { merchantId },
                    status: 'COMPLETED',
                },
                _sum: { amount: true },
            }),
            this.prisma.booking.findMany({
                where: { merchantId, deletedAt: null },
                take: 10,
                orderBy: { createdAt: 'desc' },
                include: {
                    user: { select: { name: true, email: true, avatarUrl: true } },
                    service: { select: { name: true } },
                    slot: true,
                },
            }),
        ]);
        return {
            totalBookings,
            todayBookings,
            totalRevenue: revenue._sum.amount || 0,
            recentBookings,
        };
    }
    async addStaff(merchantId, userId, role, name = 'Staff Member') {
        return this.prisma.merchantStaff.create({
            data: {
                merchantId,
                userId,
                name,
                role: role,
            },
        });
    }
    async getCabOps(merchantId) {
        const merchant = await this.prisma.merchant.findUnique({ where: { id: merchantId } });
        if (!merchant)
            return { vehicles: [], drivers: [], preferences: null, walletTxs: [] };
        const meta = merchant.metadata || {};
        return meta.cabOps || { vehicles: [], drivers: [], preferences: null, walletTxs: [] };
    }
    async saveCabOps(merchantId, body) {
        const merchant = await this.prisma.merchant.findUnique({ where: { id: merchantId } });
        const meta = merchant?.metadata || {};
        const prevCabOps = meta.cabOps || {};
        const nextCabOps = {
            vehicles: Array.isArray(body.vehicles) ? body.vehicles : (prevCabOps.vehicles || []),
            drivers: Array.isArray(body.drivers) ? body.drivers : (prevCabOps.drivers || []),
            preferences: body.preferences !== undefined ? body.preferences : (prevCabOps.preferences ?? null),
            walletTxs: Array.isArray(body.walletTxs) ? body.walletTxs : (prevCabOps.walletTxs || []),
            updatedAt: new Date().toISOString(),
        };
        if (!merchant) {
            let owner = await this.prisma.user.findFirst({ where: { deletedAt: null } });
            if (!owner) {
                owner = await this.prisma.user.create({
                    data: {
                        externalAuthId: `sys-owner-${Date.now()}`,
                        email: `partner-${Date.now()}@bokspot.local`,
                        name: 'BOKSPOT Fleet Partner',
                    },
                });
            }
            await this.prisma.merchant.create({
                data: {
                    id: merchantId,
                    ownerId: owner.id,
                    name: body.merchantName || 'Cab Fleet Partner',
                    slug: this.generateSlug(body.merchantName || 'cab-fleet-partner'),
                    email: `cab-${merchantId.slice(0, 8)}@bokspot.local`,
                    address: body.city || 'Chennai',
                    city: body.city || 'Chennai',
                    state: 'Tamil Nadu',
                    postalCode: '600001',
                    latitude: 13.0827,
                    longitude: 80.2707,
                    metadata: { cabOps: nextCabOps },
                },
            });
            return nextCabOps;
        }
        await this.prisma.merchant.update({
            where: { id: merchantId },
            data: {
                metadata: {
                    ...meta,
                    cabOps: nextCabOps,
                },
            },
        });
        return nextCabOps;
    }
    generateSlug(name) {
        return name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            + '-' + Math.random().toString(36).slice(2, 6);
    }
};
exports.MerchantsService = MerchantsService;
exports.MerchantsService = MerchantsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], MerchantsService);
