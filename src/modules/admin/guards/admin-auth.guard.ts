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
import { ADMIN_TOKEN_TYPE, AdminPrincipal } from '../admin.constants';

export interface AdminJwtPayload {
  sub: string;
  email: string;
  tokenType: string;
  tokenVersion: number;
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

    const requireMfaInProd =
      this.configService.get<string>('NODE_ENV') === 'production' &&
      this.configService.get<string>('ADMIN_REQUIRE_MFA', 'true') !== 'false';

    const routeUrl: string = request.originalUrl || request.url || '';
    const isMfaSetupRoute = routeUrl.includes('/admin/auth/mfa') || routeUrl.includes('/admin/auth/me');

    if (requireMfaInProd && admin.role.code === 'SUPER_ADMIN' && !admin.mfaEnabled && !isMfaSetupRoute) {
      throw new ForbiddenException('MFA must be enabled for privileged production Super Admin accounts');
    }

    const principal: AdminPrincipal = {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      roleCode: admin.role.code,
      roleName: admin.role.name,
      permissions: admin.role.rolePermissions.map((rp) => rp.permission.key),
      categoryScopes: admin.scopes
        .filter((s) => s.scopeType === 'CATEGORY')
        .map((s) => s.scopeValue.toLowerCase()),
      cityScopes: admin.scopes
        .filter((s) => s.scopeType === 'CITY')
        .map((s) => s.scopeValue.toLowerCase()),
      mfaEnabled: admin.mfaEnabled,
      tokenVersion: admin.tokenVersion,
    };

    request.admin = principal;
    return true;
  }
}

