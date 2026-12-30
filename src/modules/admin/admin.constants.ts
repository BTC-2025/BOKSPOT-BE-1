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
  phone?: string | null;
  avatarUrl?: string | null;
  status?: string;
  lastLoginAt?: Date | string | null;
  sessionId?: string | null;
  roleCode: string;
  roleName: string;
  department?: {
    id: string;
    name: string;
    code: string;
    status: string;
    allowedModules: string[];
  } | null;
  permissions: string[];
  categoryScopes: string[];
  cityScopes: string[];
  businessScopes?: string[];
  cityMode?: 'ALL' | 'SELECTED' | 'NONE';
  categoryMode?: 'ALL' | 'SELECTED' | 'NONE';
  businessMode?: 'ALL' | 'SELECTED' | 'NONE';
  accessStatus?: 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'REVOKED';
  mfaEnabled: boolean;
  tokenVersion: number;
}

export interface ModulePermissionSpec {
  key: string | null; // null = planned / unsupported in backend yet
  label: string;
  supported: boolean;
  sensitive?: boolean;
  dependsOn?: string[];
}

export interface PlatformModuleSpec {
  key: string;
  label: string;
  supported: boolean;
  superAdminOnly?: boolean;
  actions: ModulePermissionSpec[];
}

export const PLATFORM_MODULE_REGISTRY: PlatformModuleSpec[] = [
  {
    key: 'users',
    label: 'Customer Management',
    supported: true,
    actions: [
      { key: 'users.read', label: 'View Customers', supported: true },
      {
        key: 'users.manage',
        label: 'Suspend / Reactivate Customers',
        supported: true,
        sensitive: true,
        dependsOn: ['users.read'],
      },
      { key: null, label: 'Edit Customer Details', supported: false },
      { key: null, label: 'Export Customers', supported: false },
    ],
  },
  {
    key: 'merchants',
    label: 'Business Management',
    supported: true,
    actions: [
      { key: 'merchants.read', label: 'View Businesses', supported: true },
      {
        key: 'merchants.verify',
        label: 'Verify KYC / Approve / Reject',
        supported: true,
        sensitive: true,
        dependsOn: ['merchants.read'],
      },
      { key: null, label: 'Edit Business Details', supported: false },
      { key: null, label: 'Suspend / Reactivate Business', supported: false },
      { key: null, label: 'Export Businesses', supported: false },
    ],
  },
  {
    key: 'categories',
    label: 'Categories & Services',
    supported: true,
    actions: [
      { key: 'categories.manage', label: 'Manage Categories & Services', supported: true },
      { key: null, label: 'Archive Categories', supported: false },
    ],
  },
  {
    key: 'bookings',
    label: 'Booking Management',
    supported: false,
    actions: [
      { key: null, label: 'View Bookings', supported: false },
      { key: null, label: 'Create / Modify Bookings', supported: false },
      { key: null, label: 'Cancel / Reschedule', supported: false },
      { key: null, label: 'Approve Cancellation', supported: false },
      { key: null, label: 'Export Bookings', supported: false },
    ],
  },
  {
    key: 'payments',
    label: 'Finance & Payments',
    supported: true,
    actions: [
      { key: 'payments.refund', label: 'Initiate Refund', supported: true, sensitive: true },
      { key: null, label: 'View Transactions & Invoices', supported: false },
      { key: null, label: 'View / Manage Commission', supported: false },
      { key: null, label: 'Approve Refund', supported: false },
      { key: null, label: 'Manage Settlements', supported: false },
      { key: null, label: 'Export Financial Reports', supported: false },
    ],
  },
  {
    key: 'tickets',
    label: 'Support & Disputes',
    supported: true,
    actions: [
      { key: 'tickets.read', label: 'View Support Tickets', supported: true },
      {
        key: 'tickets.update',
        label: 'Reply & Resolve Tickets',
        supported: true,
        dependsOn: ['tickets.read'],
      },
      { key: null, label: 'Assign / Reassign / Escalate', supported: false },
      { key: null, label: 'Add Internal Notes', supported: false },
      { key: null, label: 'Manage Complaints & Disputes', supported: false },
    ],
  },
  {
    key: 'reviews',
    label: 'Reviews & Ratings',
    supported: false,
    actions: [
      { key: null, label: 'View Reviews', supported: false },
      { key: null, label: 'Moderate / Hide / Restore', supported: false },
      { key: null, label: 'Manage Reported Reviews', supported: false },
    ],
  },
  {
    key: 'marketing',
    label: 'Marketing & Content',
    supported: false,
    actions: [
      { key: null, label: 'View / Create / Edit Content', supported: false },
      { key: null, label: 'Publish / Unpublish / Archive', supported: false },
      { key: null, label: 'Manage Coupons & Banners', supported: false },
    ],
  },
  {
    key: 'notifications',
    label: 'Notifications',
    supported: false,
    actions: [
      { key: null, label: 'View / Create / Send', supported: false },
      { key: null, label: 'Schedule & Templates', supported: false },
    ],
  },
  {
    key: 'analytics',
    label: 'Reports & Analytics',
    supported: true,
    actions: [
      { key: 'analytics.global.read', label: 'View Analytics', supported: true },
      { key: null, label: 'View & Export Reports', supported: false },
      { key: null, label: 'View Financial Analytics', supported: false },
    ],
  },
  {
    key: 'settings',
    label: 'Platform Settings',
    supported: true,
    actions: [
      {
        key: 'settings.manage',
        label: 'Edit Permitted Settings',
        supported: true,
        sensitive: true,
      },
      { key: null, label: 'Manage Locations & Booking Rules', supported: false },
    ],
  },
  {
    key: 'admin',
    label: 'Administration & Security',
    supported: true,
    superAdminOnly: true,
    actions: [
      { key: 'admin.accounts.read', label: 'View Admin Accounts (Super Admin)', supported: true, sensitive: true },
      { key: 'admin.accounts.manage', label: 'Manage Admin Accounts (Super Admin)', supported: true, sensitive: true },
      { key: 'admin.roles.manage', label: 'Manage Roles & Permissions (Super Admin)', supported: true, sensitive: true },
      { key: 'admin.audit.read', label: 'View Audit Logs (Super Admin)', supported: true, sensitive: true },
    ],
  },
];

