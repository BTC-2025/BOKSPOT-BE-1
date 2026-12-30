import { AdminPrincipal } from './admin.constants';

export type ScopeMode = 'ALL' | 'SELECTED' | 'NONE';
export type ValidityType = 'NO_EXPIRY' | 'TEMPORARY' | 'CUSTOM';
export type AccessStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'REVOKED';

export interface EvaluatedAccessScope {
  cityMode: ScopeMode;
  categoryMode: ScopeMode;
  businessMode: ScopeMode;
  cityScopes: string[];
  categoryScopes: string[];
  businessScopes: string[];
  validityType: ValidityType;
  validFrom: Date | null;
  validUntil: Date | null;
  isRevoked: boolean;
  accessStatus: AccessStatus;
  isOperational: boolean;
}

export function evaluateAccountAccessScope(
  account: any,
  now: Date = new Date(),
): EvaluatedAccessScope {
  const isSuper = account.role?.code === 'SUPER_ADMIN';
  const scopes: Array<{ scopeType: string; scopeValue: string }> = account.scopes || [];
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
  const cityMode: ScopeMode = cfg ? cfg.cityMode : rawCities.length > 0 ? 'SELECTED' : 'ALL';
  const categoryMode: ScopeMode = cfg ? cfg.categoryMode : rawCats.length > 0 ? 'SELECTED' : 'ALL';
  const businessMode: ScopeMode = cfg ? cfg.businessMode : rawBiz.length > 0 ? 'SELECTED' : 'ALL';
  const validityType: ValidityType = cfg ? cfg.validityType : 'NO_EXPIRY';
  const validFrom: Date | null = cfg?.validFrom ?? null;
  const validUntil: Date | null = cfg?.validUntil ?? null;
  const isRevoked = Boolean(cfg?.isRevoked);

  let accessStatus: AccessStatus = 'ACTIVE';
  if (isRevoked || account.status === 'SUSPENDED' || account.status === 'REVOKED') {
    accessStatus = 'REVOKED';
  } else if (validityType !== 'NO_EXPIRY') {
    if (validFrom && now < validFrom) {
      accessStatus = 'SCHEDULED';
    } else if (validUntil && now > validUntil) {
      accessStatus = 'EXPIRED';
    }
  }

  const roleActive = Boolean(account.role?.isActive && !account.role?.archivedAt);
  const dept = account.departmentMemberships?.[0]?.department ?? null;
  const deptActive = !dept || dept.status === 'ACTIVE';

  const hasCityAccess =
    cityMode === 'ALL' || (cityMode === 'SELECTED' && rawCities.length > 0);
  const hasCatAccess =
    categoryMode === 'ALL' || (categoryMode === 'SELECTED' && rawCats.length > 0);
  const hasBizAccess =
    businessMode === 'ALL' || (businessMode === 'SELECTED' && rawBiz.length > 0);

  const isOperational =
    account.status === 'ACTIVE' &&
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

export function canAdminAccessResource(
  admin: AdminPrincipal,
  resource: { city?: string | null; category?: string | null; merchantId?: string | null },
): boolean {
  if (admin.roleCode === 'SUPER_ADMIN') return true;
  if (admin.accessStatus && admin.accessStatus !== 'ACTIVE') return false;

  const cityMode = admin.cityMode ?? (admin.cityScopes.length > 0 ? 'SELECTED' : 'ALL');
  const catMode = admin.categoryMode ?? (admin.categoryScopes.length > 0 ? 'SELECTED' : 'ALL');
  const bizMode =
    admin.businessMode ?? ((admin.businessScopes?.length ?? 0) > 0 ? 'SELECTED' : 'ALL');

  if (cityMode === 'NONE') return false;
  if (cityMode === 'SELECTED') {
    if (admin.cityScopes.length === 0) return false;
    if (!resource.city || !admin.cityScopes.includes(resource.city.trim().toLowerCase())) {
      return false;
    }
  }

  if (catMode === 'NONE') return false;
  if (catMode === 'SELECTED') {
    if (admin.categoryScopes.length === 0) return false;
    if (!resource.category || !admin.categoryScopes.includes(resource.category.trim().toLowerCase())) {
      return false;
    }
  }

  if (bizMode === 'NONE') return false;
  if (bizMode === 'SELECTED') {
    const biz = admin.businessScopes || [];
    if (biz.length === 0) return false;
    if (!resource.merchantId || !biz.includes(resource.merchantId)) {
      return false;
    }
  }

  return true;
}

export function buildTicketScopeWhere(admin?: AdminPrincipal): Record<string, any> {
  if (!admin || admin.roleCode === 'SUPER_ADMIN') return {};
  if (admin.accessStatus && admin.accessStatus !== 'ACTIVE') {
    return { id: '00000000-0000-0000-0000-000000000000' };
  }

  const where: Record<string, any> = {};
  const cityMode = admin.cityMode ?? (admin.cityScopes.length > 0 ? 'SELECTED' : 'ALL');
  const catMode = admin.categoryMode ?? (admin.categoryScopes.length > 0 ? 'SELECTED' : 'ALL');
  const bizMode =
    admin.businessMode ?? ((admin.businessScopes?.length ?? 0) > 0 ? 'SELECTED' : 'ALL');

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

