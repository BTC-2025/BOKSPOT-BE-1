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
exports.AdminRolesService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const admin_audit_service_1 = require("./admin-audit.service");
const admin_constants_1 = require("./admin.constants");
let AdminRolesService = class AdminRolesService {
    constructor(prisma, auditService) {
        this.prisma = prisma;
        this.auditService = auditService;
        this.supportedKeyToModule = new Map();
        this.superAdminOnlyKeys = new Set();
        this.permissionMeta = new Map();
        this.roleInclude = {
            department: {
                select: {
                    id: true,
                    name: true,
                    code: true,
                    status: true,
                    allowedModules: true,
                },
            },
            rolePermissions: {
                include: {
                    permission: {
                        select: { id: true, key: true, module: true, description: true },
                    },
                },
            },
            _count: { select: { accounts: true } },
        };
        for (const mod of admin_constants_1.PLATFORM_MODULE_REGISTRY) {
            for (const act of mod.actions) {
                if (act.supported && act.key) {
                    this.supportedKeyToModule.set(act.key, mod.key);
                    this.permissionMeta.set(act.key, {
                        fullLabel: `${mod.label}: ${act.label}`,
                        dependsOn: act.dependsOn || [],
                    });
                    if (mod.superAdminOnly) {
                        this.superAdminOnlyKeys.add(act.key);
                    }
                }
            }
        }
    }
    mapRole(role) {
        return {
            id: role.id,
            code: role.code,
            name: role.name,
            description: role.description ?? null,
            departmentId: role.departmentId ?? null,
            department: role.department
                ? {
                    id: role.department.id,
                    name: role.department.name,
                    code: role.department.code,
                    status: role.department.status,
                    allowedModules: role.department.allowedModules || [],
                }
                : null,
            isSystem: Boolean(role.isSystem),
            isActive: Boolean(role.isActive),
            version: role.version ?? 1,
            archivedAt: role.archivedAt ?? null,
            memberCount: role._count?.accounts ?? 0,
            permissionKeys: (role.rolePermissions || []).map((rp) => rp.permission.key),
            createdAt: role.createdAt,
            updatedAt: role.updatedAt,
        };
    }
    async getStats() {
        const [totalRoles, activeRoles, customRoles, assignedAdmins] = await Promise.all([
            this.prisma.adminRole.count({ where: { archivedAt: null } }),
            this.prisma.adminRole.count({ where: { archivedAt: null, isActive: true } }),
            this.prisma.adminRole.count({ where: { archivedAt: null, isSystem: false } }),
            this.prisma.adminAccount.count({ where: { status: { not: 'REVOKED' } } }),
        ]);
        return { totalRoles, activeRoles, customRoles, assignedAdmins };
    }
    async getCatalogue() {
        const dbPermissions = await this.prisma.permission.findMany({
            orderBy: [{ module: 'asc' }, { key: 'asc' }],
        });
        return {
            modules: admin_constants_1.PLATFORM_MODULE_REGISTRY,
            dbPermissions,
        };
    }
    async listDirectory(query) {
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 20)));
        const skip = (page - 1) * limit;
        const where = {};
        if (query.status === 'ARCHIVED') {
            where.archivedAt = { not: null };
        }
        else if (query.status === 'ACTIVE') {
            where.archivedAt = null;
            where.isActive = true;
        }
        else if (query.status === 'INACTIVE') {
            where.archivedAt = null;
            where.isActive = false;
        }
        else if (!query.status || query.status === 'ALL') {
            // Show non-archived by default unless explicitly filtered
            where.archivedAt = null;
        }
        if (query.type === 'SYSTEM')
            where.isSystem = true;
        if (query.type === 'CUSTOM')
            where.isSystem = false;
        if (query.departmentId === 'GLOBAL') {
            where.departmentId = null;
        }
        else if (query.departmentId && query.departmentId !== 'ALL') {
            where.departmentId = query.departmentId;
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
            this.prisma.adminRole.findMany({
                where,
                include: this.roleInclude,
                orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
                skip,
                take: limit,
            }),
            this.prisma.adminRole.count({ where }),
        ]);
        return {
            items: items.map((r) => this.mapRole(r)),
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        };
    }
    async getRoleById(id) {
        const role = await this.prisma.adminRole.findUnique({
            where: { id },
            include: this.roleInclude,
        });
        if (!role)
            throw new common_1.NotFoundException('Role not found');
        return this.mapRole(role);
    }
    async validatePermissionKeysForDepartment(permissionKeys, departmentId, isSuperAdminRole) {
        const uniqueKeys = Array.from(new Set(permissionKeys));
        if (uniqueKeys.length === 0)
            return [];
        // 1. Validate all keys exist in supported registry & DB
        const unsupported = uniqueKeys.filter((k) => !this.supportedKeyToModule.has(k));
        if (unsupported.length > 0) {
            throw new common_1.BadRequestException(`Unsupported or planned permissions: ${unsupported.join(', ')}`);
        }
        if (!isSuperAdminRole) {
            const restricted = uniqueKeys.filter((k) => this.superAdminOnlyKeys.has(k));
            if (restricted.length > 0) {
                throw new common_1.ForbiddenException(`Super Admin exclusive permissions cannot be assigned: ${restricted.join(', ')}`);
            }
        }
        // Enforce permission dependencies (e.g. Edit/Suspend/Reply/Verify requires View)
        const keySet = new Set(uniqueKeys);
        for (const k of uniqueKeys) {
            const meta = this.permissionMeta.get(k);
            if (!meta)
                continue;
            for (const dep of meta.dependsOn) {
                if (!keySet.has(dep)) {
                    const depLabel = this.permissionMeta.get(dep)?.fullLabel || dep;
                    throw new common_1.BadRequestException(`Permission "${meta.fullLabel}" requires "${depLabel}" to also be enabled.`);
                }
            }
        }
        // 2. Validate department module intersection
        if (departmentId) {
            const dept = await this.prisma.adminDepartment.findUnique({
                where: { id: departmentId },
                select: { id: true, name: true, status: true, allowedModules: true },
            });
            if (!dept || dept.status === 'ARCHIVED') {
                throw new common_1.BadRequestException('Target department not found or archived');
            }
            const allowed = new Set(dept.allowedModules || []);
            const outside = uniqueKeys.filter((k) => {
                const mod = this.supportedKeyToModule.get(k);
                return !mod || !allowed.has(mod);
            });
            if (outside.length > 0) {
                throw new common_1.BadRequestException(`Permissions outside department "${dept.name}" allowed modules: ${outside.join(', ')}`);
            }
        }
        const dbPerms = await this.prisma.permission.findMany({
            where: { key: { in: uniqueKeys } },
        });
        if (dbPerms.length !== uniqueKeys.length) {
            const found = new Set(dbPerms.map((p) => p.key));
            const missing = uniqueKeys.filter((k) => !found.has(k));
            throw new common_1.BadRequestException(`Unknown permission keys: ${missing.join(', ')}`);
        }
        return dbPerms;
    }
    async createRole(actor, dto) {
        const normalizedCode = dto.code.trim().toUpperCase();
        const normalizedName = dto.name.trim();
        if (normalizedCode === 'SUPER_ADMIN') {
            throw new common_1.ForbiddenException('Cannot create a duplicate SUPER_ADMIN role');
        }
        const existing = await this.prisma.adminRole.findFirst({
            where: {
                OR: [
                    { code: normalizedCode },
                    { name: { equals: normalizedName, mode: 'insensitive' } },
                ],
            },
        });
        if (existing) {
            throw new common_1.ConflictException('A role with this name or code already exists');
        }
        if (dto.departmentId) {
            const dept = await this.prisma.adminDepartment.findUnique({
                where: { id: dto.departmentId },
            });
            if (!dept || dept.status === 'ARCHIVED') {
                throw new common_1.BadRequestException('Selected department is invalid or archived');
            }
        }
        let initialKeys = dto.permissionKeys || [];
        if (dto.copyFromRoleId) {
            const source = await this.prisma.adminRole.findUnique({
                where: { id: dto.copyFromRoleId },
                include: { rolePermissions: { include: { permission: true } } },
            });
            if (!source || source.archivedAt) {
                throw new common_1.BadRequestException('Source role for copying not found or archived');
            }
            if (source.code === 'SUPER_ADMIN') {
                throw new common_1.ForbiddenException('Cannot copy permissions from SUPER_ADMIN');
            }
            initialKeys = source.rolePermissions.map((rp) => rp.permission.key);
        }
        const dbPerms = await this.validatePermissionKeysForDepartment(initialKeys, dto.departmentId, false);
        const created = await this.prisma.$transaction(async (tx) => {
            const role = await tx.adminRole.create({
                data: {
                    name: normalizedName,
                    code: normalizedCode,
                    description: dto.description?.trim() || null,
                    departmentId: dto.departmentId || null,
                    isSystem: false,
                    isActive: dto.isActive ?? true,
                    version: 1,
                    ...(dbPerms.length > 0
                        ? {
                            rolePermissions: {
                                create: dbPerms.map((p) => ({ permissionId: p.id })),
                            },
                        }
                        : {}),
                },
                include: this.roleInclude,
            });
            return role;
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ROLE_CREATED',
            targetType: 'AdminRole',
            targetId: created.id,
            changes: {
                name: created.name,
                code: created.code,
                departmentId: created.departmentId,
                permissionCount: dbPerms.length,
            },
        });
        return this.mapRole(created);
    }
    async updateRole(actor, id, dto) {
        const existing = await this.prisma.adminRole.findUnique({
            where: { id },
            include: { _count: { select: { accounts: true } } },
        });
        if (!existing)
            throw new common_1.NotFoundException('Role not found');
        if (existing.archivedAt) {
            throw new common_1.BadRequestException('Archived roles cannot be modified');
        }
        if (existing.code === 'SUPER_ADMIN' && dto.isActive === false) {
            throw new common_1.ForbiddenException('Default SUPER_ADMIN role cannot be deactivated');
        }
        if (existing.isSystem && dto.departmentId !== undefined && dto.departmentId !== existing.departmentId) {
            throw new common_1.BadRequestException('System role department assignment cannot be changed');
        }
        if (dto.expectedVersion !== undefined && dto.expectedVersion !== existing.version) {
            throw new common_1.ConflictException('This role was modified by another administrator. Please refresh and try again.');
        }
        if (dto.name && dto.name.trim().toLowerCase() !== existing.name.toLowerCase()) {
            const dupName = await this.prisma.adminRole.findFirst({
                where: { name: { equals: dto.name.trim(), mode: 'insensitive' }, id: { not: id } },
            });
            if (dupName)
                throw new common_1.ConflictException('A role with this name already exists');
        }
        const updated = await this.prisma.adminRole.update({
            where: { id },
            data: {
                ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
                ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
                ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId || null } : {}),
                ...(dto.isActive !== undefined && existing.code !== 'SUPER_ADMIN'
                    ? { isActive: dto.isActive }
                    : {}),
                version: { increment: 1 },
            },
            include: this.roleInclude,
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ROLE_UPDATED',
            targetType: 'AdminRole',
            targetId: id,
            reason: dto.reason,
            changes: {
                before: {
                    name: existing.name,
                    isActive: existing.isActive,
                    departmentId: existing.departmentId,
                },
                after: {
                    name: updated.name,
                    isActive: updated.isActive,
                    departmentId: updated.departmentId,
                },
                affectedMembers: existing._count.accounts,
            },
        });
        return this.mapRole(updated);
    }
    async duplicateRole(actor, sourceId, dto) {
        const source = await this.prisma.adminRole.findUnique({
            where: { id: sourceId },
            include: { rolePermissions: { include: { permission: true } } },
        });
        if (!source || source.archivedAt) {
            throw new common_1.NotFoundException('Source role not found or archived');
        }
        if (source.code === 'SUPER_ADMIN') {
            throw new common_1.ForbiddenException('Cannot duplicate the protected SUPER_ADMIN role');
        }
        const normalizedCode = dto.code.trim().toUpperCase();
        const normalizedName = dto.name.trim();
        const dup = await this.prisma.adminRole.findFirst({
            where: {
                OR: [
                    { code: normalizedCode },
                    { name: { equals: normalizedName, mode: 'insensitive' } },
                ],
            },
        });
        if (dup)
            throw new common_1.ConflictException('A role with this name or code already exists');
        const targetDeptId = dto.departmentId ?? source.departmentId;
        const sourceKeys = source.rolePermissions.map((rp) => rp.permission.key);
        const dbPerms = await this.validatePermissionKeysForDepartment(sourceKeys, targetDeptId, false);
        const created = await this.prisma.adminRole.create({
            data: {
                name: normalizedName,
                code: normalizedCode,
                description: dto.description?.trim() || source.description,
                departmentId: targetDeptId || null,
                isSystem: false,
                isActive: true,
                version: 1,
                ...(dbPerms.length > 0
                    ? {
                        rolePermissions: {
                            create: dbPerms.map((p) => ({ permissionId: p.id })),
                        },
                    }
                    : {}),
            },
            include: this.roleInclude,
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ROLE_DUPLICATED',
            targetType: 'AdminRole',
            targetId: created.id,
            changes: {
                sourceRoleId: source.id,
                sourceRoleCode: source.code,
                copiedPermissions: dbPerms.length,
            },
        });
        return this.mapRole(created);
    }
    async archiveRole(actor, id, reason) {
        const existing = await this.prisma.adminRole.findUnique({
            where: { id },
            include: { _count: { select: { accounts: true } } },
        });
        if (!existing)
            throw new common_1.NotFoundException('Role not found');
        if (existing.code === 'SUPER_ADMIN' || existing.isSystem) {
            throw new common_1.ForbiddenException('System roles cannot be archived');
        }
        if (existing.archivedAt) {
            throw new common_1.BadRequestException('Role is already archived');
        }
        await this.prisma.adminRole.update({
            where: { id },
            data: {
                isActive: false,
                archivedAt: new Date(),
                version: { increment: 1 },
            },
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ROLE_ARCHIVED',
            targetType: 'AdminRole',
            targetId: id,
            reason,
            changes: {
                roleCode: existing.code,
                affectedMembers: existing._count.accounts,
            },
        });
        return { archived: true, affectedMembers: existing._count.accounts };
    }
    async updatePermissions(actor, id, dto) {
        const role = await this.prisma.adminRole.findUnique({
            where: { id },
            include: {
                rolePermissions: { include: { permission: true } },
                _count: { select: { accounts: true } },
            },
        });
        if (!role)
            throw new common_1.NotFoundException('Role not found');
        if (role.code === 'SUPER_ADMIN') {
            throw new common_1.ForbiddenException('SUPER_ADMIN permissions are protected and cannot be modified');
        }
        if (role.archivedAt) {
            throw new common_1.BadRequestException('Archived roles cannot be modified');
        }
        if (dto.expectedVersion !== undefined && dto.expectedVersion !== role.version) {
            throw new common_1.ConflictException('Permissions were modified by another administrator. Please refresh and try again.');
        }
        const dbPerms = await this.validatePermissionKeysForDepartment(dto.permissionKeys, role.departmentId, false);
        const beforeKeys = role.rolePermissions.map((rp) => rp.permission.key);
        const afterKeys = dbPerms.map((p) => p.key);
        const updated = await this.prisma.$transaction(async (tx) => {
            await tx.rolePermission.deleteMany({ where: { roleId: id } });
            if (dbPerms.length > 0) {
                await tx.rolePermission.createMany({
                    data: dbPerms.map((p) => ({ roleId: id, permissionId: p.id })),
                });
            }
            return tx.adminRole.update({
                where: { id },
                data: { version: { increment: 1 } },
                include: this.roleInclude,
            });
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ROLE_PERMISSIONS_UPDATED',
            targetType: 'AdminRole',
            targetId: id,
            reason: dto.reason,
            changes: {
                added: afterKeys.filter((k) => !beforeKeys.includes(k)),
                removed: beforeKeys.filter((k) => !afterKeys.includes(k)),
                affectedMembers: role._count.accounts,
            },
        });
        return this.mapRole(updated);
    }
    async listRoleMembers(roleId, query) {
        const role = await this.prisma.adminRole.findUnique({ where: { id: roleId } });
        if (!role)
            throw new common_1.NotFoundException('Role not found');
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 10)));
        const skip = (page - 1) * limit;
        const where = { roleId };
        if (query.status && query.status !== 'ALL') {
            where.status = query.status;
        }
        else {
            where.status = { not: 'REVOKED' };
        }
        if (query.search?.trim()) {
            const q = query.search.trim();
            where.OR = [
                { name: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
            ];
        }
        const [items, total] = await Promise.all([
            this.prisma.adminAccount.findMany({
                where,
                include: {
                    departmentMemberships: {
                        where: { isPrimary: true },
                        include: {
                            department: { select: { id: true, name: true, code: true, status: true } },
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
            this.prisma.adminAccount.count({ where }),
        ]);
        return {
            items: items.map((m) => ({
                id: m.id,
                name: m.name,
                email: m.email,
                avatarUrl: m.avatarUrl,
                status: m.status,
                lastLoginAt: m.lastLoginAt,
                createdAt: m.createdAt,
                department: m.departmentMemberships[0]?.department ?? null,
            })),
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        };
    }
    async assignMemberToRole(actor, roleId, dto) {
        const [role, targetAdmin] = await Promise.all([
            this.prisma.adminRole.findUnique({ where: { id: roleId } }),
            this.prisma.adminAccount.findUnique({
                where: { id: dto.adminId },
                include: {
                    role: true,
                    departmentMemberships: { where: { isPrimary: true } },
                },
            }),
        ]);
        if (!role || role.archivedAt || !role.isActive) {
            throw new common_1.BadRequestException('Target role is not active or does not exist');
        }
        if (role.code === 'SUPER_ADMIN') {
            throw new common_1.ForbiddenException('Cannot assign SUPER_ADMIN via ordinary role assignment');
        }
        if (!targetAdmin || targetAdmin.status === 'REVOKED') {
            throw new common_1.NotFoundException('Target admin account not found');
        }
        if (targetAdmin.role.code === 'SUPER_ADMIN') {
            throw new common_1.ForbiddenException('Protected SUPER_ADMIN account cannot be reassigned here');
        }
        const adminDeptId = targetAdmin.departmentMemberships[0]?.departmentId ?? null;
        if (role.departmentId && adminDeptId && role.departmentId !== adminDeptId) {
            throw new common_1.BadRequestException('Cross-department role assignment is not allowed. Transfer the admin department first.');
        }
        await this.prisma.adminAccount.update({
            where: { id: targetAdmin.id },
            data: { roleId: role.id },
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ROLE_MEMBER_ASSIGNED',
            targetType: 'AdminRole',
            targetId: role.id,
            reason: dto.reason,
            changes: {
                adminId: targetAdmin.id,
                adminEmail: targetAdmin.email,
                previousRoleCode: targetAdmin.role.code,
                newRoleCode: role.code,
            },
        });
        return { assigned: true };
    }
    async getRoleActivity(roleId, query) {
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 15)));
        const skip = (page - 1) * limit;
        const where = {
            targetType: 'AdminRole',
            targetId: roleId,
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
};
exports.AdminRolesService = AdminRolesService;
exports.AdminRolesService = AdminRolesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        admin_audit_service_1.AdminAuditService])
], AdminRolesService);
