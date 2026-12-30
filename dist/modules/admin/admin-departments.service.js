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
exports.AdminDepartmentsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const admin_constants_1 = require("./admin.constants");
const admin_audit_service_1 = require("./admin-audit.service");
const VALID_MODULE_KEYS = new Set(admin_constants_1.PLATFORM_MODULE_REGISTRY.filter((m) => m.supported).map((m) => m.key));
let AdminDepartmentsService = class AdminDepartmentsService {
    constructor(prisma, auditService) {
        this.prisma = prisma;
        this.auditService = auditService;
    }
    sanitizeModules(modules) {
        if (!modules)
            return [];
        return Array.from(new Set(modules
            .map((m) => m.trim().toLowerCase())
            .filter((m) => VALID_MODULE_KEYS.has(m))));
    }
    async getAvailableModules() {
        return admin_constants_1.PLATFORM_MODULE_REGISTRY.map((mod) => ({
            key: mod.key,
            label: mod.label,
            supported: mod.supported,
            superAdminOnly: Boolean(mod.superAdminOnly),
            permissions: mod.actions.filter((a) => a.supported && a.key).map((a) => a.key),
        }));
    }
    async getStats() {
        const [totalDepartments, activeDepartments, totalMembers, unassignedManagers] = await Promise.all([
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
    async listDepartments(query) {
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 20)));
        const skip = (page - 1) * limit;
        const where = {};
        if (query.status && query.status !== 'ALL') {
            where.status = query.status;
        }
        else {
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
    async getDepartmentById(id) {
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
        if (!dept)
            throw new common_1.NotFoundException('Department not found');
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
    async validateManagerEligibility(managerId) {
        const candidate = await this.prisma.adminAccount.findUnique({
            where: { id: managerId },
            include: { role: true },
        });
        if (!candidate) {
            throw new common_1.NotFoundException('Selected manager account not found');
        }
        if (candidate.status !== 'ACTIVE') {
            throw new common_1.BadRequestException(`Cannot assign ${candidate.status.toLowerCase()} account as department manager`);
        }
        return candidate;
    }
    async createDepartment(actor, dto) {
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
            throw new common_1.ConflictException('A department with this name or code already exists');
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
    async updateDepartment(actor, id, dto) {
        const existing = await this.prisma.adminDepartment.findUnique({ where: { id } });
        if (!existing)
            throw new common_1.NotFoundException('Department not found');
        if (existing.status === 'ARCHIVED') {
            throw new common_1.BadRequestException('Archived departments cannot be edited');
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
                throw new common_1.ConflictException('Another department with this name or code already exists');
            }
        }
        const data = {
            name: nextName,
            code: nextCode,
        };
        if (dto.description !== undefined)
            data.description = dto.description?.trim() || null;
        if (dto.icon !== undefined)
            data.icon = dto.icon?.trim() || 'building';
        if (dto.status !== undefined)
            data.status = dto.status;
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
    async archiveDepartment(actor, id, reason) {
        const existing = await this.prisma.adminDepartment.findUnique({
            where: { id },
            include: { _count: { select: { memberships: true } } },
        });
        if (!existing)
            throw new common_1.NotFoundException('Department not found');
        if (existing.status === 'ARCHIVED') {
            throw new common_1.BadRequestException('Department is already archived');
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
    async assignManager(actor, id, dto) {
        const dept = await this.prisma.adminDepartment.findUnique({ where: { id } });
        if (!dept)
            throw new common_1.NotFoundException('Department not found');
        if (dept.status === 'ARCHIVED') {
            throw new common_1.BadRequestException('Cannot modify manager of an archived department');
        }
        let managerEmail = null;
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
    async updateModules(actor, id, dto) {
        const dept = await this.prisma.adminDepartment.findUnique({ where: { id } });
        if (!dept)
            throw new common_1.NotFoundException('Department not found');
        if (dept.status === 'ARCHIVED') {
            throw new common_1.BadRequestException('Cannot modify modules of an archived department');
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
    async listMembers(departmentId, query) {
        const dept = await this.prisma.adminDepartment.findUnique({ where: { id: departmentId } });
        if (!dept)
            throw new common_1.NotFoundException('Department not found');
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 10)));
        const skip = (page - 1) * limit;
        const adminWhere = {};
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
        const where = {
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
                const effectiveCount = m.admin.role.code === 'SUPER_ADMIN'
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
    async addMember(actor, departmentId, dto) {
        const dept = await this.prisma.adminDepartment.findUnique({ where: { id: departmentId } });
        if (!dept)
            throw new common_1.NotFoundException('Department not found');
        if (dept.status === 'ARCHIVED') {
            throw new common_1.BadRequestException('Cannot add members to an archived department');
        }
        const admin = await this.prisma.adminAccount.findUnique({
            where: { id: dto.adminId },
            include: { role: true },
        });
        if (!admin)
            throw new common_1.NotFoundException('Admin account not found');
        if (admin.status === 'REVOKED') {
            throw new common_1.BadRequestException('Cannot add a revoked admin account');
        }
        const existingInDept = await this.prisma.adminDepartmentMembership.findUnique({
            where: { departmentId_adminId: { departmentId, adminId: dto.adminId } },
        });
        if (existingInDept) {
            throw new common_1.ConflictException('Admin is already a member of this department');
        }
        const existingOther = await this.prisma.adminDepartmentMembership.findFirst({
            where: { adminId: dto.adminId, isPrimary: true },
            include: { department: { select: { name: true } } },
        });
        if (existingOther) {
            throw new common_1.ConflictException(`Admin currently belongs to "${existingOther.department.name}". Transfer them instead.`);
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
    async updateMemberRole(actor, departmentId, adminId, dto) {
        const membership = await this.prisma.adminDepartmentMembership.findUnique({
            where: { departmentId_adminId: { departmentId, adminId } },
            include: { admin: { include: { role: true } } },
        });
        if (!membership)
            throw new common_1.NotFoundException('Department member not found');
        if (membership.admin.role.code === 'SUPER_ADMIN') {
            throw new common_1.BadRequestException('Cannot modify role of a SUPER_ADMIN account');
        }
        const nextRoleCode = dto.roleCode.trim().toUpperCase();
        if (nextRoleCode === 'SUPER_ADMIN') {
            throw new common_1.BadRequestException('Cannot escalate department member to SUPER_ADMIN');
        }
        const nextRole = await this.prisma.adminRole.findUnique({ where: { code: nextRoleCode } });
        if (!nextRole || !nextRole.isActive) {
            throw new common_1.NotFoundException('Target admin role not found or inactive');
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
    async transferMember(actor, departmentId, adminId, dto) {
        if (departmentId === dto.targetDepartmentId) {
            throw new common_1.BadRequestException('Source and target departments must be different');
        }
        const [sourceDept, targetDept, membership] = await Promise.all([
            this.prisma.adminDepartment.findUnique({ where: { id: departmentId } }),
            this.prisma.adminDepartment.findUnique({ where: { id: dto.targetDepartmentId } }),
            this.prisma.adminDepartmentMembership.findUnique({
                where: { departmentId_adminId: { departmentId, adminId } },
                include: { admin: { select: { email: true } } },
            }),
        ]);
        if (!sourceDept)
            throw new common_1.NotFoundException('Source department not found');
        if (!targetDept || targetDept.status === 'ARCHIVED') {
            throw new common_1.NotFoundException('Target department not found or archived');
        }
        if (!membership)
            throw new common_1.NotFoundException('Member not found in source department');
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
    async removeMember(actor, departmentId, adminId, reason) {
        const [dept, membership] = await Promise.all([
            this.prisma.adminDepartment.findUnique({ where: { id: departmentId } }),
            this.prisma.adminDepartmentMembership.findUnique({
                where: { departmentId_adminId: { departmentId, adminId } },
                include: { admin: { select: { email: true } } },
            }),
        ]);
        if (!dept)
            throw new common_1.NotFoundException('Department not found');
        if (!membership)
            throw new common_1.NotFoundException('Department member not found');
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
    async getDepartmentRoles(departmentId) {
        const dept = await this.prisma.adminDepartment.findUnique({ where: { id: departmentId } });
        if (!dept)
            throw new common_1.NotFoundException('Department not found');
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
        const countByRole = new Map();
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
    async getDepartmentActivity(departmentId, query) {
        const dept = await this.prisma.adminDepartment.findUnique({ where: { id: departmentId } });
        if (!dept)
            throw new common_1.NotFoundException('Department not found');
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 15)));
        const skip = (page - 1) * limit;
        const where = {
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
};
exports.AdminDepartmentsService = AdminDepartmentsService;
exports.AdminDepartmentsService = AdminDepartmentsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        admin_audit_service_1.AdminAuditService])
], AdminDepartmentsService);
