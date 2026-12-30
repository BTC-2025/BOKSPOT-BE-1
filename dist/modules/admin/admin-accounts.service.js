"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminAccountsService = void 0;
const common_1 = require("@nestjs/common");
const crypto = __importStar(require("crypto"));
const prisma_service_1 = require("../../common/prisma/prisma.service");
const admin_audit_service_1 = require("./admin-audit.service");
const admin_constants_1 = require("./admin.constants");
let AdminAccountsService = class AdminAccountsService {
    constructor(prisma, auditService) {
        this.prisma = prisma;
        this.auditService = auditService;
        this.keyToModule = new Map();
        this.keyToLabel = new Map();
        for (const mod of admin_constants_1.PLATFORM_MODULE_REGISTRY) {
            for (const act of mod.actions) {
                if (act.supported && act.key) {
                    this.keyToModule.set(act.key, mod.key);
                    this.keyToLabel.set(act.key, `${mod.label}: ${act.label}`);
                }
            }
        }
    }
    computeEffectiveAccess(account) {
        const isSuper = account.role?.code === 'SUPER_ADMIN';
        const membership = account.departmentMemberships?.[0] ?? null;
        const dept = membership?.department ?? null;
        const accountActive = account.status === 'ACTIVE';
        const roleActive = Boolean(account.role?.isActive && !account.role?.archivedAt);
        const deptActive = !dept || dept.status === 'ACTIVE';
        const roleKeys = (account.role?.rolePermissions || []).map((rp) => rp.permission.key);
        if (isSuper) {
            return {
                isProtectedSuperAdmin: true,
                accountActive,
                roleActive,
                departmentActive: true,
                departmentAllowedModules: admin_constants_1.PLATFORM_MODULE_REGISTRY.filter((m) => m.supported).map((m) => m.key),
                restrictedModules: [],
                effectivePermissionKeys: accountActive ? roleKeys : [],
                effectivePermissions: accountActive
                    ? roleKeys.map((k) => ({ key: k, label: this.keyToLabel.get(k) || k }))
                    : [],
            };
        }
        const deptAllowed = dept ? new Set(dept.allowedModules || []) : null;
        const restrictedModules = dept
            ? admin_constants_1.PLATFORM_MODULE_REGISTRY.filter((m) => m.supported && !deptAllowed.has(m.key)).map((m) => m.label)
            : [];
        const effectiveKeys = accountActive && roleActive && deptActive
            ? roleKeys.filter((k) => {
                if (!deptAllowed)
                    return true;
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
    mapDirectoryItem(a) {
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
                .filter((s) => s.scopeType === 'CATEGORY')
                .map((s) => s.scopeValue),
            cityScopes: (a.scopes || [])
                .filter((s) => s.scopeType === 'CITY')
                .map((s) => s.scopeValue),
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
    async listDirectory(query) {
        const page = Math.max(1, Number(query.page || 1));
        const allowedLimits = [10, 25, 50, 100];
        const reqLimit = Number(query.limit || 10);
        const limit = allowedLimits.includes(reqLimit) ? reqLimit : 10;
        const skip = (page - 1) * limit;
        const where = {};
        if (query.status && query.status !== 'ALL') {
            where.status = query.status;
        }
        else {
            where.status = { not: 'REVOKED' };
        }
        if (query.roleCode && query.roleCode !== 'ALL') {
            where.role = { code: query.roleCode };
        }
        if (query.departmentId === 'GLOBAL') {
            where.departmentMemberships = { none: { isPrimary: true } };
        }
        else if (query.departmentId && query.departmentId !== 'ALL') {
            where.departmentMemberships = {
                some: { isPrimary: true, departmentId: query.departmentId },
            };
        }
        if (query.mfa === 'ENABLED')
            where.mfaEnabled = true;
        if (query.mfa === 'DISABLED')
            where.mfaEnabled = false;
        if (query.lastLogin === 'NEVER') {
            where.lastLoginAt = null;
        }
        else if (query.lastLogin === '7D') {
            where.lastLoginAt = { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
        }
        else if (query.lastLogin === '30D') {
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
        let orderBy = { createdAt: orderDir };
        if (query.sortBy === 'name')
            orderBy = { name: orderDir };
        if (query.sortBy === 'status')
            orderBy = { status: orderDir };
        if (query.sortBy === 'lastLoginAt')
            orderBy = { lastLoginAt: orderDir };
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
    async getAccountDetails(id) {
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
        if (!account)
            throw new common_1.NotFoundException('Admin account not found');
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
    async updateAccount(actor, id, dto) {
        const existing = await this.prisma.adminAccount.findUnique({
            where: { id },
            include: {
                role: true,
                departmentMemberships: { where: { isPrimary: true } },
            },
        });
        if (!existing)
            throw new common_1.NotFoundException('Admin account not found');
        if (existing.status === 'REVOKED') {
            throw new common_1.BadRequestException('Revoked admin accounts cannot be edited');
        }
        const isTargetSuper = existing.role.code === 'SUPER_ADMIN';
        const currentDeptId = existing.departmentMemberships[0]?.departmentId ?? null;
        if (isTargetSuper) {
            if (dto.departmentId !== undefined && dto.departmentId !== null) {
                throw new common_1.ForbiddenException('Protected SUPER_ADMIN account cannot be restricted to a department');
            }
            if (dto.roleId && dto.roleId !== existing.roleId) {
                throw new common_1.ForbiddenException('Protected SUPER_ADMIN account role cannot be downgraded');
            }
        }
        let nextRole = existing.role;
        if (dto.roleId && dto.roleId !== existing.roleId) {
            if (actor.id === id) {
                throw new common_1.ForbiddenException('Self-demotion or self role change is not permitted');
            }
            const candidate = await this.prisma.adminRole.findUnique({ where: { id: dto.roleId } });
            if (!candidate || !candidate.isActive || candidate.archivedAt) {
                throw new common_1.BadRequestException('Selected role is invalid, inactive, or archived');
            }
            if (candidate.code === 'SUPER_ADMIN') {
                throw new common_1.ForbiddenException('Cannot assign SUPER_ADMIN via ordinary account update');
            }
            nextRole = candidate;
        }
        let nextDeptId = currentDeptId;
        if (dto.departmentId !== undefined && dto.departmentId !== currentDeptId) {
            if (dto.departmentId === null) {
                nextDeptId = null;
            }
            else {
                const dept = await this.prisma.adminDepartment.findUnique({
                    where: { id: dto.departmentId },
                });
                if (!dept || dept.status !== 'ACTIVE') {
                    throw new common_1.BadRequestException('Target department must exist and be ACTIVE');
                }
                nextDeptId = dept.id;
            }
        }
        // Check role <-> department compatibility
        if (nextRole.departmentId && nextDeptId !== nextRole.departmentId) {
            throw new common_1.BadRequestException('Selected role is scoped to a different department. Select a compatible role for the chosen department.');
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
    async listAccountSessions(id) {
        const account = await this.prisma.adminAccount.findUnique({ where: { id } });
        if (!account)
            throw new common_1.NotFoundException('Admin account not found');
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
    async revokeAccountSession(actor, adminId, sessionId) {
        const session = await this.prisma.adminSession.findFirst({
            where: { id: sessionId, adminId },
        });
        if (!session)
            throw new common_1.NotFoundException('Session not found');
        if (session.revokedAt)
            return { revoked: true, sessionId };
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
    async getAccountActivity(id, query) {
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 15)));
        const skip = (page - 1) * limit;
        const where = {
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
    async resendInvite(actor, id) {
        const target = await this.prisma.adminAccount.findUnique({
            where: { id },
            include: { role: true },
        });
        if (!target)
            throw new common_1.NotFoundException('Admin account not found');
        if (target.status !== 'INVITED') {
            throw new common_1.BadRequestException('Only pending INVITED accounts can resend invitations');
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
    async revokeInvite(actor, id, reason) {
        const target = await this.prisma.adminAccount.findUnique({ where: { id } });
        if (!target)
            throw new common_1.NotFoundException('Admin account not found');
        if (target.status !== 'INVITED') {
            throw new common_1.BadRequestException('Only pending INVITED accounts can have invitations revoked');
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
};
exports.AdminAccountsService = AdminAccountsService;
exports.AdminAccountsService = AdminAccountsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        admin_audit_service_1.AdminAuditService])
], AdminAccountsService);
