"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateAccountAccessScope = evaluateAccountAccessScope;
exports.canAdminAccessResource = canAdminAccessResource;
exports.buildTicketScopeWhere = buildTicketScopeWhere;
function evaluateAccountAccessScope(account, now = new Date()) {
    const isSuper = account.role?.code === 'SUPER_ADMIN';
    const scopes = account.scopes || [];
    const rawCities = scopes
        .filter((s) => s.scopeType === 'CITY')
        .map((s) => s.scopeValue.toLowerCase());
    const rawCats = scopes
        .filter((s) => s.scopeType === 'CATEGORY')
        .map((s) => s.scopeValue.toLowerCase());
    const rawBiz = scopes
        .filter((s) => s.scopeType === 'BUSINESS')
        .map((s) => s.scopeValue);
    if (isSuper) {
        return {
            cityMode: 'ALL',
            categoryMode: 'ALL',
            businessMode: 'ALL',
            cityScopes: [],
            categoryScopes: [],
            businessScopes: [],
            validityType: 'NO_EXPIRY',
            validFrom: null,
            validUntil: null,
            isRevoked: false,
            accessStatus: account.status === 'ACTIVE' ? 'ACTIVE' : 'REVOKED',
            isOperational: account.status === 'ACTIVE',
        };
    }
    const cfg = account.accessConfig || null;
    // Backward compatibility: if no AdminAccessConfig row exists, preserve existing scope semantics
    const cityMode = cfg ? cfg.cityMode : rawCities.length > 0 ? 'SELECTED' : 'ALL';
    const categoryMode = cfg ? cfg.categoryMode : rawCats.length > 0 ? 'SELECTED' : 'ALL';
    const businessMode = cfg ? cfg.businessMode : rawBiz.length > 0 ? 'SELECTED' : 'ALL';
    const validityType = cfg ? cfg.validityType : 'NO_EXPIRY';
    const validFrom = cfg?.validFrom ?? null;
    const validUntil = cfg?.validUntil ?? null;
    const isRevoked = Boolean(cfg?.isRevoked);
    let accessStatus = 'ACTIVE';
    if (isRevoked || account.status === 'SUSPENDED' || account.status === 'REVOKED') {
        accessStatus = 'REVOKED';
    }
    else if (validityType !== 'NO_EXPIRY') {
        if (validFrom && now < validFrom) {
            accessStatus = 'SCHEDULED';
        }
        else if (validUntil && now > validUntil) {
            accessStatus = 'EXPIRED';
        }
    }
    const roleActive = Boolean(account.role?.isActive && !account.role?.archivedAt);
    const dept = account.departmentMemberships?.[0]?.department ?? null;
    const deptActive = !dept || dept.status === 'ACTIVE';
    const hasCityAccess = cityMode === 'ALL' || (cityMode === 'SELECTED' && rawCities.length > 0);
    const hasCatAccess = categoryMode === 'ALL' || (categoryMode === 'SELECTED' && rawCats.length > 0);
    const hasBizAccess = businessMode === 'ALL' || (businessMode === 'SELECTED' && rawBiz.length > 0);
    const isOperational = account.status === 'ACTIVE' &&
        roleActive &&
        deptActive &&
        accessStatus === 'ACTIVE' &&
        hasCityAccess &&
        hasCatAccess &&
        hasBizAccess;
    return {
        cityMode,
        categoryMode,
        businessMode,
        cityScopes: rawCities,
        categoryScopes: rawCats,
        businessScopes: rawBiz,
        validityType,
        validFrom,
        validUntil,
        isRevoked,
        accessStatus,
        isOperational,
    };
}
function canAdminAccessResource(admin, resource) {
    if (admin.roleCode === 'SUPER_ADMIN')
        return true;
    if (admin.accessStatus && admin.accessStatus !== 'ACTIVE')
        return false;
    const cityMode = admin.cityMode ?? (admin.cityScopes.length > 0 ? 'SELECTED' : 'ALL');
    const catMode = admin.categoryMode ?? (admin.categoryScopes.length > 0 ? 'SELECTED' : 'ALL');
    const bizMode = admin.businessMode ?? ((admin.businessScopes?.length ?? 0) > 0 ? 'SELECTED' : 'ALL');
    if (cityMode === 'NONE')
        return false;
    if (cityMode === 'SELECTED') {
        if (admin.cityScopes.length === 0)
            return false;
        if (!resource.city || !admin.cityScopes.includes(resource.city.trim().toLowerCase())) {
            return false;
        }
    }
    if (catMode === 'NONE')
        return false;
    if (catMode === 'SELECTED') {
        if (admin.categoryScopes.length === 0)
            return false;
        if (!resource.category || !admin.categoryScopes.includes(resource.category.trim().toLowerCase())) {
            return false;
        }
    }
    if (bizMode === 'NONE')
        return false;
    if (bizMode === 'SELECTED') {
        const biz = admin.businessScopes || [];
        if (biz.length === 0)
            return false;
        if (!resource.merchantId || !biz.includes(resource.merchantId)) {
            return false;
        }
    }
    return true;
}
function buildTicketScopeWhere(admin) {
    if (!admin || admin.roleCode === 'SUPER_ADMIN')
        return {};
    if (admin.accessStatus && admin.accessStatus !== 'ACTIVE') {
        return { id: '00000000-0000-0000-0000-000000000000' };
    }
    const where = {};
    const cityMode = admin.cityMode ?? (admin.cityScopes.length > 0 ? 'SELECTED' : 'ALL');
    const catMode = admin.categoryMode ?? (admin.categoryScopes.length > 0 ? 'SELECTED' : 'ALL');
    const bizMode = admin.businessMode ?? ((admin.businessScopes?.length ?? 0) > 0 ? 'SELECTED' : 'ALL');
    if (cityMode === 'NONE' || catMode === 'NONE' || bizMode === 'NONE') {
        return { id: '00000000-0000-0000-0000-000000000000' };
    }
    if (cityMode === 'SELECTED') {
        if (admin.cityScopes.length === 0) {
            return { id: '00000000-0000-0000-0000-000000000000' };
        }
        where.city = { in: admin.cityScopes, mode: 'insensitive' };
    }
    if (catMode === 'SELECTED') {
        if (admin.categoryScopes.length === 0) {
            return { id: '00000000-0000-0000-0000-000000000000' };
        }
        where.categorySlug = { in: admin.categoryScopes };
    }
    if (bizMode === 'SELECTED') {
        const biz = admin.businessScopes || [];
        if (biz.length === 0) {
            return { id: '00000000-0000-0000-0000-000000000000' };
        }
        where.merchantId = { in: biz };
    }
    return where;
}
