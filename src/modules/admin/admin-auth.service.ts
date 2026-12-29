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
import { PrismaService } from '../../common/prisma/prisma.service';
import { ADMIN_TOKEN_TYPE, AdminPrincipal } from './admin.constants';
import { AdminAuditService } from './admin-audit.service';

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
      if (!verifyTotp(secret, mfaCode)) {
        throw new UnauthorizedException('Invalid MFA verification code');
      }
    }

    const signingSecret = this.getSigningSecret();
    if (!signingSecret) {
      throw new UnauthorizedException('Admin JWT secret is not configured');
    }

    const expiresIn = this.configService.get<string>('ADMIN_JWT_EXPIRES_IN', '12h');
    const accessToken = jwt.sign(
      {
        sub: admin.id,
        email: admin.email,
        tokenType: ADMIN_TOKEN_TYPE,
        tokenVersion: admin.tokenVersion,
      },
      signingSecret,
      { expiresIn: expiresIn as jwt.SignOptions['expiresIn'] },
    );

    await this.prisma.adminAccount.update({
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

  async acceptInvite(token: string, password: string, name?: string) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const admin = await this.prisma.adminAccount.findFirst({
      where: {
        inviteTokenHash: tokenHash,
        status: 'INVITED',
      },
      include: { role: true },
    });

    if (!admin || !admin.inviteExpiresAt || admin.inviteExpiresAt < new Date()) {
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

    return {
      secret,
      otpauthUrl,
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

    await this.auditService.log({
      actorId: adminPrincipal.id,
      actorEmail: adminPrincipal.email,
      actorRole: adminPrincipal.roleCode,
      action: 'ADMIN_MFA_ENABLED',
      targetType: 'AdminAccount',
      targetId: admin.id,
    });

    return { mfaEnabled: true };
  }
}

