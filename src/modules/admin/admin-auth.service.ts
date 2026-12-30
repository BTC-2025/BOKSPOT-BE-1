import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import * as QRCode from 'qrcode';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ADMIN_TOKEN_TYPE, AdminPrincipal } from './admin.constants';
import { AdminAuditService } from './admin-audit.service';
import { ChangeAdminPasswordDto, UpdateAdminProfileDto } from './dto/admin.dto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function generateBase32Secret(bytes = 20): string {
  const buf = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function verifyTotp(secretBase32: string, code: string, window = 1): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const key = decodeBase32(secretBase32);
  const step = Math.floor(Date.now() / 1000 / 30);

  for (let offset = -window; offset <= window; offset++) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step + offset));
    const hmac = crypto.createHmac('sha1', key).update(counter).digest();
    const pos = hmac[hmac.length - 1] & 0x0f;
    const binary =
      ((hmac[pos] & 0x7f) << 24) |
      ((hmac[pos + 1] & 0xff) << 16) |
      ((hmac[pos + 2] & 0xff) << 8) |
      (hmac[pos + 3] & 0xff);
    const otp = String(binary % 1_000_000).padStart(6, '0');
    if (crypto.timingSafeEqual(Buffer.from(otp), Buffer.from(code))) {
      return true;
    }
  }
  return false;
}

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AdminAuditService,
  ) {}

  private getSigningSecret(): string {
    return (
      this.configService.get<string>('ADMIN_JWT_SECRET') ||
      this.configService.get<string>('JWT_SECRET', '')
    );
  }

  private getMfaEncryptionKey(): Buffer {
    const raw =
      this.configService.get<string>('ADMIN_MFA_ENCRYPTION_KEY') ||
      this.getSigningSecret() ||
      'bokspot-admin-mfa-fallback-key';
    return crypto.createHash('sha256').update(raw).digest();
  }

  encryptSecret(plain: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getMfaEncryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  decryptSecret(cipherText: string): string {
    const [ivHex, tagHex, dataHex] = cipherText.split(':');
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.getMfaEncryptionKey(),
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]).toString('utf8');
  }

  async login(
    email: string,
    password: string,
    mfaCode?: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const normalizedEmail = email.trim().toLowerCase();
    const admin = await this.prisma.adminAccount.findUnique({
      where: { email: normalizedEmail },
      include: {
        role: {
          include: {
            rolePermissions: { include: { permission: true } },
          },
        },
        scopes: true,
      },
    });

    if (!admin || !admin.passwordHash) {
      throw new UnauthorizedException('Invalid admin credentials');
    }

    const passwordValid = await bcrypt.compare(password, admin.passwordHash);
    if (!passwordValid) {
      await this.auditService.log({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role?.code,
        action: 'ADMIN_LOGIN_FAILED',
        targetType: 'AdminAccount',
        targetId: admin.id,
        reason: 'Invalid password',
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });
      throw new UnauthorizedException('Invalid admin credentials');
    }

    if (admin.status !== 'ACTIVE') {
      throw new ForbiddenException(`Admin account is ${admin.status.toLowerCase()}`);
    }

    if (!admin.role?.isActive) {
      throw new ForbiddenException('Assigned admin role is inactive');
    }

    if (admin.mfaEnabled) {
      if (!mfaCode) {
        throw new UnauthorizedException('MFA verification code required');
      }
      if (!admin.mfaSecretEncrypted) {
        throw new UnauthorizedException('MFA configuration missing');
      }
      const secret = this.decryptSecret(admin.mfaSecretEncrypted);
      const cleanCode = mfaCode.trim();
      const totpOk = verifyTotp(secret, cleanCode);
      if (!totpOk) {
        // Also allow one-time recovery code
        const codeHash = crypto.createHash('sha256').update(cleanCode.toUpperCase()).digest('hex');
        const recovery = await this.prisma.adminRecoveryCode.findFirst({
          where: { adminId: admin.id, codeHash, usedAt: null },
        });
        if (!recovery) {
          throw new UnauthorizedException('Invalid MFA verification code');
        }
        await this.prisma.adminRecoveryCode.update({
          where: { id: recovery.id },
          data: { usedAt: new Date() },
        });
      }
    }

    const signingSecret = this.getSigningSecret();
    if (!signingSecret) {
      throw new UnauthorizedException('Admin JWT secret is not configured');
    }

    const session = await this.prisma.adminSession.create({
      data: {
        adminId: admin.id,
        tokenVersion: admin.tokenVersion,
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      },
    });

    const expiresIn = this.configService.get<string>('ADMIN_JWT_EXPIRES_IN', '12h');
    const accessToken = jwt.sign(
      {
        sub: admin.id,
        email: admin.email,
        tokenType: ADMIN_TOKEN_TYPE,
        tokenVersion: admin.tokenVersion,
        sessionId: session.id,
      },
      signingSecret,
      { expiresIn: expiresIn as jwt.SignOptions['expiresIn'] },
    );

    const updatedAdmin = await this.prisma.adminAccount.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    await this.auditService.log({
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role.code,
      action: 'ADMIN_LOGIN_SUCCESS',
      targetType: 'AdminAccount',
      targetId: admin.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        phone: admin.phone,
        avatarUrl: admin.avatarUrl,
        status: admin.status,
        lastLoginAt: updatedAdmin.lastLoginAt,
        sessionId: session.id,
        roleCode: admin.role.code,
        roleName: admin.role.name,
        mfaEnabled: admin.mfaEnabled,
        permissions: admin.role.rolePermissions.map((rp) => rp.permission.key),
        categoryScopes: admin.scopes
          .filter((s) => s.scopeType === 'CATEGORY')
          .map((s) => s.scopeValue),
        cityScopes: admin.scopes
          .filter((s) => s.scopeType === 'CITY')
          .map((s) => s.scopeValue),
      },
    };
  }

  async previewInvite(token: string) {
    const cleanToken = (token || '').trim();
    if (!cleanToken) {
      throw new BadRequestException('Invite token is required');
    }
    const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');

    const invitation = await this.prisma.adminInvitation.findUnique({
      where: { tokenHash },
      include: {
        role: { select: { code: true, name: true, isActive: true, archivedAt: true } },
        department: { select: { id: true, name: true, status: true } },
      },
    });

    if (invitation) {
      if (invitation.status === 'ACCEPTED') {
        throw new BadRequestException('This invitation has already been accepted');
      }
      if (invitation.status === 'REVOKED') {
        throw new BadRequestException('This invitation has been revoked by an administrator');
      }
      if (invitation.status === 'EXPIRED' || invitation.expiresAt < new Date()) {
        if (invitation.status === 'PENDING') {
          await this.prisma.adminInvitation.update({
            where: { id: invitation.id },
            data: { status: 'EXPIRED' },
          });
        }
        throw new BadRequestException('This invitation has expired');
      }
      if (!invitation.role.isActive || invitation.role.archivedAt) {
        throw new BadRequestException('The assigned role is no longer active');
      }
      if (invitation.department && invitation.department.status !== 'ACTIVE') {
        throw new BadRequestException('The assigned department is no longer active');
      }
      return {
        email: invitation.email,
        name: invitation.name,
        roleCode: invitation.role.code,
        roleName: invitation.role.name,
        departmentName: invitation.department?.name ?? 'Global Platform',
        expiresAt: invitation.expiresAt,
        personalMessage: invitation.personalMessage ?? null,
      };
    }

    // Legacy fallback for invitations created before AdminInvitation table
    const admin = await this.prisma.adminAccount.findFirst({
      where: {
        inviteTokenHash: tokenHash,
        status: 'INVITED',
      },
      include: { role: { select: { code: true, name: true } } },
    });

    if (!admin || !admin.inviteExpiresAt || admin.inviteExpiresAt < new Date()) {
      throw new BadRequestException('Invite token is invalid or expired');
    }

    return {
      email: admin.email,
      name: admin.name,
      roleCode: admin.role.code,
      roleName: admin.role.name,
      departmentName: 'Global Platform',
      expiresAt: admin.inviteExpiresAt,
      personalMessage: null,
    };
  }

  async acceptInvite(token: string, password: string, name?: string) {
    const cleanToken = (token || '').trim();
    if (!cleanToken) {
      throw new BadRequestException('Invite token is required');
    }
    const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');
    const now = new Date();

    const invitation = await this.prisma.adminInvitation.findUnique({
      where: { tokenHash },
      include: {
        role: true,
        department: true,
      },
    });

    if (invitation) {
      if (invitation.status === 'ACCEPTED') {
        throw new BadRequestException('This invitation has already been accepted');
      }
      if (invitation.status === 'REVOKED') {
        throw new BadRequestException('This invitation has been revoked');
      }
      if (invitation.status === 'EXPIRED' || invitation.expiresAt < now) {
        if (invitation.status === 'PENDING') {
          await this.prisma.adminInvitation.update({
            where: { id: invitation.id },
            data: { status: 'EXPIRED' },
          });
        }
        throw new BadRequestException('This invitation has expired');
      }
      if (!invitation.role.isActive || invitation.role.archivedAt) {
        throw new BadRequestException('Assigned role is no longer active');
      }
      if (invitation.department && invitation.department.status !== 'ACTIVE') {
        throw new BadRequestException('Assigned department is no longer active');
      }

      const passwordHash = await bcrypt.hash(password, 12);

      const updated = await this.prisma.$transaction(async (tx) => {
        // Atomic single-use claim prevents concurrent acceptance
        const claimed = await tx.adminInvitation.updateMany({
          where: {
            id: invitation.id,
            status: 'PENDING',
            expiresAt: { gt: now },
          },
          data: {
            status: 'ACCEPTED',
            acceptedAt: now,
          },
        });
        if (claimed.count !== 1) {
          throw new BadRequestException('Invitation is no longer valid or was already accepted');
        }

        let acct;
        if (invitation.adminAccountId) {
          const existing = await tx.adminAccount.findUnique({
            where: { id: invitation.adminAccountId },
          });
          if (existing && existing.status === 'SUSPENDED') {
            throw new ForbiddenException('Admin account is suspended');
          }
          acct = await tx.adminAccount.update({
            where: { id: invitation.adminAccountId },
            data: {
              name: name?.trim() || invitation.name,
              phone: invitation.phone ?? undefined,
              roleId: invitation.roleId,
              passwordHash,
              status: 'ACTIVE',
              inviteTokenHash: null,
              inviteExpiresAt: null,
            },
            select: { id: true, email: true, name: true, status: true },
          });
        } else {
          acct = await tx.adminAccount.create({
            data: {
              email: invitation.email,
              name: name?.trim() || invitation.name,
              phone: invitation.phone ?? null,
              roleId: invitation.roleId,
              passwordHash,
              status: 'ACTIVE',
              invitedById: invitation.invitedById,
            },
            select: { id: true, email: true, name: true, status: true },
          });
        }

        await tx.adminDepartmentMembership.deleteMany({
          where: { adminId: acct.id, isPrimary: true },
        });
        if (invitation.departmentId) {
          await tx.adminDepartmentMembership.upsert({
            where: {
              departmentId_adminId: { departmentId: invitation.departmentId, adminId: acct.id },
            },
            update: { isPrimary: true },
            create: {
              departmentId: invitation.departmentId,
              adminId: acct.id,
              isPrimary: true,
            },
          });
        }

        return acct;
      });

      await this.auditService.log({
        actorId: updated.id,
        actorEmail: updated.email,
        actorRole: invitation.role.code,
        action: 'ADMIN_INVITE_ACCEPTED',
        targetType: 'AdminInvitation',
        targetId: invitation.id,
        changes: { email: updated.email, roleCode: invitation.role.code },
      });

      try {
        await this.prisma.adminNotification.create({
          data: {
            recipientAdminId: invitation.invitedById,
            type: 'ADMIN_INVITE_ACCEPTED',
            title: 'Admin Invitation Accepted',
            message: `${updated.name} (${updated.email}) accepted their ${invitation.role.name} invitation.`,
            link: '/superadmin/invitations',
          },
        });
      } catch {
        // Non-blocking notification
      }

      return updated;
    }

    // Legacy fallback
    const admin = await this.prisma.adminAccount.findFirst({
      where: {
        inviteTokenHash: tokenHash,
        status: 'INVITED',
      },
      include: { role: true },
    });

    if (!admin || !admin.inviteExpiresAt || admin.inviteExpiresAt < now) {
      throw new BadRequestException('Invite token is invalid or expired');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const updated = await this.prisma.adminAccount.update({
      where: { id: admin.id },
      data: {
        name: name?.trim() || admin.name,
        passwordHash,
        status: 'ACTIVE',
        inviteTokenHash: null,
        inviteExpiresAt: null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
      },
    });

    await this.auditService.log({
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role.code,
      action: 'ADMIN_INVITE_ACCEPTED',
      targetType: 'AdminAccount',
      targetId: admin.id,
    });

    return updated;
  }

  private async createSecurityNotification(
    adminId: string,
    title: string,
    message: string,
  ) {
    try {
      await this.prisma.adminNotification.create({
        data: {
          recipientAdminId: adminId,
          type: 'SECURITY_ALERT',
          title,
          message,
          link: '/superadmin/admins?tab=audit',
        },
      });
    } catch {
      // Never block auth operations if notification write fails
    }
  }

  private async generateAndStoreRecoveryCodes(adminId: string): Promise<string[]> {
    await this.prisma.adminRecoveryCode.deleteMany({ where: { adminId } });
    const plainCodes: string[] = [];
    const rows: Array<{ adminId: string; codeHash: string }> = [];
    for (let i = 0; i < 8; i++) {
      const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
      const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
      plainCodes.push(formatted);
      rows.push({
        adminId,
        codeHash: crypto.createHash('sha256').update(formatted).digest('hex'),
      });
    }
    await this.prisma.adminRecoveryCode.createMany({ data: rows });
    return plainCodes;
  }

  async updateProfile(adminPrincipal: AdminPrincipal, dto: UpdateAdminProfileDto) {
    const cleanPhone = dto.phone?.trim() || null;
    const cleanAvatar = dto.avatarUrl?.trim() || null;

    const updated = await this.prisma.adminAccount.update({
      where: { id: adminPrincipal.id },
      data: {
        name: dto.name.trim(),
        phone: cleanPhone,
        avatarUrl: cleanAvatar,
      },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatarUrl: true,
        status: true,
        lastLoginAt: true,
      },
    });

    await this.auditService.log({
      actorId: adminPrincipal.id,
      actorEmail: adminPrincipal.email,
      actorRole: adminPrincipal.roleCode,
      action: 'ADMIN_PROFILE_UPDATED',
      targetType: 'AdminAccount',
      targetId: adminPrincipal.id,
      changes: { name: updated.name, phoneUpdated: Boolean(cleanPhone), avatarUpdated: Boolean(cleanAvatar) },
    });

    return updated;
  }

  async changePassword(
    adminPrincipal: AdminPrincipal,
    dto: ChangeAdminPasswordDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from current password');
    }

    const admin = await this.prisma.adminAccount.findUnique({
      where: { id: adminPrincipal.id },
    });
    if (!admin?.passwordHash) {
      throw new BadRequestException('Password authentication is not configured for this account');
    }

    const valid = await bcrypt.compare(dto.currentPassword, admin.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    const updated = await this.prisma.adminAccount.update({
      where: { id: admin.id },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });

    await this.prisma.adminSession.updateMany({
      where: { adminId: admin.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const newSession = await this.prisma.adminSession.create({
      data: {
        adminId: admin.id,
        tokenVersion: updated.tokenVersion,
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      },
    });

    const signingSecret = this.getSigningSecret();
    const expiresIn = this.configService.get<string>('ADMIN_JWT_EXPIRES_IN', '12h');
    const accessToken = jwt.sign(
      {
        sub: admin.id,
        email: admin.email,
        tokenType: ADMIN_TOKEN_TYPE,
        tokenVersion: updated.tokenVersion,
        sessionId: newSession.id,
      },
      signingSecret,
      { expiresIn: expiresIn as jwt.SignOptions['expiresIn'] },
    );

    await this.auditService.log({
      actorId: adminPrincipal.id,
      actorEmail: adminPrincipal.email,
      actorRole: adminPrincipal.roleCode,
      action: 'ADMIN_PASSWORD_CHANGED',
      targetType: 'AdminAccount',
      targetId: admin.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    await this.createSecurityNotification(
      admin.id,
      'Password Changed',
      'Your admin password was updated and all prior sessions were revoked.',
    );

    return { accessToken, sessionId: newSession.id, message: 'Password updated and prior sessions revoked' };
  }

  async setupMfa(adminPrincipal: AdminPrincipal) {
    const secret = generateBase32Secret();
    const encrypted = this.encryptSecret(secret);

    await this.prisma.adminAccount.update({
      where: { id: adminPrincipal.id },
      data: { mfaSecretEncrypted: encrypted },
    });

    const issuer = encodeURIComponent('BOKSPOT Admin');
    const account = encodeURIComponent(adminPrincipal.email);
    const otpauthUrl = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}`;
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 220, margin: 1 });

    return {
      secret,
      otpauthUrl,
      qrCodeDataUrl,
    };
  }

  async verifyAndEnableMfa(adminPrincipal: AdminPrincipal, code: string) {
    const admin = await this.prisma.adminAccount.findUnique({
      where: { id: adminPrincipal.id },
    });
    if (!admin?.mfaSecretEncrypted) {
      throw new BadRequestException('MFA setup has not been initialized');
    }
    const secret = this.decryptSecret(admin.mfaSecretEncrypted);
    if (!verifyTotp(secret, code)) {
      throw new BadRequestException('Invalid MFA verification code');
    }

    await this.prisma.adminAccount.update({
      where: { id: admin.id },
      data: { mfaEnabled: true },
    });

    const recoveryCodes = await this.generateAndStoreRecoveryCodes(admin.id);

    await this.auditService.log({
      actorId: adminPrincipal.id,
      actorEmail: adminPrincipal.email,
      actorRole: adminPrincipal.roleCode,
      action: 'ADMIN_MFA_ENABLED',
      targetType: 'AdminAccount',
      targetId: admin.id,
    });

    await this.createSecurityNotification(
      admin.id,
      'MFA Enabled',
      'Two-factor authentication was enabled on your Super Admin account.',
    );

    return { mfaEnabled: true, recoveryCodes };
  }

  async disableMfa(adminPrincipal: AdminPrincipal, password: string, code: string) {
    const admin = await this.prisma.adminAccount.findUnique({
      where: { id: adminPrincipal.id },
    });
    if (!admin?.passwordHash) {
      throw new BadRequestException('Password verification unavailable');
    }
    const validPassword = await bcrypt.compare(password, admin.passwordHash);
    if (!validPassword) {
      throw new UnauthorizedException('Password is incorrect');
    }
    if (!admin.mfaEnabled || !admin.mfaSecretEncrypted) {
      throw new BadRequestException('MFA is not currently enabled');
    }
    const secret = this.decryptSecret(admin.mfaSecretEncrypted);
    const cleanCode = code.trim();
    const totpOk = verifyTotp(secret, cleanCode);
    if (!totpOk) {
      const codeHash = crypto.createHash('sha256').update(cleanCode.toUpperCase()).digest('hex');
      const recovery = await this.prisma.adminRecoveryCode.findFirst({
        where: { adminId: admin.id, codeHash, usedAt: null },
      });
      if (!recovery) {
        throw new BadRequestException('Invalid MFA or recovery code');
      }
    }

    await this.prisma.adminAccount.update({
      where: { id: admin.id },
      data: { mfaEnabled: false, mfaSecretEncrypted: null },
    });
    await this.prisma.adminRecoveryCode.deleteMany({ where: { adminId: admin.id } });

    await this.auditService.log({
      actorId: adminPrincipal.id,
      actorEmail: adminPrincipal.email,
      actorRole: adminPrincipal.roleCode,
      action: 'ADMIN_MFA_DISABLED',
      targetType: 'AdminAccount',
      targetId: admin.id,
    });

    await this.createSecurityNotification(
      admin.id,
      'MFA Disabled',
      'Two-factor authentication was disabled on your admin account.',
    );

    return { mfaEnabled: false };
  }

  async regenerateRecoveryCodes(adminPrincipal: AdminPrincipal, password: string, code: string) {
    const admin = await this.prisma.adminAccount.findUnique({
      where: { id: adminPrincipal.id },
    });
    if (!admin?.passwordHash || !admin.mfaEnabled || !admin.mfaSecretEncrypted) {
      throw new BadRequestException('MFA must be enabled to regenerate recovery codes');
    }
    const validPassword = await bcrypt.compare(password, admin.passwordHash);
    if (!validPassword) {
      throw new UnauthorizedException('Password is incorrect');
    }
    const secret = this.decryptSecret(admin.mfaSecretEncrypted);
    if (!verifyTotp(secret, code.trim())) {
      throw new BadRequestException('Invalid 6-digit TOTP code');
    }

    const recoveryCodes = await this.generateAndStoreRecoveryCodes(admin.id);

    await this.auditService.log({
      actorId: adminPrincipal.id,
      actorEmail: adminPrincipal.email,
      actorRole: adminPrincipal.roleCode,
      action: 'ADMIN_MFA_RECOVERY_REGENERATED',
      targetType: 'AdminAccount',
      targetId: admin.id,
    });

    return { recoveryCodes };
  }

  async listSessions(adminPrincipal: AdminPrincipal) {
    const sessions = await this.prisma.adminSession.findMany({
      where: { adminId: adminPrincipal.id, revokedAt: null },
      orderBy: { lastActiveAt: 'desc' },
      take: 25,
    });
    return sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      lastActiveAt: s.lastActiveAt,
      createdAt: s.createdAt,
      isCurrent: Boolean(adminPrincipal.sessionId && s.id === adminPrincipal.sessionId),
    }));
  }

  async revokeSession(adminPrincipal: AdminPrincipal, sessionId: string) {
    const session = await this.prisma.adminSession.findFirst({
      where: { id: sessionId, adminId: adminPrincipal.id, revokedAt: null },
    });
    if (!session) {
      throw new BadRequestException('Active session not found');
    }
    await this.prisma.adminSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    await this.auditService.log({
      actorId: adminPrincipal.id,
      actorEmail: adminPrincipal.email,
      actorRole: adminPrincipal.roleCode,
      action: 'ADMIN_SESSION_REVOKED',
      targetType: 'AdminSession',
      targetId: session.id,
    });
    return { revoked: true, sessionId: session.id };
  }

  async revokeOtherSessions(adminPrincipal: AdminPrincipal) {
    const where: any = { adminId: adminPrincipal.id, revokedAt: null };
    if (adminPrincipal.sessionId) {
      where.id = { not: adminPrincipal.sessionId };
    }
    const result = await this.prisma.adminSession.updateMany({
      where,
      data: { revokedAt: new Date() },
    });
    await this.auditService.log({
      actorId: adminPrincipal.id,
      actorEmail: adminPrincipal.email,
      actorRole: adminPrincipal.roleCode,
      action: 'ADMIN_OTHER_SESSIONS_REVOKED',
      targetType: 'AdminAccount',
      targetId: adminPrincipal.id,
      changes: { revokedCount: result.count },
    });
    return { revokedCount: result.count };
  }
}

