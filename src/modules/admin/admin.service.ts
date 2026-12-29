import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  ADMIN_PERMISSIONS,
  AdminPrincipal,
  INITIAL_ADMIN_ROLES,
} from './admin.constants';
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
      },
      orderBy: { createdAt: 'desc' },
    });

    return admins.map((a) => ({
      id: a.id,
      email: a.email,
      name: a.name,
      status: a.status,
      mfaEnabled: a.mfaEnabled,
      role: a.role,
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

    const role = await this.prisma.adminRole.findUnique({ where: { code: dto.roleCode } });
    if (!role || !role.isActive) {
      throw new BadRequestException(`Invalid or inactive role: ${dto.roleCode}`);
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
    const target = await this.ensureNotLastActiveSuperAdmin(adminId);
    const nextRole = await this.prisma.adminRole.findUnique({ where: { code: dto.roleCode } });
    if (!nextRole || !nextRole.isActive) {
      throw new BadRequestException(`Invalid or inactive role: ${dto.roleCode}`);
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
      throw new BadRequestException('Cannot suspend your own active session');
    }
    await this.ensureNotLastActiveSuperAdmin(adminId);

    const updated = await this.prisma.adminAccount.update({
      where: { id: adminId },
      data: {
        status: 'SUSPENDED',
        suspendedAt: new Date(),
        suspendReason: reason,
        tokenVersion: { increment: 1 },
      },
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
    const target = await this.prisma.adminAccount.findUnique({ where: { id: adminId } });
    if (!target) throw new NotFoundException('Admin account not found');
    if (!target.passwordHash) {
      throw new BadRequestException('Invited admin has not completed account activation');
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

    const updated = await this.prisma.adminAccount.update({
      where: { id: adminId },
      data: { tokenVersion: { increment: 1 } },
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
}

