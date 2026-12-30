import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AdminPrincipal, PLATFORM_MODULE_REGISTRY } from './admin.constants';
import { AdminAuditService } from './admin-audit.service';
import {
  AddDepartmentMemberDto,
  AssignDepartmentManagerDto,
  CreateDepartmentDto,
  TransferDepartmentMemberDto,
  UpdateDepartmentDto,
  UpdateDepartmentMemberRoleDto,
  UpdateDepartmentModulesDto,
} from './dto/department.dto';

const VALID_MODULE_KEYS = new Set<string>(
  PLATFORM_MODULE_REGISTRY.filter((m) => m.supported).map((m) => m.key),
);

@Injectable()
export class AdminDepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
  ) {}

  private sanitizeModules(modules?: string[]): string[] {
    if (!modules) return [];
    return Array.from(
      new Set(
        modules
          .map((m) => m.trim().toLowerCase())
          .filter((m) => VALID_MODULE_KEYS.has(m)),
      ),
    );
  }

  async getAvailableModules() {
    return PLATFORM_MODULE_REGISTRY.map((mod) => ({
      key: mod.key,
      label: mod.label,
      supported: mod.supported,
      superAdminOnly: Boolean(mod.superAdminOnly),
      permissions: mod.actions.filter((a) => a.supported && a.key).map((a) => a.key as string),
    }));
  }

  async getStats() {
    const [totalDepartments, activeDepartments, totalMembers, unassignedManagers] =
      await Promise.all([
        this.prisma.adminDepartment.count({ where: { status: { not: 'ARCHIVED' } } }),
        this.prisma.adminDepartment.count({ where: { status: 'ACTIVE' } }),
        this.prisma.adminDepartmentMembership.count({
          where: { isPrimary: true, department: { status: { not: 'ARCHIVED' } } },
        }),
        this.prisma.adminDepartment.count({
          where: { status: { not: 'ARCHIVED' }, managerId: null },
        }),
      ]);

    return {
      totalDepartments,
      activeDepartments,
      totalMembers,
      unassignedManagers,
    };
  }

  async listDepartments(query: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(query.limit || 20)));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.status && query.status !== 'ALL') {
      where.status = query.status;
    } else {
      where.status = { not: 'ARCHIVED' };
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { code: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.adminDepartment.findMany({
        where,
        include: {
          manager: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarUrl: true,
              status: true,
              role: { select: { code: true, name: true } },
            },
          },
          _count: { select: { memberships: true } },
        },
        orderBy: [{ status: 'asc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.adminDepartment.count({ where }),
    ]);

    return {
      items: items.map((d) => ({
        id: d.id,
        name: d.name,
        code: d.code,
        description: d.description,
        icon: d.icon,
        status: d.status,
        allowedModules: d.allowedModules,
        managerId: d.managerId,
        manager: d.manager,
        memberCount: d._count.memberships,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        archivedAt: d.archivedAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getDepartmentById(id: string) {
    const dept = await this.prisma.adminDepartment.findUnique({
      where: { id },
      include: {
        manager: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            status: true,
            role: { select: { code: true, name: true } },
          },
        },
        _count: { select: { memberships: true } },
      },
    });
    if (!dept) throw new NotFoundException('Department not found');

    return {
      id: dept.id,
      name: dept.name,
      code: dept.code,
      description: dept.description,
      icon: dept.icon,
      status: dept.status,
      allowedModules: dept.allowedModules,
      managerId: dept.managerId,
      manager: dept.manager,
      memberCount: dept._count.memberships,
      createdAt: dept.createdAt,
      updatedAt: dept.updatedAt,
      archivedAt: dept.archivedAt,
    };
  }

  private async validateManagerEligibility(managerId: string) {
    const candidate = await this.prisma.adminAccount.findUnique({
      where: { id: managerId },
      include: { role: true },
    });
    if (!candidate) {
      throw new NotFoundException('Selected manager account not found');
    }
    if (candidate.status !== 'ACTIVE') {
      throw new BadRequestException(
        `Cannot assign ${candidate.status.toLowerCase()} account as department manager`,
      );
    }
    return candidate;
  }

  async createDepartment(actor: AdminPrincipal, dto: CreateDepartmentDto) {
    const name = dto.name.trim();
    const code = dto.code.trim().toUpperCase();

    const conflict = await this.prisma.adminDepartment.findFirst({
      where: {
        OR: [
          { name: { equals: name, mode: 'insensitive' } },
          { code: { equals: code, mode: 'insensitive' } },
        ],
      },
    });
    if (conflict) {
      throw new ConflictException('A department with this name or code already exists');
    }

    if (dto.managerId) {
      await this.validateManagerEligibility(dto.managerId);
    }

    const allowedModules = this.sanitizeModules(dto.allowedModules);

    const created = await this.prisma.$transaction(async (tx) => {
      const dept = await tx.adminDepartment.create({
        data: {
          name,
          code,
          description: dto.description?.trim() || null,
          icon: dto.icon?.trim() || 'building',
          status: dto.status || 'ACTIVE',
          managerId: dto.managerId || null,
          allowedModules,
        },
      });

      if (dto.managerId) {
        const existingPrimary = await tx.adminDepartmentMembership.findFirst({
          where: { adminId: dto.managerId, isPrimary: true },
        });
        if (!existingPrimary) {
          await tx.adminDepartmentMembership.create({
            data: {
              departmentId: dept.id,
              adminId: dto.managerId,
              isPrimary: true,
            },
          });
        }
      }

      return dept;
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DEPARTMENT_CREATED',
      targetType: 'AdminDepartment',
      targetId: created.id,
      changes: {
        departmentId: created.id,
        name: created.name,
        code: created.code,
        status: created.status,
        allowedModules: created.allowedModules,
        managerId: created.managerId,
      },
    });

    return this.getDepartmentById(created.id);
  }

  async updateDepartment(actor: AdminPrincipal, id: string, dto: UpdateDepartmentDto) {
    const existing = await this.prisma.adminDepartment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Department not found');
    if (existing.status === 'ARCHIVED') {
      throw new BadRequestException('Archived departments cannot be edited');
    }

    const nextName = dto.name ? dto.name.trim() : existing.name;
    const nextCode = dto.code ? dto.code.trim().toUpperCase() : existing.code;

    if (nextName.toLowerCase() !== existing.name.toLowerCase() || nextCode !== existing.code) {
      const conflict = await this.prisma.adminDepartment.findFirst({
        where: {
          id: { not: id },
          OR: [
            { name: { equals: nextName, mode: 'insensitive' } },
            { code: { equals: nextCode, mode: 'insensitive' } },
          ],
        },
      });
      if (conflict) {
        throw new ConflictException('Another department with this name or code already exists');
      }
    }

    const data: any = {
      name: nextName,
      code: nextCode,
    };
    if (dto.description !== undefined) data.description = dto.description?.trim() || null;
    if (dto.icon !== undefined) data.icon = dto.icon?.trim() || 'building';
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.allowedModules !== undefined) {
      data.allowedModules = this.sanitizeModules(dto.allowedModules);
    }

    const updated = await this.prisma.adminDepartment.update({
      where: { id },
      data,
    });

    let action = 'DEPARTMENT_UPDATED';
    if (dto.status && dto.status !== existing.status) {
      action = dto.status === 'ACTIVE' ? 'DEPARTMENT_ACTIVATED' : 'DEPARTMENT_DEACTIVATED';
    }

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action,
      targetType: 'AdminDepartment',
      targetId: id,
      reason: dto.reason,
      changes: {
        departmentId: id,
        name: updated.name,
        code: updated.code,
        status: updated.status,
      },
    });

    return this.getDepartmentById(id);
  }

  async archiveDepartment(actor: AdminPrincipal, id: string, reason?: string) {
    const existing = await this.prisma.adminDepartment.findUnique({
      where: { id },
      include: { _count: { select: { memberships: true } } },
    });
    if (!existing) throw new NotFoundException('Department not found');
    if (existing.status === 'ARCHIVED') {
      throw new BadRequestException('Department is already archived');
    }

    await this.prisma.adminDepartment.update({
      where: { id },
      data: {
        status: 'ARCHIVED',
        archivedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DEPARTMENT_ARCHIVED',
      targetType: 'AdminDepartment',
      targetId: id,
      reason,
      changes: {
        departmentId: id,
        code: existing.code,
        affectedMembers: existing._count.memberships,
      },
    });

    return { archived: true, id, affectedMembers: existing._count.memberships };
  }

  async assignManager(actor: AdminPrincipal, id: string, dto: AssignDepartmentManagerDto) {
    const dept = await this.prisma.adminDepartment.findUnique({ where: { id } });
    if (!dept) throw new NotFoundException('Department not found');
    if (dept.status === 'ARCHIVED') {
      throw new BadRequestException('Cannot modify manager of an archived department');
    }

    let managerEmail: string | null = null;
    if (dto.managerId) {
      const candidate = await this.validateManagerEligibility(dto.managerId);
      managerEmail = candidate.email;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.adminDepartment.update({
        where: { id },
        data: { managerId: dto.managerId || null },
      });

      if (dto.managerId) {
        const existingPrimary = await tx.adminDepartmentMembership.findFirst({
          where: { adminId: dto.managerId, isPrimary: true },
        });
        if (!existingPrimary) {
          await tx.adminDepartmentMembership.create({
            data: {
              departmentId: id,
              adminId: dto.managerId,
              isPrimary: true,
            },
          });
        }
      }
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DEPARTMENT_MANAGER_CHANGED',
      targetType: 'AdminDepartment',
      targetId: id,
      reason: dto.reason,
      changes: {
        departmentId: id,
        previousManagerId: dept.managerId,
        newManagerId: dto.managerId || null,
        newManagerEmail: managerEmail,
      },
    });

    return this.getDepartmentById(id);
  }

  async updateModules(actor: AdminPrincipal, id: string, dto: UpdateDepartmentModulesDto) {
    const dept = await this.prisma.adminDepartment.findUnique({ where: { id } });
    if (!dept) throw new NotFoundException('Department not found');
    if (dept.status === 'ARCHIVED') {
      throw new BadRequestException('Cannot modify modules of an archived department');
    }

    const sanitized = this.sanitizeModules(dto.allowedModules);
    await this.prisma.adminDepartment.update({
      where: { id },
      data: { allowedModules: sanitized },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DEPARTMENT_MODULES_UPDATED',
      targetType: 'AdminDepartment',
      targetId: id,
      reason: dto.reason,
      changes: {
        departmentId: id,
        previousModules: dept.allowedModules,
        allowedModules: sanitized,
      },
    });

    return this.getDepartmentById(id);
  }

  async listMembers(
    departmentId: string,
    query: { search?: string; status?: string; roleCode?: string; page?: number; limit?: number },
  ) {
    const dept = await this.prisma.adminDepartment.findUnique({ where: { id: departmentId } });
    if (!dept) throw new NotFoundException('Department not found');

    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(query.limit || 10)));
    const skip = (page - 1) * limit;

    const adminWhere: any = {};
    if (query.status && query.status !== 'ALL') {
      adminWhere.status = query.status;
    }
    if (query.roleCode && query.roleCode !== 'ALL') {
      adminWhere.role = { code: query.roleCode };
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      adminWhere.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ];
    }

    const where: any = {
      departmentId,
      ...(Object.keys(adminWhere).length > 0 ? { admin: adminWhere } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.adminDepartmentMembership.findMany({
        where,
        include: {
          admin: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarUrl: true,
              status: true,
              lastLoginAt: true,
              role: {
                select: {
                  code: true,
                  name: true,
                  rolePermissions: { include: { permission: true } },
                },
              },
            },
          },
        },
        orderBy: { joinedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.adminDepartmentMembership.count({ where }),
    ]);

    const allowedModuleSet = new Set(dept.allowedModules);

    return {
      items: rows.map((m) => {
        const basePerms = m.admin.role.rolePermissions;
        const effectiveCount =
          m.admin.role.code === 'SUPER_ADMIN'
            ? basePerms.length
            : dept.status !== 'ACTIVE'
              ? 0
              : basePerms.filter((rp) => allowedModuleSet.has(rp.permission.module)).length;

        return {
          membershipId: m.id,
          adminId: m.admin.id,
          name: m.admin.name,
          email: m.admin.email,
          avatarUrl: m.admin.avatarUrl,
          roleCode: m.admin.role.code,
          roleName: m.admin.role.name,
          status: m.admin.status,
          lastLoginAt: m.admin.lastLoginAt,
          joinedAt: m.joinedAt,
          isManager: dept.managerId === m.admin.id,
          effectivePermissionsCount: effectiveCount,
        };
      }),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async addMember(actor: AdminPrincipal, departmentId: string, dto: AddDepartmentMemberDto) {
    const dept = await this.prisma.adminDepartment.findUnique({ where: { id: departmentId } });
    if (!dept) throw new NotFoundException('Department not found');
    if (dept.status === 'ARCHIVED') {
      throw new BadRequestException('Cannot add members to an archived department');
    }

    const admin = await this.prisma.adminAccount.findUnique({
      where: { id: dto.adminId },
      include: { role: true },
    });
    if (!admin) throw new NotFoundException('Admin account not found');
    if (admin.status === 'REVOKED') {
      throw new BadRequestException('Cannot add a revoked admin account');
    }

    const existingInDept = await this.prisma.adminDepartmentMembership.findUnique({
      where: { departmentId_adminId: { departmentId, adminId: dto.adminId } },
    });
    if (existingInDept) {
      throw new ConflictException('Admin is already a member of this department');
    }

    const existingOther = await this.prisma.adminDepartmentMembership.findFirst({
      where: { adminId: dto.adminId, isPrimary: true },
      include: { department: { select: { name: true } } },
    });
    if (existingOther) {
      throw new ConflictException(
        `Admin currently belongs to "${existingOther.department.name}". Transfer them instead.`,
      );
    }

    await this.prisma.adminDepartmentMembership.create({
      data: {
        departmentId,
        adminId: dto.adminId,
        isPrimary: true,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DEPARTMENT_MEMBER_ADDED',
      targetType: 'AdminDepartment',
      targetId: departmentId,
      reason: dto.reason,
      changes: {
        departmentId,
        adminId: admin.id,
        adminEmail: admin.email,
      },
    });

    return { added: true, departmentId, adminId: admin.id };
  }

  async updateMemberRole(
    actor: AdminPrincipal,
    departmentId: string,
    adminId: string,
    dto: UpdateDepartmentMemberRoleDto,
  ) {
    const membership = await this.prisma.adminDepartmentMembership.findUnique({
      where: { departmentId_adminId: { departmentId, adminId } },
      include: { admin: { include: { role: true } } },
    });
    if (!membership) throw new NotFoundException('Department member not found');

    if (membership.admin.role.code === 'SUPER_ADMIN') {
      throw new BadRequestException('Cannot modify role of a SUPER_ADMIN account');
    }

    const nextRoleCode = dto.roleCode.trim().toUpperCase();
    if (nextRoleCode === 'SUPER_ADMIN') {
      throw new BadRequestException('Cannot escalate department member to SUPER_ADMIN');
    }

    const nextRole = await this.prisma.adminRole.findUnique({ where: { code: nextRoleCode } });
    if (!nextRole || !nextRole.isActive) {
      throw new NotFoundException('Target admin role not found or inactive');
    }

    await this.prisma.adminAccount.update({
      where: { id: adminId },
      data: { roleId: nextRole.id },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DEPARTMENT_MEMBER_ROLE_CHANGED',
      targetType: 'AdminDepartment',
      targetId: departmentId,
      reason: dto.reason,
      changes: {
        departmentId,
        adminId,
        adminEmail: membership.admin.email,
        previousRole: membership.admin.role.code,
        newRole: nextRole.code,
      },
    });

    return { updated: true, adminId, roleCode: nextRole.code };
  }

  async transferMember(
    actor: AdminPrincipal,
    departmentId: string,
    adminId: string,
    dto: TransferDepartmentMemberDto,
  ) {
    if (departmentId === dto.targetDepartmentId) {
      throw new BadRequestException('Source and target departments must be different');
    }

    const [sourceDept, targetDept, membership] = await Promise.all([
      this.prisma.adminDepartment.findUnique({ where: { id: departmentId } }),
      this.prisma.adminDepartment.findUnique({ where: { id: dto.targetDepartmentId } }),
      this.prisma.adminDepartmentMembership.findUnique({
        where: { departmentId_adminId: { departmentId, adminId } },
        include: { admin: { select: { email: true } } },
      }),
    ]);

    if (!sourceDept) throw new NotFoundException('Source department not found');
    if (!targetDept || targetDept.status === 'ARCHIVED') {
      throw new NotFoundException('Target department not found or archived');
    }
    if (!membership) throw new NotFoundException('Member not found in source department');

    await this.prisma.$transaction(async (tx) => {
      if (sourceDept.managerId === adminId) {
        await tx.adminDepartment.update({
          where: { id: departmentId },
          data: { managerId: null },
        });
      }
      await tx.adminDepartmentMembership.delete({
        where: { id: membership.id },
      });
      await tx.adminDepartmentMembership.create({
        data: {
          departmentId: targetDept.id,
          adminId,
          isPrimary: true,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DEPARTMENT_MEMBER_TRANSFERRED',
      targetType: 'AdminDepartment',
      targetId: departmentId,
      reason: dto.reason,
      changes: {
        departmentId,
        targetDepartmentId: targetDept.id,
        targetDepartmentName: targetDept.name,
        adminId,
        adminEmail: membership.admin.email,
      },
    });

    return { transferred: true, fromDepartmentId: departmentId, toDepartmentId: targetDept.id };
  }

  async removeMember(
    actor: AdminPrincipal,
    departmentId: string,
    adminId: string,
    reason?: string,
  ) {
    const [dept, membership] = await Promise.all([
      this.prisma.adminDepartment.findUnique({ where: { id: departmentId } }),
      this.prisma.adminDepartmentMembership.findUnique({
        where: { departmentId_adminId: { departmentId, adminId } },
        include: { admin: { select: { email: true } } },
      }),
    ]);
    if (!dept) throw new NotFoundException('Department not found');
    if (!membership) throw new NotFoundException('Department member not found');

    await this.prisma.$transaction(async (tx) => {
      if (dept.managerId === adminId) {
        await tx.adminDepartment.update({
          where: { id: departmentId },
          data: { managerId: null },
        });
      }
      await tx.adminDepartmentMembership.delete({
        where: { id: membership.id },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DEPARTMENT_MEMBER_REMOVED',
      targetType: 'AdminDepartment',
      targetId: departmentId,
      reason,
      changes: {
        departmentId,
        adminId,
        adminEmail: membership.admin.email,
      },
    });

    return { removed: true, departmentId, adminId };
  }

  async getDepartmentRoles(departmentId: string) {
    const dept = await this.prisma.adminDepartment.findUnique({ where: { id: departmentId } });
    if (!dept) throw new NotFoundException('Department not found');

    const [roles, memberCounts] = await Promise.all([
      this.prisma.adminRole.findMany({
        where: { isActive: true },
        include: {
          rolePermissions: { include: { permission: true } },
        },
        orderBy: [{ isSystem: 'desc' }, { code: 'asc' }],
      }),
      this.prisma.adminDepartmentMembership.findMany({
        where: { departmentId },
        include: { admin: { select: { roleId: true } } },
      }),
    ]);

    const countByRole = new Map<string, number>();
    for (const m of memberCounts) {
      countByRole.set(m.admin.roleId, (countByRole.get(m.admin.roleId) || 0) + 1);
    }

    const allowedModuleSet = new Set(dept.allowedModules);

    return {
      departmentId: dept.id,
      departmentStatus: dept.status,
      allowedModules: dept.allowedModules,
      roles: roles.map((r) => {
        const isSuper = r.code === 'SUPER_ADMIN';
        const allPerms = r.rolePermissions.map((rp) => rp.permission);
        const effectivePerms = isSuper
          ? allPerms.map((p) => p.key)
          : dept.status !== 'ACTIVE'
            ? []
            : allPerms.filter((p) => allowedModuleSet.has(p.module)).map((p) => p.key);

        return {
          id: r.id,
          code: r.code,
          name: r.name,
          description: r.description,
          departmentMemberCount: countByRole.get(r.id) || 0,
          rolePermissions: allPerms.map((p) => ({ key: p.key, module: p.module })),
          effectivePermissions: effectivePerms,
        };
      }),
    };
  }

  async getDepartmentActivity(
    departmentId: string,
    query: { action?: string; page?: number; limit?: number },
  ) {
    const dept = await this.prisma.adminDepartment.findUnique({ where: { id: departmentId } });
    if (!dept) throw new NotFoundException('Department not found');

    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(query.limit || 15)));
    const skip = (page - 1) * limit;

    const where: any = {
      OR: [
        { targetId: departmentId },
        { changes: { path: ['targetDepartmentId'], equals: departmentId } },
      ],
      ...(query.action && query.action !== 'ALL' ? { action: query.action } : {}),
    };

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
}

