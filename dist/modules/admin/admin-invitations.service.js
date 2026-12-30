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
exports.AdminInvitationsService = void 0;
const common_1 = require("@nestjs/common");
const crypto = __importStar(require("crypto"));
const prisma_service_1 = require("../../common/prisma/prisma.service");
const admin_audit_service_1 = require("./admin-audit.service");
const admin_mail_service_1 = require("./admin-mail.service");
const admin_constants_1 = require("./admin.constants");
let AdminInvitationsService = class AdminInvitationsService {
    constructor(prisma, auditService, mailService) {
        this.prisma = prisma;
        this.auditService = auditService;
        this.mailService = mailService;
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
    async syncExpiredInvitations() {
        const now = new Date();
        const expired = await this.prisma.adminInvitation.findMany({
            where: { status: 'PENDING', expiresAt: { lt: now } },
            select: { id: true, email: true },
        });
        if (expired.length === 0)
            return;
        await this.prisma.adminInvitation.updateMany({
            where: { id: { in: expired.map((e) => e.id) }, status: 'PENDING' },
            data: { status: 'EXPIRED' },
        });
        for (const inv of expired) {
            await this.auditService.log({
                action: 'ADMIN_INVITATION_EXPIRED',
                targetType: 'AdminInvitation',
                targetId: inv.id,
                changes: { email: inv.email },
            });
        }
    }
    computeEffectiveAccess(role, department) {
        const roleKeys = (role?.rolePermissions || []).map((rp) => rp.permission.key);
        const deptAllowed = department ? new Set(department.allowedModules || []) : null;
        const effectiveKeys = deptAllowed
            ? roleKeys.filter((k) => {
                const mod = this.keyToModule.get(k);
                return Boolean(mod && deptAllowed.has(mod));
            })
            : roleKeys;
        const restrictedModules = department
            ? admin_constants_1.PLATFORM_MODULE_REGISTRY.filter((m) => m.supported && !deptAllowed.has(m.key)).map((m) => m.label)
            : [];
        return {
            effectivePermissionKeys: effectiveKeys,
            effectivePermissions: effectiveKeys.map((k) => ({
                key: k,
                label: this.keyToLabel.get(k) || k,
            })),
            restrictedModules,
        };
    }
    mapRow(inv) {
        return {
            id: inv.id,
            email: inv.email,
            name: inv.name,
            phone: inv.phone ?? null,
            departmentId: inv.departmentId ?? null,
            department: inv.department
                ? {
                    id: inv.department.id,
                    name: inv.department.name,
                    code: inv.department.code,
                    status: inv.department.status,
                }
                : null,
            roleId: inv.roleId,
            role: inv.role
                ? {
                    id: inv.role.id,
                    code: inv.role.code,
                    name: inv.role.name,
                    isActive: inv.role.isActive,
                }
                : null,
            invitedBy: inv.invitedBy
                ? { id: inv.invitedBy.id, name: inv.invitedBy.name, email: inv.invitedBy.email }
                : null,
            adminAccountId: inv.adminAccountId ?? null,
            categoryScopes: inv.categoryScopes || [],
            cityScopes: inv.cityScopes || [],
            personalMessage: inv.personalMessage ?? null,
            status: inv.status,
            validityHours: inv.validityHours,
            expiresAt: inv.expiresAt,
            acceptedAt: inv.acceptedAt ?? null,
            revokedAt: inv.revokedAt ?? null,
            revocationReason: inv.revocationReason ?? null,
            resendCount: inv.resendCount ?? 0,
            lastResentAt: inv.lastResentAt ?? null,
            emailDeliveryStatus: inv.emailDeliveryStatus,
            emailError: inv.emailError ?? null,
            createdAt: inv.createdAt,
        };
    }
    async getStats() {
        await this.syncExpiredInvitations();
        const [pending, accepted, expired, revoked] = await Promise.all([
            this.prisma.adminInvitation.count({ where: { status: 'PENDING' } }),
            this.prisma.adminInvitation.count({ where: { status: 'ACCEPTED' } }),
            this.prisma.adminInvitation.count({ where: { status: 'EXPIRED' } }),
            this.prisma.adminInvitation.count({ where: { status: 'REVOKED' } }),
        ]);
        return { pending, accepted, expired, revoked };
    }
    async listDirectory(query) {
        await this.syncExpiredInvitations();
        const page = Math.max(1, Number(query.page || 1));
        const allowedLimits = [10, 25, 50, 100];
        const reqLimit = Number(query.limit || 10);
        const limit = allowedLimits.includes(reqLimit) ? reqLimit : 10;
        const skip = (page - 1) * limit;
        const where = {};
        if (query.status && query.status !== 'ALL') {
            where.status = query.status;
        }
        if (query.departmentId === 'GLOBAL') {
            where.departmentId = null;
        }
        else if (query.departmentId && query.departmentId !== 'ALL') {
            where.departmentId = query.departmentId;
        }
        if (query.roleId && query.roleId !== 'ALL') {
            where.roleId = query.roleId;
        }
        if (query.invitedById && query.invitedById !== 'ALL') {
            where.invitedById = query.invitedById;
        }
        if (query.dateFrom || query.dateTo) {
            where.createdAt = {};
            if (query.dateFrom)
                where.createdAt.gte = new Date(query.dateFrom);
            if (query.dateTo) {
                const end = new Date(query.dateTo);
                end.setHours(23, 59, 59, 999);
                where.createdAt.lte = end;
            }
        }
        if (query.search?.trim()) {
            const q = query.search.trim();
            where.OR = [
                { name: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
            ];
        }
        const orderDir = query.sortOrder === 'asc' ? 'asc' : 'desc';
        let orderBy = { createdAt: orderDir };
        if (query.sortBy === 'name')
            orderBy = { name: orderDir };
        if (query.sortBy === 'status')
            orderBy = { status: orderDir };
        if (query.sortBy === 'expiresAt')
            orderBy = { expiresAt: orderDir };
        const [items, total] = await Promise.all([
            this.prisma.adminInvitation.findMany({
                where,
                include: {
                    department: { select: { id: true, name: true, code: true, status: true } },
                    role: { select: { id: true, code: true, name: true, isActive: true } },
                    invitedBy: { select: { id: true, name: true, email: true } },
                },
                orderBy,
                skip,
                take: limit,
            }),
            this.prisma.adminInvitation.count({ where }),
        ]);
        return {
            items: items.map((i) => this.mapRow(i)),
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        };
    }
    async previewEffectiveAccess(roleId, departmentId) {
        const role = await this.prisma.adminRole.findUnique({
            where: { id: roleId },
            include: { rolePermissions: { include: { permission: true } } },
        });
        if (!role)
            throw new common_1.NotFoundException('Role not found');
        const dept = departmentId
            ? await this.prisma.adminDepartment.findUnique({ where: { id: departmentId } })
            : null;
        return this.computeEffectiveAccess(role, dept);
    }
    async getDetails(id) {
        await this.syncExpiredInvitations();
        const inv = await this.prisma.adminInvitation.findUnique({
            where: { id },
            include: {
                department: true,
                role: {
                    include: { rolePermissions: { include: { permission: true } } },
                },
                invitedBy: { select: { id: true, name: true, email: true } },
            },
        });
        if (!inv)
            throw new common_1.NotFoundException('Invitation not found');
        const effectiveAccess = this.computeEffectiveAccess(inv.role, inv.department);
        const timeline = [
            {
                event: 'CREATED',
                label: 'Invitation created',
                timestamp: inv.createdAt,
                detail: `Invited by ${inv.invitedBy?.name || inv.invitedBy?.email || 'Super Admin'}`,
            },
        ];
        if (inv.emailDeliveryStatus === 'SENT') {
            timeline.push({
                event: 'EMAIL_SENT',
                label: 'Invitation email sent',
                timestamp: inv.createdAt,
                detail: `Delivered to ${inv.email}`,
            });
        }
        else if (inv.emailDeliveryStatus === 'FAILED') {
            timeline.push({
                event: 'EMAIL_FAILED',
                label: 'Email delivery failed',
                timestamp: inv.createdAt,
                detail: inv.emailError || 'SMTP delivery failed',
            });
        }
        if (inv.resendCount > 0 && inv.lastResentAt) {
            timeline.push({
                event: 'RESENT',
                label: `Invitation resent (${inv.resendCount}x)`,
                timestamp: inv.lastResentAt,
            });
        }
        if (inv.acceptedAt) {
            timeline.push({
                event: 'ACCEPTED',
                label: 'Invitation accepted',
                timestamp: inv.acceptedAt,
            });
        }
        if (inv.status === 'EXPIRED') {
            timeline.push({
                event: 'EXPIRED',
                label: 'Invitation expired',
                timestamp: inv.expiresAt,
            });
        }
        if (inv.revokedAt) {
            timeline.push({
                event: 'REVOKED',
                label: 'Invitation revoked',
                timestamp: inv.revokedAt,
                detail: inv.revocationReason || undefined,
            });
        }
        timeline.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
        return {
            ...this.mapRow(inv),
            effectiveAccess,
            timeline,
        };
    }
    async createInvitation(actor, dto) {
        await this.syncExpiredInvitations();
        const email = dto.email.trim().toLowerCase();
        const name = dto.name.trim();
        const validityHours = dto.validityHours || 24;
        // 1. Check existing account status
        const existingAccount = await this.prisma.adminAccount.findUnique({ where: { email } });
        if (existingAccount) {
            if (existingAccount.status === 'ACTIVE') {
                throw new common_1.ConflictException('An active admin account with this email already exists');
            }
            if (existingAccount.status === 'SUSPENDED') {
                throw new common_1.ConflictException('Cannot invite a suspended admin account');
            }
        }
        // 2. Prevent duplicate active pending invitation
        const existingPending = await this.prisma.adminInvitation.findFirst({
            where: { email, status: 'PENDING', expiresAt: { gt: new Date() } },
        });
        if (existingPending) {
            throw new common_1.ConflictException('A pending invitation already exists for this email');
        }
        // 3. Validate role & department
        const role = await this.prisma.adminRole.findUnique({ where: { id: dto.roleId } });
        if (!role || !role.isActive || role.archivedAt) {
            throw new common_1.BadRequestException('Selected role is invalid, inactive, or archived');
        }
        if (role.code === 'SUPER_ADMIN') {
            throw new common_1.ForbiddenException('Cannot invite new accounts with the protected SUPER_ADMIN role');
        }
        let department = null;
        if (dto.departmentId) {
            department = await this.prisma.adminDepartment.findUnique({
                where: { id: dto.departmentId },
            });
            if (!department || department.status !== 'ACTIVE') {
                throw new common_1.BadRequestException('Selected department is invalid, inactive, or archived');
            }
            if (role.departmentId && role.departmentId !== department.id) {
                throw new common_1.BadRequestException('Selected role is not compatible with the selected department');
            }
        }
        else if (role.departmentId) {
            throw new common_1.BadRequestException('Selected role requires its assigned department');
        }
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const expiresAt = new Date(Date.now() + validityHours * 60 * 60 * 1000);
        const catScopes = (dto.categoryScopes || []).map((s) => s.trim().toLowerCase()).filter(Boolean);
        const cityScopes = (dto.cityScopes || []).map((s) => s.trim().toLowerCase()).filter(Boolean);
        const { invitation } = await this.prisma.$transaction(async (tx) => {
            let accountId = existingAccount?.id;
            if (existingAccount) {
                await tx.adminAccount.update({
                    where: { id: existingAccount.id },
                    data: {
                        name,
                        phone: dto.phone?.trim() || null,
                        roleId: role.id,
                        status: 'INVITED',
                        invitedById: actor.id,
                        inviteTokenHash: tokenHash,
                        inviteExpiresAt: expiresAt,
                    },
                });
                await tx.adminDepartmentMembership.deleteMany({
                    where: { adminId: existingAccount.id, isPrimary: true },
                });
                if (department) {
                    await tx.adminDepartmentMembership.upsert({
                        where: { departmentId_adminId: { departmentId: department.id, adminId: existingAccount.id } },
                        update: { isPrimary: true },
                        create: { departmentId: department.id, adminId: existingAccount.id, isPrimary: true },
                    });
                }
                await tx.adminScope.deleteMany({ where: { adminId: existingAccount.id } });
                if (catScopes.length || cityScopes.length) {
                    await tx.adminScope.createMany({
                        data: [
                            ...catScopes.map((v) => ({ adminId: existingAccount.id, scopeType: 'CATEGORY', scopeValue: v })),
                            ...cityScopes.map((v) => ({ adminId: existingAccount.id, scopeType: 'CITY', scopeValue: v })),
                        ],
                    });
                }
            }
            else {
                const createdAcct = await tx.adminAccount.create({
                    data: {
                        email,
                        name,
                        phone: dto.phone?.trim() || null,
                        roleId: role.id,
                        status: 'INVITED',
                        invitedById: actor.id,
                        inviteTokenHash: tokenHash,
                        inviteExpiresAt: expiresAt,
                        ...(department
                            ? { departmentMemberships: { create: { departmentId: department.id, isPrimary: true } } }
                            : {}),
                        ...(catScopes.length || cityScopes.length
                            ? {
                                scopes: {
                                    create: [
                                        ...catScopes.map((v) => ({ scopeType: 'CATEGORY', scopeValue: v })),
                                        ...cityScopes.map((v) => ({ scopeType: 'CITY', scopeValue: v })),
                                    ],
                                },
                            }
                            : {}),
                    },
                });
                accountId = createdAcct.id;
            }
            const inv = await tx.adminInvitation.create({
                data: {
                    email,
                    name,
                    phone: dto.phone?.trim() || null,
                    departmentId: department?.id || null,
                    roleId: role.id,
                    categoryScopes: catScopes,
                    cityScopes: cityScopes,
                    personalMessage: dto.personalMessage?.trim() || null,
                    invitedById: actor.id,
                    adminAccountId: accountId,
                    tokenHash,
                    status: 'PENDING',
                    validityHours,
                    expiresAt,
                    emailDeliveryStatus: 'NOT_CONFIGURED',
                },
                include: {
                    department: { select: { id: true, name: true, code: true, status: true } },
                    role: { select: { id: true, code: true, name: true, isActive: true } },
                    invitedBy: { select: { id: true, name: true, email: true } },
                },
            });
            return { invitation: inv };
        });
        const portalUrl = this.mailService.getPortalBaseUrl();
        const acceptUrl = `${portalUrl}/admin/accept-invite?token=${rawToken}`;
        const mailResult = await this.mailService.sendInvitationEmail({
            toEmail: email,
            inviteeName: name,
            inviterName: actor.name,
            inviterEmail: actor.email,
            departmentName: department?.name || 'Global Platform',
            roleName: role.name,
            acceptUrl,
            expiresAt,
            personalMessage: dto.personalMessage?.trim() || null,
        });
        const updatedInv = await this.prisma.adminInvitation.update({
            where: { id: invitation.id },
            data: {
                emailDeliveryStatus: mailResult.status,
                emailError: mailResult.status === 'FAILED' ? mailResult.error : null,
            },
            include: {
                department: { select: { id: true, name: true, code: true, status: true } },
                role: { select: { id: true, code: true, name: true, isActive: true } },
                invitedBy: { select: { id: true, name: true, email: true } },
            },
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ADMIN_INVITATION_CREATED',
            targetType: 'AdminInvitation',
            targetId: updatedInv.id,
            changes: {
                email,
                roleCode: role.code,
                departmentId: department?.id || null,
                validityHours,
                emailDeliveryStatus: mailResult.status,
            },
        });
        if (mailResult.status === 'FAILED') {
            await this.auditService.log({
                actorId: actor.id,
                actorEmail: actor.email,
                actorRole: actor.roleCode,
                action: 'ADMIN_INVITATION_EMAIL_FAILED',
                targetType: 'AdminInvitation',
                targetId: updatedInv.id,
                reason: mailResult.error,
            });
        }
        return {
            invitation: this.mapRow(updatedInv),
            inviteToken: rawToken,
            acceptUrl,
            smtpConfigured: this.mailService.isSmtpConfigured(),
        };
    }
    async resendInvitation(actor, id, dto) {
        await this.syncExpiredInvitations();
        const inv = await this.prisma.adminInvitation.findUnique({
            where: { id },
            include: { department: true, role: true },
        });
        if (!inv)
            throw new common_1.NotFoundException('Invitation not found');
        if (inv.status === 'ACCEPTED' || inv.status === 'REVOKED') {
            throw new common_1.BadRequestException(`Cannot resend an invitation that is ${inv.status.toLowerCase()}`);
        }
        // Server-side resend cooldown (60 seconds)
        if (inv.lastResentAt && Date.now() - inv.lastResentAt.getTime() < 60 * 1000) {
            throw new common_1.HttpException('Please wait at least 60 seconds before resending this invitation', common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        if (!inv.role.isActive || inv.role.archivedAt) {
            throw new common_1.BadRequestException('Assigned role is inactive or archived');
        }
        if (inv.department && inv.department.status !== 'ACTIVE') {
            throw new common_1.BadRequestException('Assigned department is not active');
        }
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const validityHours = dto.validityHours || inv.validityHours || 24;
        const expiresAt = new Date(Date.now() + validityHours * 60 * 60 * 1000);
        const now = new Date();
        await this.prisma.$transaction(async (tx) => {
            if (inv.adminAccountId) {
                await tx.adminAccount.update({
                    where: { id: inv.adminAccountId },
                    data: { inviteTokenHash: tokenHash, inviteExpiresAt: expiresAt, status: 'INVITED' },
                });
            }
            await tx.adminInvitation.update({
                where: { id },
                data: {
                    tokenHash,
                    status: 'PENDING',
                    validityHours,
                    expiresAt,
                    resendCount: { increment: 1 },
                    lastResentAt: now,
                },
            });
        });
        const portalUrl = this.mailService.getPortalBaseUrl();
        const acceptUrl = `${portalUrl}/admin/accept-invite?token=${rawToken}`;
        const mailResult = await this.mailService.sendInvitationEmail({
            toEmail: inv.email,
            inviteeName: inv.name,
            inviterName: actor.name,
            inviterEmail: actor.email,
            departmentName: inv.department?.name || 'Global Platform',
            roleName: inv.role.name,
            acceptUrl,
            expiresAt,
            personalMessage: inv.personalMessage,
        });
        const updated = await this.prisma.adminInvitation.update({
            where: { id },
            data: {
                emailDeliveryStatus: mailResult.status,
                emailError: mailResult.status === 'FAILED' ? mailResult.error : null,
            },
            include: {
                department: { select: { id: true, name: true, code: true, status: true } },
                role: { select: { id: true, code: true, name: true, isActive: true } },
                invitedBy: { select: { id: true, name: true, email: true } },
            },
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ADMIN_INVITATION_RESENT',
            targetType: 'AdminInvitation',
            targetId: id,
            changes: { email: inv.email, resendCount: updated.resendCount, emailDeliveryStatus: mailResult.status },
        });
        return {
            invitation: this.mapRow(updated),
            inviteToken: rawToken,
            acceptUrl,
            smtpConfigured: this.mailService.isSmtpConfigured(),
        };
    }
    async revokeInvitation(actor, id, reason) {
        await this.syncExpiredInvitations();
        const inv = await this.prisma.adminInvitation.findUnique({ where: { id } });
        if (!inv)
            throw new common_1.NotFoundException('Invitation not found');
        if (inv.status !== 'PENDING') {
            throw new common_1.BadRequestException(`Only pending invitations can be revoked (current: ${inv.status})`);
        }
        const now = new Date();
        await this.prisma.$transaction(async (tx) => {
            await tx.adminInvitation.update({
                where: { id },
                data: {
                    status: 'REVOKED',
                    revokedAt: now,
                    revokedById: actor.id,
                    revocationReason: reason.trim(),
                },
            });
            if (inv.adminAccountId) {
                await tx.adminAccount.updateMany({
                    where: { id: inv.adminAccountId, status: 'INVITED' },
                    data: {
                        status: 'REVOKED',
                        inviteTokenHash: null,
                        inviteExpiresAt: null,
                    },
                });
            }
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ADMIN_INVITATION_REVOKED',
            targetType: 'AdminInvitation',
            targetId: id,
            reason: reason.trim(),
            changes: { email: inv.email },
        });
        return { revoked: true };
    }
};
exports.AdminInvitationsService = AdminInvitationsService;
exports.AdminInvitationsService = AdminInvitationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        admin_audit_service_1.AdminAuditService,
        admin_mail_service_1.AdminMailService])
], AdminInvitationsService);
