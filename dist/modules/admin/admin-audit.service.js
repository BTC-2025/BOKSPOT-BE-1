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
var AdminAuditService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminAuditService = void 0;
exports.sanitizeAuditData = sanitizeAuditData;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const admin_audit_registry_1 = require("./admin-audit.registry");
const SENSITIVE_KEYS = new Set([
    'password',
    'passwordhash',
    'secret',
    'token',
    'accesstoken',
    'refreshtoken',
    'invitetoken',
    'invitetokenhash',
    'tokenhash',
    'mfasecret',
    'mfasecretencrypted',
    'recoverycodes',
    'cookie',
    'apikey',
    'authorization',
]);
function sanitizeAuditData(input) {
    if (input === null || input === undefined)
        return input;
    if (Array.isArray(input))
        return input.map((item) => sanitizeAuditData(item));
    if (typeof input === 'object') {
        const out = {};
        for (const [key, value] of Object.entries(input)) {
            if (SENSITIVE_KEYS.has(key.toLowerCase())) {
                out[key] = '[REDACTED]';
            }
            else {
                out[key] = sanitizeAuditData(value);
            }
        }
        return out;
    }
    return input;
}
let AdminAuditService = AdminAuditService_1 = class AdminAuditService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(AdminAuditService_1.name);
    }
    async log(entry) {
        try {
            const meta = (0, admin_audit_registry_1.resolveAuditEventMeta)(entry.action);
            const spec = admin_audit_registry_1.AUDIT_EVENT_REGISTRY[entry.action];
            await this.prisma.auditLog.create({
                data: {
                    actorId: entry.actorId ?? null,
                    actorEmail: entry.actorEmail ?? null,
                    actorName: entry.actorName ?? null,
                    actorRole: entry.actorRole ?? null,
                    actorDepartment: entry.actorDepartment ?? null,
                    action: entry.action,
                    module: entry.module ?? meta.module,
                    result: entry.result ?? spec?.defaultResult ?? 'SUCCESS',
                    severity: entry.severity ?? meta.severity,
                    targetType: entry.targetType,
                    targetId: entry.targetId ?? null,
                    targetLabel: entry.targetLabel ?? null,
                    reason: entry.reason ?? null,
                    changes: entry.changes ? sanitizeAuditData(entry.changes) : undefined,
                    ipAddress: entry.ipAddress ?? null,
                    userAgent: entry.userAgent ?? null,
                    requestId: entry.requestId ?? null,
                },
            });
        }
        catch (error) {
            this.logger.error(`Failed to persist audit log (${entry.action}): ${error.message}`);
        }
    }
};
exports.AdminAuditService = AdminAuditService;
exports.AdminAuditService = AdminAuditService = AdminAuditService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AdminAuditService);
