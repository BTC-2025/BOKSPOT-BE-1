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
exports.AdminActivityService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const admin_audit_registry_1 = require("./admin-audit.registry");
const admin_audit_service_1 = require("./admin-audit.service");
function parseUserAgent(ua) {
    if (!ua)
        return { device: 'Not recorded', browser: 'Not recorded', os: 'Not recorded' };
    const os = ua.includes('Windows')
        ? 'Windows'
        : ua.includes('Mac OS')
            ? 'macOS'
            : ua.includes('Android')
                ? 'Android'
                : ua.includes('iPhone') || ua.includes('iPad')
                    ? 'iOS'
                    : ua.includes('Linux')
                        ? 'Linux'
                        : 'Other OS';
    const browser = ua.includes('Edg/')
        ? 'Microsoft Edge'
        : ua.includes('Chrome/')
            ? 'Chrome'
            : ua.includes('Firefox/')
                ? 'Firefox'
                : ua.includes('Safari/')
                    ? 'Safari'
                    : 'Browser / API';
    const device = ua.includes('Mobile') || ua.includes('Android') || ua.includes('iPhone')
        ? 'Mobile'
        : 'Desktop';
    return { device, browser, os };
}
function formatVal(v) {
    if (v === null || v === undefined || v === '')
        return 'None';
    if (Array.isArray(v))
        return v.length ? v.join(', ') : 'None';
    if (typeof v === 'boolean')
        return v ? 'Yes' : 'No';
    if (typeof v === 'object')
        return JSON.stringify(v);
    return String(v);
}
function extractDiffItems(changes) {
    if (!changes || typeof changes !== 'object')
        return [];
    const items = [];
    if (changes.fromRole !== undefined || changes.toRole !== undefined) {
        items.push({
            field: 'role',
            label: 'Assigned Role',
            before: formatVal(changes.fromRole),
            after: formatVal(changes.toRole),
            changeType: 'MODIFIED',
        });
    }
    if (Array.isArray(changes.added) && changes.added.length > 0) {
        items.push({
            field: 'permissions_added',
            label: 'Permissions Added',
            before: null,
            after: changes.added.join(', '),
            changeType: 'ADDED',
        });
    }
    if (Array.isArray(changes.removed) && changes.removed.length > 0) {
        items.push({
            field: 'permissions_removed',
            label: 'Permissions Removed',
            before: changes.removed.join(', '),
            after: null,
            changeType: 'REMOVED',
        });
    }
    const prev = changes.before || changes.previous;
    const next = changes.after || changes.next;
    if (prev && next && typeof prev === 'object' && typeof next === 'object') {
        const keys = Array.from(new Set([...Object.keys(prev), ...Object.keys(next)]));
        for (const k of keys) {
            const bStr = formatVal(prev[k]);
            const aStr = formatVal(next[k]);
            if (bStr !== aStr) {
                items.push({
                    field: k,
                    label: k.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase()),
                    before: bStr,
                    after: aStr,
                    changeType: prev[k] == null ? 'ADDED' : next[k] == null ? 'REMOVED' : 'MODIFIED',
                });
            }
        }
    }
    if (changes.roleChanged && typeof changes.roleChanged === 'object') {
        items.push({
            field: 'roleChanged',
            label: 'Role',
            before: formatVal(changes.roleChanged.from),
            after: formatVal(changes.roleChanged.to),
            changeType: 'MODIFIED',
        });
    }
    if (changes.departmentChanged && typeof changes.departmentChanged === 'object') {
        items.push({
            field: 'departmentChanged',
            label: 'Department',
            before: formatVal(changes.departmentChanged.from),
            after: formatVal(changes.departmentChanged.to),
            changeType: 'MODIFIED',
        });
    }
    return items;
}
function escapeCsvCell(val) {
    let str = val === null || val === undefined ? '' : String(val);
    // Protect against spreadsheet formula injection
    if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
}
let AdminActivityService = class AdminActivityService {
    constructor(prisma, auditService) {
        this.prisma = prisma;
        this.auditService = auditService;
    }
    resolveRangeDates(preset, dateFrom, dateTo) {
        const now = new Date();
        let start = null;
        let end = null;
        if (dateFrom || dateTo) {
            if (dateFrom) {
                start = dateFrom.includes('T') ? new Date(dateFrom) : new Date(`${dateFrom}T00:00:00+05:30`);
            }
            if (dateTo) {
                end = dateTo.includes('T') ? new Date(dateTo) : new Date(`${dateTo}T23:59:59.999+05:30`);
            }
            return { start, end };
        }
        if (!preset || preset === 'ALL')
            return { start: null, end: null };
        const istTodayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const todayStart = new Date(`${istTodayStr}T00:00:00+05:30`);
        if (preset === 'TODAY') {
            start = todayStart;
            end = now;
        }
        else if (preset === 'YESTERDAY') {
            start = new Date(todayStart.getTime() - 24 * 60 * 60 * 1000);
            end = new Date(todayStart.getTime() - 1);
        }
        else if (preset === '7D') {
            start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            end = now;
        }
        else if (preset === '30D') {
            start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            end = now;
        }
        return { start, end };
    }
    actionsForModule(moduleKey) {
        return Object.entries(admin_audit_registry_1.AUDIT_EVENT_REGISTRY)
            .filter(([, spec]) => spec.module === moduleKey)
            .map(([action]) => action);
    }
    buildWhere(query) {
        const ands = [];
        const { start, end } = this.resolveRangeDates(query.datePreset, query.dateFrom, query.dateTo);
        if (start || end) {
            const createdAt = {};
            if (start)
                createdAt.gte = start;
            if (end)
                createdAt.lte = end;
            ands.push({ createdAt });
        }
        if (query.module && query.module !== 'ALL') {
            const modActions = this.actionsForModule(query.module);
            ands.push({
                OR: [
                    { module: query.module },
                    ...(modActions.length > 0 ? [{ module: null, action: { in: modActions } }] : []),
                ],
            });
        }
        if (query.action && query.action !== 'ALL') {
            ands.push({ action: query.action });
        }
        if (query.result && query.result !== 'ALL') {
            if (query.result === 'UNKNOWN') {
                ands.push({ result: null });
            }
            else {
                ands.push({ result: query.result });
            }
        }
        if (query.severity && query.severity !== 'ALL') {
            ands.push({ severity: query.severity });
        }
        if (query.role && query.role !== 'ALL') {
            ands.push({ actorRole: query.role });
        }
        if (query.department && query.department !== 'ALL') {
            ands.push({ actorDepartment: { equals: query.department, mode: 'insensitive' } });
        }
        if (query.adminId && query.adminId !== 'ALL') {
            ands.push({ OR: [{ actorId: query.adminId }, { targetId: query.adminId }] });
        }
        if (query.ipAddress?.trim()) {
            ands.push({ ipAddress: { contains: query.ipAddress.trim(), mode: 'insensitive' } });
        }
        if (query.quickFilter === 'FAILED_SIGNINS') {
            ands.push({ action: 'ADMIN_LOGIN_FAILED' });
        }
        else if (query.quickFilter === 'PERMISSION_CHANGES') {
            ands.push({
                action: {
                    in: ['ROLE_PERMISSIONS_UPDATED', 'ROLE_PERMISSIONS_ASSIGNED', 'ROLE_CREATED', 'ROLE_UPDATED'],
                },
            });
        }
        else if (query.quickFilter === 'ACCESS_UPDATES') {
            ands.push({
                action: {
                    in: [
                        'ADMIN_ACCESS_UPDATED',
                        'ADMIN_ACCESS_EXTENDED',
                        'ADMIN_ACCESS_REVOKED',
                        'ADMIN_SCOPES_UPDATED',
                    ],
                },
            });
        }
        if (query.search?.trim()) {
            const q = query.search.trim();
            const orConds = [
                { actorEmail: { contains: q, mode: 'insensitive' } },
                { actorName: { contains: q, mode: 'insensitive' } },
                { action: { contains: q, mode: 'insensitive' } },
                { targetType: { contains: q, mode: 'insensitive' } },
                { targetLabel: { contains: q, mode: 'insensitive' } },
                { targetId: { contains: q, mode: 'insensitive' } },
                { reason: { contains: q, mode: 'insensitive' } },
            ];
            if (/^[0-9a-f-]{36}$/i.test(q)) {
                orConds.push({ id: q });
            }
            ands.push({ OR: orConds });
        }
        return ands.length > 0 ? { AND: ands } : {};
    }
    mapRow(row, actorMap) {
        const meta = (0, admin_audit_registry_1.resolveAuditEventMeta)(row.action);
        const modKey = row.module || meta.module;
        const actorInfo = row.actorId ? actorMap?.get(row.actorId) : undefined;
        const sanitizedChanges = row.changes ? (0, admin_audit_service_1.sanitizeAuditData)(row.changes) : null;
        return {
            id: row.id,
            actorId: row.actorId ?? null,
            actorEmail: row.actorEmail ?? null,
            actorName: row.actorName || actorInfo?.name || row.actorEmail || 'System',
            actorRole: row.actorRole ?? null,
            actorDepartment: row.actorDepartment || actorInfo?.departmentName || null,
            action: row.action,
            actionTitle: meta.title,
            module: modKey,
            moduleLabel: admin_audit_registry_1.AUDIT_MODULE_LABELS[modKey] || modKey,
            // Never infer success for historical rows where outcome was not recorded
            result: row.result || 'UNKNOWN',
            severity: row.severity || meta.severity,
            targetType: row.targetType,
            targetId: row.targetId ?? null,
            targetLabel: row.targetLabel ?? null,
            reason: row.reason ?? null,
            changes: sanitizedChanges,
            diffItems: extractDiffItems(sanitizedChanges),
            ipAddress: row.ipAddress ?? null,
            userAgent: row.userAgent ?? null,
            techInfo: parseUserAgent(row.userAgent),
            requestId: row.requestId ?? null,
            createdAt: row.createdAt,
        };
    }
    async getStats(query) {
        const { start, end } = this.resolveRangeDates(query.datePreset, query.dateFrom, query.dateTo);
        const rangeWhere = start || end
            ? { createdAt: { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) } }
            : {};
        const permActions = [
            'ROLE_PERMISSIONS_UPDATED',
            'ROLE_PERMISSIONS_ASSIGNED',
            'ROLE_CREATED',
            'ROLE_UPDATED',
        ];
        const accessActions = [
            'ADMIN_ACCESS_UPDATED',
            'ADMIN_ACCESS_EXTENDED',
            'ADMIN_ACCESS_REVOKED',
            'ADMIN_SCOPES_UPDATED',
        ];
        const [totalEvents, failedSignIns, permissionChanges, accessUpdates] = await Promise.all([
            this.prisma.auditLog.count({ where: rangeWhere }),
            this.prisma.auditLog.count({ where: { ...rangeWhere, action: 'ADMIN_LOGIN_FAILED' } }),
            this.prisma.auditLog.count({ where: { ...rangeWhere, action: { in: permActions } } }),
            this.prisma.auditLog.count({ where: { ...rangeWhere, action: { in: accessActions } } }),
        ]);
        let previous = null;
        if (start && end) {
            const span = end.getTime() - start.getTime();
            const prevEnd = new Date(start.getTime() - 1);
            const prevStart = new Date(prevEnd.getTime() - span);
            const prevWhere = { createdAt: { gte: prevStart, lte: prevEnd } };
            const [pTotal, pFail, pPerm, pAcc] = await Promise.all([
                this.prisma.auditLog.count({ where: prevWhere }),
                this.prisma.auditLog.count({ where: { ...prevWhere, action: 'ADMIN_LOGIN_FAILED' } }),
                this.prisma.auditLog.count({ where: { ...prevWhere, action: { in: permActions } } }),
                this.prisma.auditLog.count({ where: { ...prevWhere, action: { in: accessActions } } }),
            ]);
            previous = {
                totalEvents: pTotal,
                failedSignIns: pFail,
                permissionChanges: pPerm,
                accessUpdates: pAcc,
            };
        }
        return {
            totalEvents,
            failedSignIns,
            permissionChanges,
            accessUpdates,
            previous,
        };
    }
    async getFilterOptions() {
        const [admins, departments, roles] = await Promise.all([
            this.prisma.adminAccount.findMany({
                select: { id: true, name: true, email: true },
                orderBy: { name: 'asc' },
            }),
            this.prisma.adminDepartment.findMany({
                where: { status: { not: 'ARCHIVED' } },
                select: { id: true, name: true },
                orderBy: { name: 'asc' },
            }),
            this.prisma.adminRole.findMany({
                where: { archivedAt: null },
                select: { code: true, name: true },
                orderBy: { name: 'asc' },
            }),
        ]);
        const modules = Object.entries(admin_audit_registry_1.AUDIT_MODULE_LABELS).map(([key, label]) => ({
            key,
            label,
        }));
        const actions = Object.entries(admin_audit_registry_1.AUDIT_EVENT_REGISTRY).map(([code, spec]) => ({
            code,
            title: spec.title,
            module: spec.module,
        }));
        return { admins, departments, roles, modules, actions };
    }
    async buildActorMap(actorIds) {
        if (actorIds.length === 0)
            return new Map();
        const accts = await this.prisma.adminAccount.findMany({
            where: { id: { in: actorIds } },
            include: {
                role: { select: { name: true } },
                departmentMemberships: {
                    where: { isPrimary: true },
                    include: { department: { select: { name: true } } },
                },
            },
        });
        const map = new Map();
        for (const a of accts) {
            map.set(a.id, {
                name: a.name,
                roleName: a.role.name,
                departmentName: a.departmentMemberships[0]?.department?.name ?? null,
            });
        }
        return map;
    }
    async listLogs(query) {
        const page = Math.max(1, Number(query.page || 1));
        const allowedLimits = [10, 25, 50, 100];
        const reqLimit = Number(query.limit || 25);
        const limit = allowedLimits.includes(reqLimit) ? reqLimit : 25;
        const skip = (page - 1) * limit;
        const where = this.buildWhere(query);
        const order = query.sortOrder === 'asc' ? 'asc' : 'desc';
        const [rows, total] = await Promise.all([
            this.prisma.auditLog.findMany({
                where,
                orderBy: [{ createdAt: order }, { id: order }],
                skip,
                take: limit,
            }),
            this.prisma.auditLog.count({ where }),
        ]);
        const actorIds = Array.from(new Set(rows.map((r) => r.actorId).filter((x) => Boolean(x))));
        const actorMap = await this.buildActorMap(actorIds);
        return {
            items: rows.map((r) => this.mapRow(r, actorMap)),
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        };
    }
    async getLogById(id) {
        const row = await this.prisma.auditLog.findUnique({ where: { id } });
        if (!row)
            throw new common_1.NotFoundException('Activity log event not found');
        const actorMap = row.actorId ? await this.buildActorMap([row.actorId]) : new Map();
        return this.mapRow(row, actorMap);
    }
    async getRelatedLogs(id) {
        const row = await this.prisma.auditLog.findUnique({ where: { id } });
        if (!row)
            throw new common_1.NotFoundException('Activity log event not found');
        if (!row.targetId)
            return [];
        const related = await this.prisma.auditLog.findMany({
            where: {
                id: { not: id },
                targetType: row.targetType,
                targetId: row.targetId,
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
        });
        const actorIds = Array.from(new Set(related.map((r) => r.actorId).filter((x) => Boolean(x))));
        const actorMap = await this.buildActorMap(actorIds);
        return related.map((r) => this.mapRow(r, actorMap));
    }
    async exportCsv(actor, query) {
        const where = this.buildWhere(query);
        const rows = await this.prisma.auditLog.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 5000,
        });
        const actorIds = Array.from(new Set(rows.map((r) => r.actorId).filter((x) => Boolean(x))));
        const actorMap = await this.buildActorMap(actorIds);
        const mapped = rows.map((r) => this.mapRow(r, actorMap));
        const header = [
            'Event ID',
            'Timestamp (IST)',
            'Performed By',
            'Actor Email',
            'Actor Role',
            'Module',
            'Action',
            'Target Type',
            'Target ID',
            'Result',
            'Severity',
            'Reason',
            'IP Address',
        ].map(escapeCsvCell).join(',');
        const lines = mapped.map((m) => [
            m.id,
            new Date(m.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
            m.actorName,
            m.actorEmail || '',
            m.actorRole || '',
            m.moduleLabel,
            m.actionTitle,
            m.targetType,
            m.targetId || '',
            m.result,
            m.severity,
            m.reason || '',
            m.ipAddress || '',
        ]
            .map(escapeCsvCell)
            .join(','));
        await this.auditService.log({
            actorId: actor.id,
            actorEmail: actor.email,
            actorName: actor.name,
            actorRole: actor.roleCode,
            actorDepartment: actor.department?.name ?? null,
            action: 'AUDIT_LOGS_EXPORTED',
            targetType: 'AuditLog',
            changes: { exportedCount: mapped.length },
        });
        return [header, ...lines].join('\r\n');
    }
};
exports.AdminActivityService = AdminActivityService;
exports.AdminActivityService = AdminActivityService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        admin_audit_service_1.AdminAuditService])
], AdminActivityService);
