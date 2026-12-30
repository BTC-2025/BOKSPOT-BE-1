"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AUDIT_EVENT_REGISTRY = exports.AUDIT_MODULE_LABELS = void 0;
exports.resolveAuditEventMeta = resolveAuditEventMeta;
exports.AUDIT_MODULE_LABELS = {
    AUTHENTICATION: 'Authentication',
    ADMIN_MANAGEMENT: 'Admin Management',
    DEPARTMENTS: 'Departments',
    ROLES_PERMISSIONS: 'Roles & Permissions',
    INVITATIONS: 'Invitations',
    ACCESS_MANAGEMENT: 'Access Management',
    ACTIVITY_LOGS: 'Activity Logs',
    SYSTEM: 'System',
};
exports.AUDIT_EVENT_REGISTRY = {
    // Authentication
    ADMIN_LOGIN_SUCCESS: {
        title: 'Admin Signed In',
        module: 'AUTHENTICATION',
        defaultSeverity: 'LOW',
        defaultResult: 'SUCCESS',
    },
    ADMIN_LOGIN_FAILED: {
        title: 'Failed Sign-in Attempt',
        module: 'AUTHENTICATION',
        defaultSeverity: 'HIGH',
        defaultResult: 'FAILED',
    },
    ADMIN_LOGOUT: {
        title: 'Admin Signed Out',
        module: 'AUTHENTICATION',
        defaultSeverity: 'LOW',
        defaultResult: 'SUCCESS',
    },
    ADMIN_PASSWORD_CHANGED: {
        title: 'Password Changed',
        module: 'AUTHENTICATION',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ADMIN_MFA_ENABLED: {
        title: 'MFA Enabled',
        module: 'AUTHENTICATION',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ADMIN_MFA_DISABLED: {
        title: 'MFA Disabled',
        module: 'AUTHENTICATION',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    ADMIN_SESSION_REVOKED: {
        title: 'Session Revoked',
        module: 'AUTHENTICATION',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ADMIN_SESSIONS_REVOKED: {
        title: 'All Sessions Revoked',
        module: 'AUTHENTICATION',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    // Admin Management
    ADMIN_ACCOUNT_UPDATED: {
        title: 'Admin Profile Updated',
        module: 'ADMIN_MANAGEMENT',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ADMIN_ROLE_UPDATED: {
        title: 'Admin Role Changed',
        module: 'ADMIN_MANAGEMENT',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    ADMIN_SUSPENDED: {
        title: 'Admin Account Suspended',
        module: 'ADMIN_MANAGEMENT',
        defaultSeverity: 'CRITICAL',
        defaultResult: 'SUCCESS',
    },
    ADMIN_REACTIVATED: {
        title: 'Admin Account Reactivated',
        module: 'ADMIN_MANAGEMENT',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    ADMIN_SCOPES_UPDATED: {
        title: 'Admin Scopes Updated',
        module: 'ACCESS_MANAGEMENT',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    // Departments
    DEPARTMENT_CREATED: {
        title: 'Department Created',
        module: 'DEPARTMENTS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    DEPARTMENT_UPDATED: {
        title: 'Department Updated',
        module: 'DEPARTMENTS',
        defaultSeverity: 'LOW',
        defaultResult: 'SUCCESS',
    },
    DEPARTMENT_ARCHIVED: {
        title: 'Department Archived',
        module: 'DEPARTMENTS',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    DEPARTMENT_MANAGER_ASSIGNED: {
        title: 'Department Manager Assigned',
        module: 'DEPARTMENTS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    DEPARTMENT_MEMBER_ADDED: {
        title: 'Department Member Added',
        module: 'DEPARTMENTS',
        defaultSeverity: 'LOW',
        defaultResult: 'SUCCESS',
    },
    DEPARTMENT_MEMBER_REMOVED: {
        title: 'Department Member Removed',
        module: 'DEPARTMENTS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    DEPARTMENT_MEMBER_TRANSFERRED: {
        title: 'Department Member Transferred',
        module: 'DEPARTMENTS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    DEPARTMENT_MODULES_UPDATED: {
        title: 'Department Allowed Modules Updated',
        module: 'DEPARTMENTS',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    // Roles & Permissions
    ROLE_CREATED: {
        title: 'Role Created',
        module: 'ROLES_PERMISSIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ROLE_UPDATED: {
        title: 'Role Updated',
        module: 'ROLES_PERMISSIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ROLE_DUPLICATED: {
        title: 'Role Duplicated',
        module: 'ROLES_PERMISSIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ROLE_ARCHIVED: {
        title: 'Role Archived',
        module: 'ROLES_PERMISSIONS',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    ROLE_PERMISSIONS_UPDATED: {
        title: 'Role Permissions Updated',
        module: 'ROLES_PERMISSIONS',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    ROLE_PERMISSIONS_ASSIGNED: {
        title: 'Role Permissions Assigned',
        module: 'ROLES_PERMISSIONS',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    ROLE_MEMBER_ASSIGNED: {
        title: 'Member Assigned to Role',
        module: 'ROLES_PERMISSIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    // Invitations
    ADMIN_INVITED: {
        title: 'Admin Invited',
        module: 'INVITATIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ADMIN_INVITATION_CREATED: {
        title: 'Invitation Created',
        module: 'INVITATIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ADMIN_INVITATION_RESENT: {
        title: 'Invitation Resent',
        module: 'INVITATIONS',
        defaultSeverity: 'LOW',
        defaultResult: 'SUCCESS',
    },
    ADMIN_INVITATION_REVOKED: {
        title: 'Invitation Revoked',
        module: 'INVITATIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ADMIN_INVITATION_EXPIRED: {
        title: 'Invitation Expired',
        module: 'INVITATIONS',
        defaultSeverity: 'LOW',
        defaultResult: 'UNKNOWN',
    },
    ADMIN_INVITATION_EMAIL_FAILED: {
        title: 'Invitation Email Failed',
        module: 'INVITATIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'FAILED',
    },
    ADMIN_INVITE_RESENT: {
        title: 'Invitation Resent',
        module: 'INVITATIONS',
        defaultSeverity: 'LOW',
        defaultResult: 'SUCCESS',
    },
    ADMIN_INVITE_REVOKED: {
        title: 'Invitation Revoked',
        module: 'INVITATIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ADMIN_INVITE_ACCEPTED: {
        title: 'Invitation Accepted',
        module: 'INVITATIONS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    // Access Management
    ADMIN_ACCESS_UPDATED: {
        title: 'Access Scope Updated',
        module: 'ACCESS_MANAGEMENT',
        defaultSeverity: 'HIGH',
        defaultResult: 'SUCCESS',
    },
    ADMIN_ACCESS_EXTENDED: {
        title: 'Temporary Access Extended',
        module: 'ACCESS_MANAGEMENT',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
    ADMIN_ACCESS_REVOKED: {
        title: 'Operational Access Revoked',
        module: 'ACCESS_MANAGEMENT',
        defaultSeverity: 'CRITICAL',
        defaultResult: 'SUCCESS',
    },
    // Activity Logs
    AUDIT_LOGS_EXPORTED: {
        title: 'Activity Logs Exported',
        module: 'ACTIVITY_LOGS',
        defaultSeverity: 'MEDIUM',
        defaultResult: 'SUCCESS',
    },
};
function resolveAuditEventMeta(action) {
    const spec = exports.AUDIT_EVENT_REGISTRY[action];
    if (spec) {
        return { title: spec.title, module: spec.module, severity: spec.defaultSeverity };
    }
    const title = action
        .split('_')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    return { title, module: 'SYSTEM', severity: 'LOW' };
}
