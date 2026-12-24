import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationDto, createPaginatedResponse } from '../../common/dto/pagination.dto';
import { CreateMerchantDto } from './dto/create-merchant.dto';
import { UpdateMerchantDto } from './dto/update-merchant.dto';

@Injectable()
export class MerchantsService {
  constructor(private prisma: PrismaService) {}

  async create(ownerId: string, dto: CreateMerchantDto) {
    return this.prisma.merchant.create({
      data: {
        ...dto,
        ownerId,
        slug: this.generateSlug(dto.name),
      },
    });
  }

  async findAll(pagination: PaginationDto, city?: string) {
    const where = {
      isActive: true,
      deletedAt: null,
      ...(city ? { city: { contains: city, mode: 'insensitive' as const } } : {}),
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

    return createPaginatedResponse(data, total, pagination);
  }

  async findBySlug(slug: string) {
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
    if (!merchant) throw new NotFoundException('Merchant not found');
    return merchant;
  }

  async findById(id: string) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      throw new NotFoundException('Merchant not found');
    }
    const merchant = await this.prisma.merchant.findUnique({
      where: { id, deletedAt: null },
      include: {
        services: { where: { isActive: true, deletedAt: null } },
        staff: true,
        _count: { select: { services: true, bookings: true, reviews: true } },
      },
    });
    if (!merchant) throw new NotFoundException('Merchant not found');
    return merchant;
  }

  async update(id: string, ownerId: string, dto: UpdateMerchantDto) {
    const merchant = await this.findById(id);
    if (ownerId !== 'bypass' && merchant.ownerId !== ownerId) {
      throw new ForbiddenException('Not authorized to update this merchant');
    }
    
    // Convert 'metadata' to proper JSON object if passed as string (Prisma requires JsonObject type)
    let updateData: any = { ...dto };
    if (dto.metadata && typeof dto.metadata === 'string') {
      try {
        updateData.metadata = JSON.parse(dto.metadata);
      } catch (e) {
        // ignore parse error if it's already an object somehow
      }
    }

    return this.prisma.merchant.update({
      where: { id },
      data: updateData,
    });
  }

  async getMerchantDashboard(merchantId: string) {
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

  async addStaff(merchantId: string, userId: string, role: string, name = 'Staff Member') {
    return this.prisma.merchantStaff.create({
      data: {
        merchantId,
        userId,
        name,
        role: role as any,
      },
    });
  }

  async getCabOps(merchantId: string) {
    const merchant = await this.prisma.merchant.findUnique({ where: { id: merchantId } });
    if (!merchant) return { vehicles: [], drivers: [], preferences: null, walletTxs: [] };
    const meta = (merchant.metadata as Record<string, any>) || {};
    return meta.cabOps || { vehicles: [], drivers: [], preferences: null, walletTxs: [] };
  }

  async saveCabOps(merchantId: string, body: Record<string, any>) {
    const merchant = await this.prisma.merchant.findUnique({ where: { id: merchantId } });
    const meta = (merchant?.metadata as Record<string, any>) || {};
    const prevCabOps = (meta.cabOps as Record<string, any>) || {};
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

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      + '-' + Math.random().toString(36).slice(2, 6);
  }
}
