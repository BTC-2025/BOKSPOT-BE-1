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
exports.AdminAccessService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const admin_access_evaluator_1 = require("./admin-access.evaluator");
const admin_audit_service_1 = require("./admin-audit.service");
const admin_constants_1 = require("./admin.constants");
let AdminAccessService = class AdminAccessService {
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
    computeRolePermissionsForAccount(account) {
        const isSuper = account.role?.code === 'SUPER_ADMIN';
        const roleKeys = (account.role?.rolePermissions || []).map((rp) => rp.permission.key);
        if (isSuper)
            return roleKeys;
        const dept = account.departmentMemberships?.[0]?.department ?? null;
        if (!dept)
            return roleKeys;
        if (dept.status !== 'ACTIVE')
            return [];
        const allowed = new Set(dept.allowedModules || []);
        return roleKeys.filter((k) => {
            const mod = this.keyToModule.get(k);
            return Boolean(mod && allowed.has(mod));
        });
    }
    buildSummarySentence(params) {
        if (params.isSuper) {
            return 'Protected Super Admin retains unrestricted platform-wide access across all cities, categories, and businesses.';
        }
        if (!params.isOperational) {
            return `Operational access is currently ${params.accessStatus.toLowerCase()} (no active operational permissions).`;
        }
        if (params.permissionCount === 0) {
            return `${params.roleName} currently has zero effective module permissions.`;
        }
        const cityText = params.cityMode === 'ALL'
            ? 'all cities'
            : params.cityMode === 'NONE' || params.cities.length === 0
                ? 'no cities'
                : params.cities.map((c) => c.charAt(0).toUpperCase() + c.slice(1)).join(', ');
        const catText = params.categoryMode === 'ALL'
            ? 'all eligible categories'
            : params.categoryMode === 'NONE' || params.categories.length === 0
                ? 'no categories'
                : params.categories.join(', ');
        const bizText = params.businessMode === 'ALL'
            ? 'all eligible businesses'
            : params.businessMode === 'NONE' || params.businessCount === 0
                ? 'no businesses'
                : `${params.businessCount} selected business${params.businessCount === 1 ? '' : 'es'}`;
        return `This ${params.roleName} can perform ${params.permissionCount} permitted action(s) for ${catText} across ${cityText} (${bizText}).`;
    }
    async getDirectory(query) {
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 12)));
        const skip = (page - 1) * limit;
        const where = {};
        if (query.status && query.status !== 'ALL') {
            where.status = query.status;
        }
        else {
            where.status = { not: 'REVOKED' };
        }
        if (query.roleId && query.roleId !== 'ALL') {
            where.roleId = query.roleId;
        }
        if (query.departmentId === 'GLOBAL') {
            where.departmentMemberships = { none: { isPrimary: true } };
        }
        else if (query.departmentId && query.departmentId !== 'ALL') {
            where.departmentMemberships = { some: { isPrimary: true, departmentId: query.departmentId } };
        }
        if (query.search?.trim()) {
            const q = query.search.trim();
            where.OR = [
                { name: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
                { role: { name: { contains: q, mode: 'insensitive' } } },
            ];
        }
        const [items, total] = await Promise.all([
            this.prisma.adminAccount.findMany({
                where,
                include: {
                    role: { select: { id: true, code: true, name: true } },
                    departmentMemberships: {
                        where: { isPrimary: true },
                        include: { department: { select: { id: true, name: true } } },
                    },
                },
                orderBy: [{ createdAt: 'desc' }],
                skip,
                take: limit,
            }),
            this.prisma.adminAccount.count({ where }),
        ]);
        return {
            items: items.map((a) => ({
                id: a.id,
                name: a.name,
                email: a.email,
                avatarUrl: a.avatarUrl ?? null,
                status: a.status,
                role: a.role,
                department: a.departmentMemberships[0]?.department ?? null,
            })),
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        };
    }
    async getEmployeeAccess(adminId) {
        const account = await this.prisma.adminAccount.findUnique({
            where: { id: adminId },
            include: {
                role: {
                    include: { rolePermissions: { include: { permission: true } } },
                },
                scopes: true,
                accessConfig: true,
                departmentMemberships: {
                    where: { isPrimary: true },
                    include: { department: true },
                },
            },
        });
        if (!account)
            throw new common_1.NotFoundException('Admin account not found');
        const evaluated = (0, admin_access_evaluator_1.evaluateAccountAccessScope)(account);
        const permKeys = evaluated.isOperational ? this.computeRolePermissionsForAccount(account) : [];
        const dept = account.departmentMemberships[0]?.department ?? null;
        const selectedBusinesses = evaluated.businessScopes.length > 0
            ? await this.prisma.merchant.findMany({
                where: { id: { in: evaluated.businessScopes } },
                select: {
                    id: true,
                    name: true,
                    city: true,
                    bookingType: { select: { slug: true, name: true } },
                },
            })
            : [];
        const summarySentence = this.buildSummarySentence({
            roleName: account.role.name,
            isSuper: account.role.code === 'SUPER_ADMIN',
            isOperational: evaluated.isOperational,
            accessStatus: evaluated.accessStatus,
            cityMode: evaluated.cityMode,
            cities: evaluated.cityScopes,
            categoryMode: evaluated.categoryMode,
            categories: evaluated.categoryScopes,
            businessMode: evaluated.businessMode,
            businessCount: selectedBusinesses.length,
            permissionCount: permKeys.length,
        });
        return {
            admin: {
                id: account.id,
                name: account.name,
                email: account.email,
                avatarUrl: account.avatarUrl ?? null,
                status: account.status,
                role: {
                    id: account.role.id,
                    code: account.role.code,
                    name: account.role.name,
                    isActive: account.role.isActive,
                },
                department: dept
                    ? {
                        id: dept.id,
                        name: dept.name,
                        code: dept.code,
                        status: dept.status,
                        allowedModules: dept.allowedModules || [],
                    }
                    : null,
            },
            isProtectedSuperAdmin: account.role.code === 'SUPER_ADMIN',
            config: {
                cityMode: evaluated.cityMode,
                cities: evaluated.cityScopes,
                categoryMode: evaluated.categoryMode,
                categories: evaluated.categoryScopes,
                businessMode: evaluated.businessMode,
                businessIds: evaluated.businessScopes,
                selectedBusinesses,
                validityType: evaluated.validityType,
                validFrom: evaluated.validFrom,
                validUntil: evaluated.validUntil,
                isRevoked: evaluated.isRevoked,
                accessStatus: evaluated.accessStatus,
                isOperational: evaluated.isOperational,
                version: account.accessConfig?.version ?? 1,
                updatedAt: account.accessConfig?.updatedAt ?? null,
                updatedByEmail: account.accessConfig?.updatedByEmail ?? null,
            },
            effectivePermissions: permKeys.map((k) => ({
                key: k,
                label: this.keyToLabel.get(k) || k,
            })),
            summarySentence,
        };
    }
    async getEligibleCities() {
        const [merchantCities, serviceCities] = await Promise.all([
            this.prisma.merchant.findMany({
                where: { deletedAt: null, isActive: true },
                select: { city: true },
                distinct: ['city'],
            }),
            this.prisma.service.findMany({
                where: { deletedAt: null, isActive: true, city: { not: null } },
                select: { city: true },
                distinct: ['city'],
            }),
        ]);
        const set = new Set();
        for (const m of merchantCities) {
            if (m.city?.trim())
                set.add(m.city.trim());
        }
        for (const s of serviceCities) {
            if (s.city?.trim())
                set.add(s.city.trim());
        }
        return Array.from(set)
            .sort((a, b) => a.localeCompare(b))
            .map((city) => ({
            value: city.toLowerCase(),
            label: city,
        }));
    }
    async getEligibleCategories() {
        const [bookingTypes, serviceCategories] = await Promise.all([
            this.prisma.bookingType.findMany({
                where: { isActive: true },
                orderBy: { name: 'asc' },
                select: { id: true, slug: true, name: true },
            }),
            this.prisma.serviceCategory.findMany({
                where: { isActive: true },
                orderBy: { name: 'asc' },
                select: { id: true, slug: true, name: true, bookingTypeId: true },
            }),
        ]);
        const groups = bookingTypes.map((bt) => ({
            id: bt.id,
            slug: bt.slug.toLowerCase(),
            name: bt.name,
            subcategories: serviceCategories
                .filter((sc) => sc.bookingTypeId === bt.id)
                .map((sc) => ({
                id: sc.id,
                slug: sc.slug.toLowerCase(),
                name: sc.name,
            })),
        }));
        return { groups };
    }
    async getEligibleBusinesses(query) {
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 10)));
        const skip = (page - 1) * limit;
        const where = { deletedAt: null, isActive: true };
        if (query.cities && query.cities.length > 0) {
            where.city = { in: query.cities, mode: 'insensitive' };
        }
        if (query.categories && query.categories.length > 0) {
            where.OR = [
                { bookingType: { slug: { in: query.categories } } },
                { services: { some: { category: { slug: { in: query.categories } } } } },
            ];
        }
        if (query.search?.trim()) {
            const q = query.search.trim();
            const searchCond = [{ name: { contains: q, mode: 'insensitive' } }];
            if (/^[0-9a-f-]{36}$/i.test(q)) {
                searchCond.push({ id: q });
            }
            where.AND = [...(where.AND || []), { OR: searchCond }];
        }
        const [items, total] = await Promise.all([
            this.prisma.merchant.findMany({
                where,
                select: {
                    id: true,
                    name: true,
                    city: true,
                    isVerified: true,
                    bookingType: { select: { slug: true, name: true } },
                },
                orderBy: { name: 'asc' },
                skip,
                take: limit,
            }),
            this.prisma.merchant.count({ where }),
        ]);
        return {
            items,
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        };
    }
    async updateEmployeeAccess(actor, adminId, dto) {
        const account = await this.prisma.adminAccount.findUnique({
            where: { id: adminId },
            include: {
                role: { include: { rolePermissions: { include: { permission: true } } } },
                scopes: true,
                accessConfig: true,
                departmentMemberships: {
                    where: { isPrimary: true },
                    include: { department: true },
                },
            },
        });
        if (!account)
            throw new common_1.NotFoundException('Admin account not found');
        if (account.role.code === 'SUPER_ADMIN') {
            throw new common_1.ForbiddenException('Protected SUPER_ADMIN account cannot be scope-restricted');
        }
        if (actor.id === adminId) {
            throw new common_1.ForbiddenException('Cannot modify your own access restrictions');
        }
        const currentVersion = account.accessConfig?.version ?? 1;
        if (dto.expectedVersion !== undefined && dto.expectedVersion !== currentVersion) {
            throw new common_1.ConflictException('Access settings were updated by another administrator. Please refresh and try again.');
        }
        let validFrom = null;
        let validUntil = null;
        if (dto.validityType !== 'NO_EXPIRY') {
            if (!dto.validUntil) {
                throw new common_1.BadRequestException('Expiration date/time is required for temporary or custom access');
            }
            validUntil = new Date(dto.validUntil);
            validFrom = dto.validFrom ? new Date(dto.validFrom) : new Date();
            if (isNaN(validUntil.getTime()) || isNaN(validFrom.getTime())) {
                throw new common_1.BadRequestException('Invalid access validity dates');
            }
            if (validFrom >= validUntil) {
                throw new common_1.BadRequestException('Access start date must be earlier than expiration date');
            }
        }
        const cities = dto.cityMode === 'SELECTED'
            ? Array.from(new Set(dto.cities.map((c) => c.trim().toLowerCase()).filter(Boolean)))
            : [];
        const categories = dto.categoryMode === 'SELECTED'
            ? Array.from(new Set(dto.categories.map((c) => c.trim().toLowerCase()).filter(Boolean)))
            : [];
        const businessIds = dto.businessMode === 'SELECTED'
            ? Array.from(new Set(dto.businessIds.map((b) => b.trim()).filter(Boolean)))
            : [];
        const previous = (0, admin_access_evaluator_1.evaluateAccountAccessScope)(account);
        await this.prisma.$transaction(async (tx) => {
            await tx.adminAccessConfig.upsert({
                where: { adminId },
                update: {
                    cityMode: dto.cityMode,
                    categoryMode: dto.categoryMode,
                    businessMode: dto.businessMode,
                    validityType: dto.validityType,
                    validFrom,
                    validUntil,
                    isRevoked: false,
                    revokedAt: null,
                    revokedById: null,
                    revokeReason: null,
                    updatedById: actor.id,
                    updatedByEmail: actor.email,
                    version: { increment: 1 },
                },
                create: {
                    adminId,
                    cityMode: dto.cityMode,
                    categoryMode: dto.categoryMode,
                    businessMode: dto.businessMode,
                    validityType: dto.validityType,
                    validFrom,
                    validUntil,
                    updatedById: actor.id,
                    updatedByEmail: actor.email,
                    version: 1,
                },
            });
            await tx.adminScope.deleteMany({ where: { adminId } });
            const scopeRows = [
                ...cities.map((val) => ({ adminId, scopeType: 'CITY', scopeValue: val })),
                ...categories.map((val) => ({ adminId, scopeType: 'CATEGORY', scopeValue: val })),
                ...businessIds.map((val) => ({ adminId, scopeType: 'BUSINESS', scopeValue: val })),
            ];
            if (scopeRows.length > 0) {
                await tx.adminScope.createMany({ data: scopeRows });
            }
            await tx.adminAccount.update({
                where: { id: adminId },
                data: { tokenVersion: { increment: 1 } },
            });
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ADMIN_ACCESS_UPDATED',
            targetType: 'AdminAccessConfig',
            targetId: adminId,
            reason: dto.reason,
            changes: {
                employeeEmail: account.email,
                previous: {
                    cityMode: previous.cityMode,
                    cities: previous.cityScopes,
                    categoryMode: previous.categoryMode,
                    categories: previous.categoryScopes,
                    businessMode: previous.businessMode,
                    businessCount: previous.businessScopes.length,
                    validityType: previous.validityType,
                    validUntil: previous.validUntil,
                },
                next: {
                    cityMode: dto.cityMode,
                    cities,
                    categoryMode: dto.categoryMode,
                    categories,
                    businessMode: dto.businessMode,
                    businessCount: businessIds.length,
                    validityType: dto.validityType,
                    validFrom,
                    validUntil,
                },
            },
        });
        return this.getEmployeeAccess(adminId);
    }
    async extendAccess(actor, adminId, validUntilIso, reason) {
        const account = await this.prisma.adminAccount.findUnique({
            where: { id: adminId },
            include: { role: true, accessConfig: true },
        });
        if (!account)
            throw new common_1.NotFoundException('Admin account not found');
        if (account.role.code === 'SUPER_ADMIN') {
            throw new common_1.ForbiddenException('Protected SUPER_ADMIN account does not expire');
        }
        const validUntil = new Date(validUntilIso);
        if (isNaN(validUntil.getTime()) || validUntil <= new Date()) {
            throw new common_1.BadRequestException('New expiration date must be in the future');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.adminAccessConfig.upsert({
                where: { adminId },
                update: {
                    validityType: account.accessConfig?.validityType === 'CUSTOM' ? 'CUSTOM' : 'TEMPORARY',
                    validFrom: account.accessConfig?.validFrom ?? new Date(),
                    validUntil,
                    isRevoked: false,
                    updatedById: actor.id,
                    updatedByEmail: actor.email,
                    version: { increment: 1 },
                },
                create: {
                    adminId,
                    validityType: 'TEMPORARY',
                    validFrom: new Date(),
                    validUntil,
                    updatedById: actor.id,
                    updatedByEmail: actor.email,
                    version: 1,
                },
            });
            await tx.adminAccount.update({
                where: { id: adminId },
                data: { tokenVersion: { increment: 1 } },
            });
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ADMIN_ACCESS_EXTENDED',
            targetType: 'AdminAccessConfig',
            targetId: adminId,
            reason,
            changes: { validUntil },
        });
        return this.getEmployeeAccess(adminId);
    }
    async revokeAccess(actor, adminId, reason) {
        const account = await this.prisma.adminAccount.findUnique({
            where: { id: adminId },
            include: { role: true },
        });
        if (!account)
            throw new common_1.NotFoundException('Admin account not found');
        if (account.role.code === 'SUPER_ADMIN') {
            throw new common_1.ForbiddenException('Protected SUPER_ADMIN operational access cannot be revoked');
        }
        if (actor.id === adminId) {
            throw new common_1.ForbiddenException('Cannot revoke your own operational access');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.adminAccessConfig.upsert({
                where: { adminId },
                update: {
                    isRevoked: true,
                    revokedAt: new Date(),
                    revokedById: actor.id,
                    revokeReason: reason.trim(),
                    updatedById: actor.id,
                    updatedByEmail: actor.email,
                    version: { increment: 1 },
                },
                create: {
                    adminId,
                    isRevoked: true,
                    revokedAt: new Date(),
                    revokedById: actor.id,
                    revokeReason: reason.trim(),
                    updatedById: actor.id,
                    updatedByEmail: actor.email,
                    version: 1,
                },
            });
            await tx.adminAccount.update({
                where: { id: adminId },
                data: { tokenVersion: { increment: 1 } },
            });
        });
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.roleCode,
            action: 'ADMIN_ACCESS_REVOKED',
            targetType: 'AdminAccessConfig',
            targetId: adminId,
            reason: reason.trim(),
            changes: { employeeEmail: account.email },
        });
        return { revoked: true };
    }
    async getAccessHistory(adminId, query) {
        const page = Math.max(1, Number(query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(query.limit || 15)));
        const skip = (page - 1) * limit;
        const where = {
            OR: [
                { targetType: 'AdminAccessConfig', targetId: adminId },
                {
                    targetType: 'AdminAccount',
                    targetId: adminId,
                    action: { in: ['ADMIN_SCOPES_UPDATED', 'ADMIN_ACCESS_UPDATED'] },
                },
            ],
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
    async getAccessOverview(query) {
        const accounts = await this.prisma.adminAccount.findMany({
            where: { status: { not: 'REVOKED' } },
            include: {
                role: { include: { rolePermissions: { include: { permission: true } } } },
                scopes: true,
                accessConfig: true,
                departmentMemberships: {
                    where: { isPrimary: true },
                    include: { department: true },
                },
            },
            orderBy: { name: 'asc' },
        });
        const now = new Date();
        const soonThreshold = new Date(now.getTime() + 72 * 60 * 60 * 1000);
        const evaluatedRows = accounts.map((acct) => {
            const ev = (0, admin_access_evaluator_1.evaluateAccountAccessScope)(acct, now);
            const dept = acct.departmentMemberships[0]?.department ?? null;
            return {
                id: acct.id,
                name: acct.name,
                email: acct.email,
                avatarUrl: acct.avatarUrl ?? null,
                accountStatus: acct.status,
                role: { id: acct.role.id, code: acct.role.code, name: acct.role.name },
                department: dept ? { id: dept.id, name: dept.name } : null,
                ...ev,
            };
        });
        // Summary stats over operationally active admins
        const activeOperational = evaluatedRows.filter((r) => r.isOperational);
        const stats = {
            totalWithAccess: activeOperational.length,
            unrestrictedLocation: activeOperational.filter((r) => r.cityMode === 'ALL').length,
            restrictedAccess: activeOperational.filter((r) => r.cityMode !== 'ALL' || r.categoryMode !== 'ALL' || r.businessMode !== 'ALL').length,
            temporaryAccess: activeOperational.filter((r) => r.validityType !== 'NO_EXPIRY').length,
            expiringSoon: activeOperational.filter((r) => r.validUntil && r.validUntil > now && r.validUntil <= soonThreshold).length,
        };
        const reqCity = query.city?.trim().toLowerCase();
        const reqCat = query.category?.trim().toLowerCase();
        const reqBiz = query.businessId?.trim();
        const reqSearch = query.search?.trim().toLowerCase();
        const filtered = evaluatedRows.filter((r) => {
            if (query.status && query.status !== 'ALL') {
                if (r.accountStatus !== query.status)
                    return false;
            }
            if (query.departmentId && query.departmentId !== 'ALL') {
                if (query.departmentId === 'GLOBAL' && r.department)
                    return false;
                if (query.departmentId !== 'GLOBAL' && r.department?.id !== query.departmentId)
                    return false;
            }
            if (query.roleId && query.roleId !== 'ALL' && r.role.id !== query.roleId) {
                return false;
            }
            if (query.validity && query.validity !== 'ALL') {
                if (query.validity === 'EXPIRING_SOON') {
                    if (!r.validUntil || r.validUntil <= now || r.validUntil > soonThreshold)
                        return false;
                }
                else if (query.validity !== r.accessStatus && query.validity !== r.validityType) {
                    return false;
                }
            }
            if (reqSearch) {
                const hit = r.name.toLowerCase().includes(reqSearch) ||
                    r.email.toLowerCase().includes(reqSearch) ||
                    r.role.name.toLowerCase().includes(reqSearch);
                if (!hit)
                    return false;
            }
            // When filtering by City / Category / Business, match admins who actually have effective access
            if (reqCity && reqCity !== 'all') {
                if (!r.isOperational)
                    return false;
                if (r.cityMode === 'NONE')
                    return false;
                if (r.cityMode === 'SELECTED' && !r.cityScopes.includes(reqCity))
                    return false;
            }
            if (reqCat && reqCat !== 'all') {
                if (!r.isOperational)
                    return false;
                if (r.categoryMode === 'NONE')
                    return false;
                if (r.categoryMode === 'SELECTED' && !r.categoryScopes.includes(reqCat))
                    return false;
            }
            if (reqBiz && reqBiz !== 'all') {
                if (!r.isOperational)
                    return false;
                if (r.businessMode === 'NONE')
                    return false;
                if (r.businessMode === 'SELECTED' && !r.businessScopes.includes(reqBiz))
                    return false;
            }
            return true;
        });
        const page = Math.max(1, Number(query.page || 1));
        const allowedLimits = [10, 25, 50, 100];
        const reqLimit = Number(query.limit || 10);
        const limit = allowedLimits.includes(reqLimit) ? reqLimit : 10;
        const start = (page - 1) * limit;
        return {
            stats,
            items: filtered.slice(start, start + limit),
            total: filtered.length,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
        };
    }
};
exports.AdminAccessService = AdminAccessService;
exports.AdminAccessService = AdminAccessService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        admin_audit_service_1.AdminAuditService])
], AdminAccessService);
