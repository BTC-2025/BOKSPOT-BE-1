import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { evaluateAccountAccessScope } from '../admin-access.evaluator';
import { ADMIN_TOKEN_TYPE, AdminPrincipal } from '../admin.constants';

export interface AdminJwtPayload {
  sub: string;
  email: string;
  tokenType: string;
  tokenVersion: number;
  sessionId?: string;
  iat: number;
  exp: number;
}

@Injectable()
export class AdminAuthGuard implements CanActivate {
  private readonly logger = new Logger(AdminAuthGuard.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers?.authorization;
    const [type, token] = authHeader?.split(' ') ?? [];

    if (type !== 'Bearer' || !token) {
      throw new UnauthorizedException('Missing admin authorization token');
    }

    const secret =
      this.configService.get<string>('ADMIN_JWT_SECRET') ||
      this.configService.get<string>('JWT_SECRET', '');

    if (!secret) {
      throw new UnauthorizedException('Admin authentication is not configured');
    }

    let payload: AdminJwtPayload;
    try {
      payload = jwt.verify(token, secret) as AdminJwtPayload;
    } catch (error) {
      this.logger.warn(`Invalid admin token: ${(error as Error).message}`);
      throw new UnauthorizedException('Invalid or expired admin token');
    }

    // Strict separation: never accept customer or merchant tokens
    if (payload.tokenType !== ADMIN_TOKEN_TYPE || !payload.sub) {
      throw new UnauthorizedException('Invalid token type for platform administration');
    }

    const admin = await this.prisma.adminAccount.findUnique({
      where: { id: payload.sub },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
        scopes: true,
        accessConfig: true,
        departmentMemberships: {
          where: { isPrimary: true },
          include: { department: true },
        },
      },
    });

    if (!admin) {
      throw new UnauthorizedException('Admin account not found');
    }

    if (admin.status !== 'ACTIVE') {
      throw new ForbiddenException(`Admin account is ${admin.status.toLowerCase()}`);
    }

    if (!admin.role?.isActive) {
      throw new ForbiddenException('Assigned admin role is inactive');
    }

    if (payload.tokenVersion !== admin.tokenVersion) {
      throw new UnauthorizedException('Admin session has been revoked');
    }

    if (payload.sessionId) {
      const session = await this.prisma.adminSession.findUnique({
        where: { id: payload.sessionId },
      });
      if (!session || session.adminId !== admin.id || session.revokedAt) {
        throw new UnauthorizedException('Admin session has been revoked');
      }
      await this.prisma.adminSession.update({
        where: { id: session.id },
        data: { lastActiveAt: new Date() },
      });
    }

    const requireMfaInProd =
      this.configService.get<string>('NODE_ENV') === 'production' &&
      this.configService.get<string>('ADMIN_REQUIRE_MFA', 'true') !== 'false';

    const routeUrl: string = request.originalUrl || request.url || '';
    const isMfaSetupRoute = routeUrl.includes('/admin/auth/mfa') || routeUrl.includes('/admin/auth/me');

    if (requireMfaInProd && admin.role.code === 'SUPER_ADMIN' && !admin.mfaEnabled && !isMfaSetupRoute) {
      throw new ForbiddenException('MFA must be enabled for privileged production Super Admin accounts');
    }

    const primaryMembership = admin.departmentMemberships?.[0] || null;
    const dept = primaryMembership?.department || null;
    const evaluatedScope = evaluateAccountAccessScope(admin);

    let effectivePermissions = admin.role.rolePermissions.map((rp) => rp.permission.key);
    if (admin.role.code !== 'SUPER_ADMIN') {
      if (!evaluatedScope.isOperational) {
        effectivePermissions = [];
      } else if (dept) {
        if (dept.status !== 'ACTIVE') {
          effectivePermissions = [];
        } else {
          const allowedSet = new Set(dept.allowedModules);
          effectivePermissions = admin.role.rolePermissions
            .filter((rp) => allowedSet.has(rp.permission.module))
            .map((rp) => rp.permission.key);
        }
      }
    }

    const principal: AdminPrincipal = {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      phone: admin.phone,
      avatarUrl: admin.avatarUrl,
      status: admin.status,
      lastLoginAt: admin.lastLoginAt,
      sessionId: payload.sessionId ?? null,
      roleCode: admin.role.code,
      roleName: admin.role.name,
      department: dept
        ? {
            id: dept.id,
            name: dept.name,
            code: dept.code,
            status: dept.status,
            allowedModules: dept.allowedModules,
          }
        : null,
      permissions: effectivePermissions,
      categoryScopes: evaluatedScope.categoryScopes,
      cityScopes: evaluatedScope.cityScopes,
      businessScopes: evaluatedScope.businessScopes,
      cityMode: evaluatedScope.cityMode,
      categoryMode: evaluatedScope.categoryMode,
      businessMode: evaluatedScope.businessMode,
      accessStatus: evaluatedScope.accessStatus,
      mfaEnabled: admin.mfaEnabled,
      tokenVersion: admin.tokenVersion,
    };

    request.admin = principal;
    return true;
  }
}

