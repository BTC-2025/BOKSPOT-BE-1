import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import {
  ADMIN_PERMISSIONS,
  AdminPrincipal,
  INITIAL_ADMIN_ROLES,
} from './admin.constants';
import { buildTicketScopeWhere } from './admin-access.evaluator';
import { AdminAuditService } from './admin-audit.service';
import {
  AssignRolePermissionsDto,
  CreateAdminRoleDto,
  InviteAdminDto,
  UpdateAdminRoleDto,
  UpdateAdminScopesDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  async seedDefaultRolesAndPermissions() {
    for (const perm of ADMIN_PERMISSIONS) {
      await this.prisma.permission.upsert({
        where: { key: perm.key },
        update: { module: perm.module, description: perm.description },
        create: { key: perm.key, module: perm.module, description: perm.description },
      });
    }

    const allPerms = await this.prisma.permission.findMany();
    const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));

    for (const roleDef of INITIAL_ADMIN_ROLES) {
      const role = await this.prisma.adminRole.upsert({
        where: { code: roleDef.code },
        update: {
          name: roleDef.name,
          description: roleDef.description,
          isSystem: roleDef.isSystem,
        },
        create: {
          code: roleDef.code,
          name: roleDef.name,
          description: roleDef.description,
          isSystem: roleDef.isSystem,
        },
      });

      for (const permKey of roleDef.permissions) {
        const permissionId = permByKey.get(permKey);
        if (!permissionId) continue;
        await this.prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: {},
          create: { roleId: role.id, permissionId },
        });
      }
    }
  }

  private async ensureNotLastActiveSuperAdmin(targetAdminId: string) {
    const target = await this.prisma.adminAccount.findUnique({
      where: { id: targetAdminId },
      include: { role: true },
    });
    if (!target) throw new NotFoundException('Admin account not found');

    if (target.role.code === 'SUPER_ADMIN' && target.status === 'ACTIVE') {
      const activeSuperAdmins = await this.prisma.adminAccount.count({
        where: {
          status: 'ACTIVE',
          role: { code: 'SUPER_ADMIN' },
        },
      });
      if (activeSuperAdmins <= 1) {
        throw new BadRequestException(
          'Cannot suspend, revoke, or demote the last active SUPER_ADMIN account',
        );
      }
    }
    return target;
  }

  async listAdmins() {
    const admins = await this.prisma.adminAccount.findMany({
      include: {
        role: { select: { id: true, code: true, name: true } },
        scopes: true,
        departmentMemberships: {
          where: { isPrimary: true },
          include: { department: { select: { id: true, name: true, code: true, status: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return admins.map((a) => ({
      id: a.id,
      email: a.email,
      name: a.name,
      phone: a.phone ?? null,
      avatarUrl: a.avatarUrl ?? null,
      status: a.status,
      mfaEnabled: a.mfaEnabled,
      role: a.role,
      department: a.departmentMemberships[0]?.department ?? null,
      categoryScopes: a.scopes.filter((s) => s.scopeType === 'CATEGORY').map((s) => s.scopeValue),
      cityScopes: a.scopes.filter((s) => s.scopeType === 'CITY').map((s) => s.scopeValue),
      lastLoginAt: a.lastLoginAt,
      suspendedAt: a.suspendedAt,
      suspendReason: a.suspendReason,
      createdAt: a.createdAt,
    }));
  }

  async inviteAdmin(actor: AdminPrincipal, dto: InviteAdminDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.adminAccount.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An admin account with this email already exists');
    }

    if (dto.roleCode === 'SUPER_ADMIN') {
      throw new ForbiddenException('Cannot invite new accounts with the protected SUPER_ADMIN role');
    }

    const role = await this.prisma.adminRole.findUnique({ where: { code: dto.roleCode } });
    if (!role || !role.isActive || role.archivedAt) {
      throw new BadRequestException(`Invalid, inactive, or archived role: ${dto.roleCode}`);
    }

    if (dto.departmentId) {
      const dept = await this.prisma.adminDepartment.findUnique({ where: { id: dto.departmentId } });
      if (!dept || dept.status !== 'ACTIVE') {
        throw new BadRequestException('Selected department is invalid or not ACTIVE');
      }
      if (role.departmentId && role.departmentId !== dept.id) {
        throw new BadRequestException('Selected role is not compatible with the selected department');
      }
    } else if (role.departmentId) {
      throw new BadRequestException('Selected role requires its assigned department');
    }

    const rawInviteToken = crypto.randomBytes(32).toString('hex');
    const inviteTokenHash = crypto.createHash('sha256').update(rawInviteToken).digest('hex');
    const inviteExpiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    const created = await this.prisma.adminAccount.create({
      data: {
        email,
        name: dto.name.trim(),
        roleId: role.id,
        status: 'INVITED',
        invitedById: actor.id,
        inviteTokenHash,
        inviteExpiresAt,
        ...(dto.departmentId
          ? {
              departmentMemberships: {
                create: { departmentId: dto.departmentId, isPrimary: true },
              },
            }
          : {}),
        scopes: {
          create: [
            ...(dto.categoryScopes || []).map((val) => ({
              scopeType: 'CATEGORY' as const,
              scopeValue: val.trim().toLowerCase(),
            })),
            ...(dto.cityScopes || []).map((val) => ({
              scopeType: 'CITY' as const,
              scopeValue: val.trim().toLowerCase(),
            })),
          ],
        },
      },
      include: { role: true, scopes: true },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_INVITED',
      targetType: 'AdminAccount',
      targetId: created.id,
      changes: {
        email,
        roleCode: role.code,
        categoryScopes: dto.categoryScopes || [],
        cityScopes: dto.cityScopes || [],
      },
    });

    try {
      await this.prisma.adminNotification.create({
        data: {
          recipientAdminId: null,
          type: 'ADMIN_INVITED',
          title: 'New Admin Invitation Sent',
          message: `${actor.email} invited ${email} as ${role.code}.`,
          link: '/superadmin/admins?tab=invitations',
        },
      });
    } catch {
      // Non-blocking notification
    }

    return {
      id: created.id,
      email: created.email,
      name: created.name,
      roleCode: created.role.code,
      status: created.status,
      inviteExpiresAt: created.inviteExpiresAt,
      // Returned once at invite creation for secure out-of-band delivery
      inviteToken: rawInviteToken,
    };
  }

  async updateAdminRole(actor: AdminPrincipal, adminId: string, dto: UpdateAdminRoleDto) {
    if (actor.id === adminId) {
      throw new ForbiddenException('Self-demotion or modifying your own role is not permitted');
    }
    const target = await this.ensureNotLastActiveSuperAdmin(adminId);
    if (target.role.code === 'SUPER_ADMIN') {
      throw new ForbiddenException('Protected SUPER_ADMIN account cannot be reassigned');
    }
    if (dto.roleCode === 'SUPER_ADMIN') {
      throw new ForbiddenException('Cannot assign SUPER_ADMIN via ordinary role assignment');
    }

    const nextRole = await this.prisma.adminRole.findUnique({ where: { code: dto.roleCode } });
    if (!nextRole || !nextRole.isActive || nextRole.archivedAt) {
      throw new BadRequestException(`Invalid, inactive, or archived role: ${dto.roleCode}`);
    }

    const membership = await this.prisma.adminDepartmentMembership.findFirst({
      where: { adminId, isPrimary: true },
    });
    if (nextRole.departmentId && membership && nextRole.departmentId !== membership.departmentId) {
      throw new BadRequestException(
        'Target role belongs to a different department. Transfer the admin department first.',
      );
    }

    const updated = await this.prisma.adminAccount.update({
      where: { id: adminId },
      data: { roleId: nextRole.id, tokenVersion: { increment: 1 } },
      include: { role: true },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_ROLE_UPDATED',
      targetType: 'AdminAccount',
      targetId: adminId,
      reason: dto.reason,
      changes: { fromRole: target.role.code, toRole: nextRole.code },
    });

    return {
      id: updated.id,
      email: updated.email,
      roleCode: updated.role.code,
      status: updated.status,
    };
  }

  async updateAdminScopes(actor: AdminPrincipal, adminId: string, dto: UpdateAdminScopesDto) {
    const target = await this.prisma.adminAccount.findUnique({ where: { id: adminId } });
    if (!target) throw new NotFoundException('Admin account not found');

    const newScopes = [
      ...dto.categoryScopes.map((val) => ({
        adminId,
        scopeType: 'CATEGORY' as const,
        scopeValue: val.trim().toLowerCase(),
      })),
      ...dto.cityScopes.map((val) => ({
        adminId,
        scopeType: 'CITY' as const,
        scopeValue: val.trim().toLowerCase(),
      })),
    ];

    await this.prisma.$transaction([
      this.prisma.adminScope.deleteMany({ where: { adminId } }),
      ...(newScopes.length > 0 ? [this.prisma.adminScope.createMany({ data: newScopes })] : []),
    ]);

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_SCOPES_UPDATED',
      targetType: 'AdminAccount',
      targetId: adminId,
      reason: dto.reason,
      changes: {
        categoryScopes: dto.categoryScopes,
        cityScopes: dto.cityScopes,
      },
    });

    return {
      adminId,
      categoryScopes: dto.categoryScopes,
      cityScopes: dto.cityScopes,
    };
  }

  async suspendAdmin(actor: AdminPrincipal, adminId: string, reason: string) {
    if (actor.id === adminId) {
      throw new ForbiddenException('Cannot suspend your own active account');
    }
    const target = await this.ensureNotLastActiveSuperAdmin(adminId);
    if (target.role.code === 'SUPER_ADMIN') {
      throw new ForbiddenException('Protected SUPER_ADMIN account cannot be suspended');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.adminSession.updateMany({
        where: { adminId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return tx.adminAccount.update({
        where: { id: adminId },
        data: {
          status: 'SUSPENDED',
          suspendedAt: new Date(),
          suspendReason: reason,
          tokenVersion: { increment: 1 },
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_SUSPENDED',
      targetType: 'AdminAccount',
      targetId: adminId,
      reason,
      changes: { status: 'SUSPENDED' },
    });

    return { id: updated.id, status: updated.status, suspendedAt: updated.suspendedAt };
  }

  async reactivateAdmin(actor: AdminPrincipal, adminId: string, reason: string) {
    const target = await this.prisma.adminAccount.findUnique({
      where: { id: adminId },
      include: {
        role: true,
        departmentMemberships: {
          where: { isPrimary: true },
          include: { department: true },
        },
      },
    });
    if (!target) throw new NotFoundException('Admin account not found');
    if (!target.passwordHash) {
      throw new BadRequestException('Invited admin has not completed account activation');
    }
    if (!target.role.isActive || target.role.archivedAt) {
      throw new BadRequestException(
        'Cannot reactivate account because its assigned role is inactive or archived. Reassign a valid role first.',
      );
    }
    const dept = target.departmentMemberships[0]?.department;
    if (dept && dept.status !== 'ACTIVE') {
      throw new BadRequestException(
        `Cannot reactivate account because its assigned department "${dept.name}" is ${dept.status.toLowerCase()}.`,
      );
    }

    const updated = await this.prisma.adminAccount.update({
      where: { id: adminId },
      data: {
        status: 'ACTIVE',
        suspendedAt: null,
        suspendReason: null,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_REACTIVATED',
      targetType: 'AdminAccount',
      targetId: adminId,
      reason,
      changes: { status: 'ACTIVE' },
    });

    return { id: updated.id, status: updated.status };
  }

  async revokeSessions(actor: AdminPrincipal, adminId: string, reason: string) {
    const target = await this.prisma.adminAccount.findUnique({ where: { id: adminId } });
    if (!target) throw new NotFoundException('Admin account not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.adminSession.updateMany({
        where: { adminId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return tx.adminAccount.update({
        where: { id: adminId },
        data: { tokenVersion: { increment: 1 } },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_SESSIONS_REVOKED',
      targetType: 'AdminAccount',
      targetId: adminId,
      reason,
      changes: { tokenVersion: updated.tokenVersion },
    });

    return { id: updated.id, tokenVersion: updated.tokenVersion };
  }

  async listRoles() {
    return this.prisma.adminRole.findMany({
      include: {
        rolePermissions: {
          include: { permission: true },
        },
        _count: { select: { accounts: true } },
      },
      orderBy: { code: 'asc' },
    });
  }

  async listPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { key: 'asc' }],
    });
  }

  async createRole(actor: AdminPrincipal, dto: CreateAdminRoleDto) {
    const existing = await this.prisma.adminRole.findUnique({ where: { code: dto.code } });
    if (existing) throw new ConflictException(`Role ${dto.code} already exists`);

    const role = await this.prisma.adminRole.create({
      data: {
        code: dto.code,
        name: dto.name.trim(),
        description: dto.description?.trim(),
        isSystem: false,
      },
    });

    if (dto.permissionKeys && dto.permissionKeys.length > 0) {
      await this.assignPermissionsToRole(actor, role.id, {
        permissionKeys: dto.permissionKeys,
        reason: 'Initial role creation',
      });
    }

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_ROLE_CREATED',
      targetType: 'AdminRole',
      targetId: role.id,
      changes: { code: role.code, permissionKeys: dto.permissionKeys || [] },
    });

    return this.prisma.adminRole.findUnique({
      where: { id: role.id },
      include: { rolePermissions: { include: { permission: true } } },
    });
  }

  async assignPermissionsToRole(
    actor: AdminPrincipal,
    roleId: string,
    dto: AssignRolePermissionsDto,
  ) {
    const role = await this.prisma.adminRole.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException('Admin role not found');
    if (role.code === 'SUPER_ADMIN') {
      throw new BadRequestException('SUPER_ADMIN retains full permissions and cannot be restricted');
    }

    const perms = await this.prisma.permission.findMany({
      where: { key: { in: dto.permissionKeys } },
    });
    if (perms.length !== dto.permissionKeys.length) {
      const foundKeys = new Set(perms.map((p) => p.key));
      const missing = dto.permissionKeys.filter((k) => !foundKeys.has(k));
      throw new BadRequestException(`Unknown permission keys: ${missing.join(', ')}`);
    }

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      ...(perms.length > 0
        ? [
            this.prisma.rolePermission.createMany({
              data: perms.map((p) => ({ roleId, permissionId: p.id })),
            }),
          ]
        : []),
    ]);

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ROLE_PERMISSIONS_UPDATED',
      targetType: 'AdminRole',
      targetId: roleId,
      reason: dto.reason,
      changes: { roleCode: role.code, permissionKeys: dto.permissionKeys },
    });

    return this.prisma.adminRole.findUnique({
      where: { id: roleId },
      include: { rolePermissions: { include: { permission: true } } },
    });
  }

  async listAuditLogs(query: { action?: string; actorId?: string; limit?: number }) {
    const take = Math.min(200, Math.max(1, Number(query.limit || 50)));
    return this.prisma.auditLog.findMany({
      where: {
        ...(query.action ? { action: query.action } : {}),
        ...(query.actorId ? { actorId: query.actorId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  async listNotifications(admin: AdminPrincipal, limit = 25) {
    const where = {
      OR: [{ recipientAdminId: admin.id }, { recipientAdminId: null }],
    };
    const [items, unreadCount] = await Promise.all([
      this.prisma.adminNotification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: Math.min(50, Math.max(1, limit)),
      }),
      this.prisma.adminNotification.count({
        where: { ...where, isRead: false },
      }),
    ]);
    return { items, unreadCount };
  }

  async markNotificationRead(admin: AdminPrincipal, notificationId: string) {
    const existing = await this.prisma.adminNotification.findFirst({
      where: {
        id: notificationId,
        OR: [{ recipientAdminId: admin.id }, { recipientAdminId: null }],
      },
    });
    if (!existing) throw new NotFoundException('Notification not found');
    return this.prisma.adminNotification.update({
      where: { id: existing.id },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllNotificationsRead(admin: AdminPrincipal) {
    const res = await this.prisma.adminNotification.updateMany({
      where: {
        isRead: false,
        OR: [{ recipientAdminId: admin.id }, { recipientAdminId: null }],
      },
      data: { isRead: true, readAt: new Date() },
    });
    return { updatedCount: res.count };
  }

  async globalSearch(admin: AdminPrincipal, query: string) {
    const q = (query || '').trim();
    if (q.length < 2) {
      return {
        query: q,
        customers: [],
        businesses: [],
        bookings: [],
        tickets: [],
        admins: [],
        unavailable: [] as string[],
      };
    }

    const perms = new Set(admin.permissions);
    const unavailable: string[] = [];

    const customersPromise = perms.has('users.read')
      ? this.prisma.user.findMany({
          where: {
            deletedAt: null,
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q, mode: 'insensitive' } },
            ],
          },
          select: { id: true, name: true, email: true, phone: true, isActive: true },
          take: 5,
        })
      : (unavailable.push('Customers (missing users.read)'), Promise.resolve([]));

    const bizWhere: any = {
      deletedAt: null,
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
      ],
    };
    if (admin.roleCode !== 'SUPER_ADMIN') {
      if (admin.cityMode === 'NONE' || admin.businessMode === 'NONE') {
        bizWhere.id = '00000000-0000-0000-0000-000000000000';
      } else {
        if (admin.cityMode === 'SELECTED') {
          bizWhere.city = admin.cityScopes.length
            ? { in: admin.cityScopes, mode: 'insensitive' }
            : '___NONE___';
        }
        if (admin.businessMode === 'SELECTED') {
          bizWhere.id = admin.businessScopes?.length
            ? { in: admin.businessScopes }
            : '00000000-0000-0000-0000-000000000000';
        }
      }
    }

    const businessesPromise = perms.has('merchants.read')
      ? this.prisma.merchant.findMany({
          where: bizWhere,
          select: { id: true, name: true, city: true, isVerified: true, isActive: true },
          take: 5,
        })
      : (unavailable.push('Businesses (missing merchants.read)'), Promise.resolve([]));

    const bookingsPromise =
      perms.has('analytics.global.read') || perms.has('admin.accounts.read')
        ? this.prisma.booking.findMany({
            where: {
              deletedAt: null,
              OR: [
                { bookingReference: { contains: q, mode: 'insensitive' } },
                { notes: { contains: q, mode: 'insensitive' } },
              ],
            },
            select: {
              id: true,
              bookingReference: true,
              status: true,
              totalAmount: true,
              currency: true,
            },
            take: 5,
          })
        : (unavailable.push('Bookings (missing analytics.global.read)'), Promise.resolve([]));

    const ticketScope = buildTicketScopeWhere(admin);
    const ticketWhere: any = {
      AND: [
        ...(Object.keys(ticketScope).length > 0 ? [ticketScope] : []),
        {
          OR: [
            { ticketCode: { contains: q, mode: 'insensitive' } },
            { subject: { contains: q, mode: 'insensitive' } },
            { customerName: { contains: q, mode: 'insensitive' } },
            { merchantName: { contains: q, mode: 'insensitive' } },
          ],
        },
      ],
    };
    const ticketsPromise = perms.has('tickets.read')
      ? this.prisma.supportTicket.findMany({
          where: ticketWhere,
          select: { id: true, ticketCode: true, subject: true, status: true, priority: true },
          take: 5,
        })
      : (unavailable.push('Support Tickets (missing tickets.read)'), Promise.resolve([]));

    const adminsPromise = perms.has('admin.accounts.read')
      ? this.prisma.adminAccount.findMany({
          where: {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          },
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
            role: { select: { code: true } },
          },
          take: 5,
        })
      : (unavailable.push('Admin Accounts (missing admin.accounts.read)'), Promise.resolve([]));

    const [customers, businesses, bookings, tickets, admins] = await Promise.all([
      customersPromise,
      businessesPromise,
      bookingsPromise,
      ticketsPromise,
      adminsPromise,
    ]);

    return {
      query: q,
      customers,
      businesses,
      bookings,
      tickets,
      admins,
      unavailable,
    };
  }

  async getSystemHealth() {
    let database: 'up' | 'down' = 'down';
    let dbLatencyMs: number | null = null;
    try {
      const t0 = Date.now();
      await this.prisma.$queryRaw`SELECT 1`;
      dbLatencyMs = Date.now() - t0;
      database = 'up';
    } catch {
      database = 'down';
    }

    let redis: 'up' | 'down' = 'down';
    try {
      if (this.redis?.client?.status === 'ready') {
        const pong = await Promise.race([
          this.redis.client.ping(),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000)),
        ]);
        if (pong === 'PONG') redis = 'up';
      }
    } catch {
      redis = 'down';
    }

    const status: 'online' | 'degraded' | 'offline' =
      database === 'down' ? 'offline' : redis === 'up' ? 'online' : 'degraded';

    return {
      status,
      database,
      dbLatencyMs,
      redis,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}

