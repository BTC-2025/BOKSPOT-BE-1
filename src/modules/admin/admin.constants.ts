export const ADMIN_TOKEN_TYPE = 'ADMIN_SESSION';

export const ADMIN_PERMISSIONS = [
  { key: 'admin.accounts.read', module: 'admin', description: 'View platform admin accounts' },
  { key: 'admin.accounts.manage', module: 'admin', description: 'Invite, suspend, reactivate, and revoke admin accounts' },
  { key: 'admin.roles.manage', module: 'admin', description: 'Create custom roles and assign permissions' },
  { key: 'admin.audit.read', module: 'admin', description: 'View platform audit logs' },
  { key: 'analytics.global.read', module: 'analytics', description: 'View global platform analytics' },
  { key: 'tickets.read', module: 'tickets', description: 'View support tickets across platform' },
  { key: 'tickets.update', module: 'tickets', description: 'Update support ticket status and post admin replies' },
  { key: 'users.read', module: 'users', description: 'View customer user records' },
  { key: 'users.manage', module: 'users', description: 'Suspend or manage customer user accounts' },
  { key: 'merchants.read', module: 'merchants', description: 'View merchant accounts and KYC details' },
  { key: 'merchants.verify', module: 'merchants', description: 'Approve, reject, or verify merchants' },
  { key: 'categories.manage', module: 'categories', description: 'Manage booking categories and visibility' },
  { key: 'payments.refund', module: 'payments', description: 'Authorize payment refunds' },
  { key: 'settings.manage', module: 'settings', description: 'Manage platform-wide settings and maintenance mode' },
] as const;

export type AdminPermissionKey = (typeof ADMIN_PERMISSIONS)[number]['key'];

export const INITIAL_ADMIN_ROLES: Array<{
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: AdminPermissionKey[];
}> = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Full unrestricted platform governance access',
    isSystem: true,
    permissions: ADMIN_PERMISSIONS.map((p) => p.key),
  },
  {
    code: 'OPERATIONS_ADMIN',
    name: 'Operations Admin',
    description: 'Manage daily platform operations, merchants, categories, and escalations',
    isSystem: true,
    permissions: [
      'analytics.global.read',
      'tickets.read',
      'tickets.update',
      'users.read',
      'merchants.read',
      'categories.manage',
    ],
  },
  {
    code: 'VERIFICATION_ADMIN',
    name: 'Verification Admin',
    description: 'Review and verify merchant KYC and onboarding',
    isSystem: true,
    permissions: ['merchants.read', 'merchants.verify', 'users.read', 'tickets.read'],
  },
  {
    code: 'FINANCE_ADMIN',
    name: 'Finance Admin',
    description: 'Monitor GMV, commissions, refunds, and financial tickets',
    isSystem: true,
    permissions: ['analytics.global.read', 'payments.refund', 'merchants.read', 'tickets.read', 'tickets.update'],
  },
  {
    code: 'SUPPORT_ADMIN',
    name: 'Support Admin',
    description: 'Handle customer & business support tickets and user inquiries',
    isSystem: true,
    permissions: ['tickets.read', 'tickets.update', 'users.read', 'users.manage'],
  },
  {
    code: 'MARKETING_ADMIN',
    name: 'Marketing Admin',
    description: 'Manage featured categories, campaigns, and merchant visibility',
    isSystem: true,
    permissions: ['analytics.global.read', 'categories.manage', 'merchants.read'],
  },
  {
    code: 'ANALYST',
    name: 'Analyst',
    description: 'Read-only access to global analytics, audit logs, and reports',
    isSystem: true,
    permissions: ['analytics.global.read', 'merchants.read', 'tickets.read', 'admin.audit.read'],
  },
];

export interface AdminPrincipal {
  id: string;
  email: string;
  name: string;
  roleCode: string;
  roleName: string;
  permissions: string[];
  categoryScopes: string[];
  cityScopes: string[];
  mfaEnabled: boolean;
  tokenVersion: number;
}

