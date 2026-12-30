import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AUDIT_EVENT_REGISTRY,
  AuditModuleKey,
  AuditOutcome,
  AuditSeverity,
  resolveAuditEventMeta,
} from './admin-audit.registry';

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

export function sanitizeAuditData(input: unknown): unknown {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) return input.map((item) => sanitizeAuditData(item));
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeAuditData(value);
      }
    }
    return out;
  }
  return input;
}

export interface AuditEntryInput {
  actorId?: string | null;
  actorEmail?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  actorDepartment?: string | null;
  action: string;
  module?: AuditModuleKey;
  result?: Exclude<AuditOutcome, 'UNKNOWN'>;
  severity?: AuditSeverity;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  reason?: string | null;
  changes?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

@Injectable()
export class AdminAuditService {
  private readonly logger = new Logger(AdminAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntryInput): Promise<void> {
    try {
      const meta = resolveAuditEventMeta(entry.action);
      const spec = AUDIT_EVENT_REGISTRY[entry.action];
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
          changes: entry.changes ? (sanitizeAuditData(entry.changes) as any) : undefined,
          ipAddress: entry.ipAddress ?? null,
          userAgent: entry.userAgent ?? null,
          requestId: entry.requestId ?? null,
        },
      });
    } catch (error) {
      this.logger.error(`Failed to persist audit log (${entry.action}): ${(error as Error).message}`);
    }
  }
}

