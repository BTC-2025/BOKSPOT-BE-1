import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { AdminPrincipal, PLATFORM_MODULE_REGISTRY } from './admin.constants';
import { UpdateAdminAccountDto } from './dto/admin-accounts.dto';

@Injectable()
export class AdminAccountsService {
  private readonly keyToModule = new Map<string, string>();
  private readonly keyToLabel = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
  ) {
    for (const mod of PLATFORM_MODULE_REGISTRY) {
      for (const act of mod.actions) {
        if (act.supported && act.key) {
          this.keyToModule.set(act.key, mod.key);
          this.keyToLabel.set(act.key, `${mod.label}: ${act.label}`);
        }
      }
    }
  }

  private computeEffectiveAccess(account: any) {
    const isSuper = account.role?.code === 'SUPER_ADMIN';
    const membership = account.departmentMemberships?.[0] ?? null;
    const dept = membership?.department ?? null;

    const accountActive = account.status === 'ACTIVE';
    const roleActive = Boolean(account.role?.isActive && !account.role?.archivedAt);
    const deptActive = !dept || dept.status === 'ACTIVE';

    const roleKeys: string[] = (account.role?.rolePermissions || []).map(
      (rp: any) => rp.permission.key,
    );

    if (isSuper) {
      return {
        isProtectedSuperAdmin: true,
        accountActive,
        roleActive,
        departmentActive: true,
        departmentAllowedModules: PLATFORM_MODULE_REGISTRY.filter((m) => m.supported).map(
          (m) => m.key,
        ),
        restrictedModules: [] as string[],
        effectivePermissionKeys: accountActive ? roleKeys : [],
        effectivePermissions: accountActive
          ? roleKeys.map((k) => ({ key: k, label: this.keyToLabel.get(k) || k }))
          : [],
      };
    }

    const deptAllowed = dept ? new Set<string>(dept.allowedModules || []) : null;
    const restrictedModules = dept
      ? PLATFORM_MODULE_REGISTRY.filter((m) => m.supported && !deptAllowed!.has(m.key)).map(
          (m) => m.label,
        )
      : [];

    const effectiveKeys =
      accountActive && roleActive && deptActive
        ? roleKeys.filter((k) => {
            if (!deptAllowed) return true;
            const mod = this.keyToModule.get(k);
            return Boolean(mod && deptAllowed.has(mod));
          })
        : [];

    return {
      isProtectedSuperAdmin: false,
      accountActive,
      roleActive,
      departmentActive: deptActive,
      departmentAllowedModules: dept ? dept.allowedModules || [] : [],
      restrictedModules,
      effectivePermissionKeys: effectiveKeys,
      effectivePermissions: effectiveKeys.map((k) => ({
        key: k,
        label: this.keyToLabel.get(k) || k,
      })),
    };
  }

  private mapDirectoryItem(a: any) {
    const dept = a.departmentMemberships?.[0]?.department ?? null;
    return {
      id: a.id,
      email: a.email,
      name: a.name,
      phone: a.phone ?? null,
      avatarUrl: a.avatarUrl ?? null,
      status: a.status,
      mfaEnabled: Boolean(a.mfaEnabled),
      role: a.role,
      department: dept
        ? { id: dept.id, name: dept.name, code: dept.code, status: dept.status }
        : null,
      categoryScopes: (a.scopes || [])
        .filter((s: any) => s.scopeType === 'CATEGORY')
        .map((s: any) => s.scopeValue),
      cityScopes: (a.scopes || [])
        .filter((s: any) => s.scopeType === 'CITY')
        .map((s: any) => s.scopeValue),
      lastLoginAt: a.lastLoginAt ?? null,
      suspendedAt: a.suspendedAt ?? null,
      suspendReason: a.suspendReason ?? null,
      createdAt: a.createdAt,
    };
  }

  async getStats() {
    const [totalAdmins, activeAdmins, invitedAdmins, suspendedAdmins] = await Promise.all([
      this.prisma.adminAccount.count({ where: { status: { not: 'REVOKED' } } }),
      this.prisma.adminAccount.count({ where: { status: 'ACTIVE' } }),
      this.prisma.adminAccount.count({ where: { status: 'INVITED' } }),
      this.prisma.adminAccount.count({ where: { status: 'SUSPENDED' } }),
    ]);
    return { totalAdmins, activeAdmins, invitedAdmins, suspendedAdmins };
  }

  async listDirectory(query: {
    search?: string;
    departmentId?: string;
    roleCode?: string;
    status?: string;
    mfa?: string;
    lastLogin?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page || 1));
    const allowedLimits = [10, 25, 50, 100];
    const reqLimit = Number(query.limit || 10);
    const limit = allowedLimits.includes(reqLimit) ? reqLimit : 10;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (query.status && query.status !== 'ALL') {
      where.status = query.status;
    } else {
      where.status = { not: 'REVOKED' };
    }

    if (query.roleCode && query.roleCode !== 'ALL') {
      where.role = { code: query.roleCode };
    }

    if (query.departmentId === 'GLOBAL') {
      where.departmentMemberships = { none: { isPrimary: true } };
    } else if (query.departmentId && query.departmentId !== 'ALL') {
      where.departmentMemberships = {
        some: { isPrimary: true, departmentId: query.departmentId },
      };
    }

    if (query.mfa === 'ENABLED') where.mfaEnabled = true;
    if (query.mfa === 'DISABLED') where.mfaEnabled = false;

    if (query.lastLogin === 'NEVER') {
      where.lastLoginAt = null;
    } else if (query.lastLogin === '7D') {
      where.lastLoginAt = { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
    } else if (query.lastLogin === '30D') {
      where.lastLoginAt = { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) };
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
      ];
    }

    const orderDir = query.sortOrder === 'asc' ? 'asc' : 'desc';
    let orderBy: any = { createdAt: orderDir };
    if (query.sortBy === 'name') orderBy = { name: orderDir };
    if (query.sortBy === 'status') orderBy = { status: orderDir };
    if (query.sortBy === 'lastLoginAt') orderBy = { lastLoginAt: orderDir };

    const [items, total] = await Promise.all([
      this.prisma.adminAccount.findMany({
        where,
        include: {
          role: { select: { id: true, code: true, name: true, isSystem: true, isActive: true } },
          scopes: true,
          departmentMemberships: {
            where: { isPrimary: true },
            include: {
              department: { select: { id: true, name: true, code: true, status: true } },
            },
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.adminAccount.count({ where }),
    ]);

    return {
      items: items.map((a) => this.mapDirectoryItem(a)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getAccountDetails(id: string) {
    const account = await this.prisma.adminAccount.findUnique({
      where: { id },
      include: {
        role: {
          include: {
            rolePermissions: { include: { permission: true } },
          },
        },
        scopes: true,
        departmentMemberships: {
          where: { isPrimary: true },
          include: {
            department: {
              include: {
                manager: { select: { id: true, name: true, email: true } },
              },
            },
          },
        },
      },
    });
    if (!account) throw new NotFoundException('Admin account not found');

    const [activeSessionCount, createdBy] = await Promise.all([
      this.prisma.adminSession.count({
        where: { adminId: id, revokedAt: null },
      }),
      account.invitedById
        ? this.prisma.adminAccount.findUnique({
            where: { id: account.invitedById },
            select: { id: true, name: true, email: true },
          })
        : Promise.resolve(null),
    ]);

    const membership = account.departmentMemberships[0] ?? null;
    const dept = membership?.department ?? null;
    const effectiveAccess = this.computeEffectiveAccess(account);

    return {
      id: account.id,
      email: account.email,
      name: account.name,
      phone: account.phone ?? null,
      avatarUrl: account.avatarUrl ?? null,
      status: account.status,
      mfaEnabled: Boolean(account.mfaEnabled),
      lastLoginAt: account.lastLoginAt ?? null,
      suspendedAt: account.suspendedAt ?? null,
      suspendReason: account.suspendReason ?? null,
      createdAt: account.createdAt,
      createdBy,
      department: dept
        ? {
            id: dept.id,
            name: dept.name,
            code: dept.code,
            status: dept.status,
            allowedModules: dept.allowedModules || [],
            manager: dept.manager,
          }
        : null,
      role: {
        id: account.role.id,
        code: account.role.code,
        name: account.role.name,
        isSystem: account.role.isSystem,
        isActive: account.role.isActive,
      },
      categoryScopes: account.scopes
        .filter((s) => s.scopeType === 'CATEGORY')
        .map((s) => s.scopeValue),
      cityScopes: account.scopes
        .filter((s) => s.scopeType === 'CITY')
        .map((s) => s.scopeValue),
      activeSessionCount,
      effectiveAccess,
    };
  }

  async updateAccount(actor: AdminPrincipal, id: string, dto: UpdateAdminAccountDto) {
    const existing = await this.prisma.adminAccount.findUnique({
      where: { id },
      include: {
        role: true,
        departmentMemberships: { where: { isPrimary: true } },
      },
    });
    if (!existing) throw new NotFoundException('Admin account not found');
    if (existing.status === 'REVOKED') {
      throw new BadRequestException('Revoked admin accounts cannot be edited');
    }

    const isTargetSuper = existing.role.code === 'SUPER_ADMIN';
    const currentDeptId = existing.departmentMemberships[0]?.departmentId ?? null;

    if (isTargetSuper) {
      if (dto.departmentId !== undefined && dto.departmentId !== null) {
        throw new ForbiddenException('Protected SUPER_ADMIN account cannot be restricted to a department');
      }
      if (dto.roleId && dto.roleId !== existing.roleId) {
        throw new ForbiddenException('Protected SUPER_ADMIN account role cannot be downgraded');
      }
    }

    let nextRole = existing.role;
    if (dto.roleId && dto.roleId !== existing.roleId) {
      if (actor.id === id) {
        throw new ForbiddenException('Self-demotion or self role change is not permitted');
      }
      const candidate = await this.prisma.adminRole.findUnique({ where: { id: dto.roleId } });
      if (!candidate || !candidate.isActive || candidate.archivedAt) {
        throw new BadRequestException('Selected role is invalid, inactive, or archived');
      }
      if (candidate.code === 'SUPER_ADMIN') {
        throw new ForbiddenException('Cannot assign SUPER_ADMIN via ordinary account update');
      }
      nextRole = candidate;
    }

    let nextDeptId = currentDeptId;
    if (dto.departmentId !== undefined && dto.departmentId !== currentDeptId) {
      if (dto.departmentId === null) {
        nextDeptId = null;
      } else {
        const dept = await this.prisma.adminDepartment.findUnique({
          where: { id: dto.departmentId },
        });
        if (!dept || dept.status !== 'ACTIVE') {
          throw new BadRequestException('Target department must exist and be ACTIVE');
        }
        nextDeptId = dept.id;
      }
    }

    // Check role <-> department compatibility
    if (nextRole.departmentId && nextDeptId !== nextRole.departmentId) {
      throw new BadRequestException(
        'Selected role is scoped to a different department. Select a compatible role for the chosen department.',
      );
    }

    const accessChanged = nextRole.id !== existing.roleId || nextDeptId !== currentDeptId;

    await this.prisma.$transaction(async (tx) => {
      await tx.adminAccount.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {}),
          ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl?.trim() || null } : {}),
          roleId: nextRole.id,
          ...(accessChanged ? { tokenVersion: { increment: 1 } } : {}),
        },
      });

      if (dto.departmentId !== undefined && nextDeptId !== currentDeptId) {
        await tx.adminDepartmentMembership.deleteMany({ where: { adminId: id, isPrimary: true } });
        if (nextDeptId) {
          await tx.adminDepartmentMembership.upsert({
            where: { departmentId_adminId: { departmentId: nextDeptId, adminId: id } },
            update: { isPrimary: true },
            create: { departmentId: nextDeptId, adminId: id, isPrimary: true },
          });
        }
      }
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_ACCOUNT_UPDATED',
      targetType: 'AdminAccount',
      targetId: id,
      reason: dto.reason,
      changes: {
        roleChanged: nextRole.id !== existing.roleId ? { from: existing.role.code, to: nextRole.code } : undefined,
        departmentChanged: nextDeptId !== currentDeptId ? { from: currentDeptId, to: nextDeptId } : undefined,
      },
    });

    return this.getAccountDetails(id);
  }

  async listAccountSessions(id: string) {
    const account = await this.prisma.adminAccount.findUnique({ where: { id } });
    if (!account) throw new NotFoundException('Admin account not found');

    const sessions = await this.prisma.adminSession.findMany({
      where: { adminId: id },
      orderBy: { lastActiveAt: 'desc' },
      take: 30,
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        lastActiveAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    return sessions;
  }

  async revokeAccountSession(actor: AdminPrincipal, adminId: string, sessionId: string) {
    const session = await this.prisma.adminSession.findFirst({
      where: { id: sessionId, adminId },
    });
    if (!session) throw new NotFoundException('Session not found');
    if (session.revokedAt) return { revoked: true, sessionId };

    await this.prisma.adminSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_SESSION_REVOKED',
      targetType: 'AdminAccount',
      targetId: adminId,
      changes: { sessionId },
    });

    return { revoked: true, sessionId };
  }

  async getAccountActivity(
    id: string,
    query: { action?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(query.limit || 15)));
    const skip = (page - 1) * limit;

    const where: any = {
      OR: [
        { targetType: 'AdminAccount', targetId: id },
        { actorId: id },
      ],
    };
    if (query.action && query.action !== 'ALL') {
      where.action = query.action;
    }

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async resendInvite(actor: AdminPrincipal, id: string) {
    const target = await this.prisma.adminAccount.findUnique({
      where: { id },
      include: { role: true },
    });
    if (!target) throw new NotFoundException('Admin account not found');
    if (target.status !== 'INVITED') {
      throw new BadRequestException('Only pending INVITED accounts can resend invitations');
    }

    const rawInviteToken = crypto.randomBytes(32).toString('hex');
    const inviteTokenHash = crypto.createHash('sha256').update(rawInviteToken).digest('hex');
    const inviteExpiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    await this.prisma.adminAccount.update({
      where: { id },
      data: { inviteTokenHash, inviteExpiresAt },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_INVITE_RESENT',
      targetType: 'AdminAccount',
      targetId: id,
      changes: { email: target.email, roleCode: target.role.code },
    });

    return {
      id: target.id,
      email: target.email,
      inviteExpiresAt,
      inviteToken: rawInviteToken,
    };
  }

  async revokeInvite(actor: AdminPrincipal, id: string, reason?: string) {
    const target = await this.prisma.adminAccount.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Admin account not found');
    if (target.status !== 'INVITED') {
      throw new BadRequestException('Only pending INVITED accounts can have invitations revoked');
    }

    await this.prisma.adminAccount.update({
      where: { id },
      data: {
        status: 'REVOKED',
        inviteTokenHash: null,
        inviteExpiresAt: null,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ADMIN_INVITE_REVOKED',
      targetType: 'AdminAccount',
      targetId: id,
      reason,
      changes: { email: target.email },
    });

    return { revoked: true };
  }
}

