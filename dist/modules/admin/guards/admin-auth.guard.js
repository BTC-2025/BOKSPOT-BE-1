"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var AdminAuthGuard_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminAuthGuard = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt = __importStar(require("jsonwebtoken"));
const prisma_service_1 = require("../../../common/prisma/prisma.service");
const admin_access_evaluator_1 = require("../admin-access.evaluator");
const admin_constants_1 = require("../admin.constants");
let AdminAuthGuard = AdminAuthGuard_1 = class AdminAuthGuard {
    constructor(configService, prisma) {
        this.configService = configService;
        this.prisma = prisma;
        this.logger = new common_1.Logger(AdminAuthGuard_1.name);
    }
    async canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const authHeader = request.headers?.authorization;
        const [type, token] = authHeader?.split(' ') ?? [];
        if (type !== 'Bearer' || !token) {
            throw new common_1.UnauthorizedException('Missing admin authorization token');
        }
        const secret = this.configService.get('ADMIN_JWT_SECRET') ||
            this.configService.get('JWT_SECRET', '');
        if (!secret) {
            throw new common_1.UnauthorizedException('Admin authentication is not configured');
        }
        let payload;
        try {
            payload = jwt.verify(token, secret);
        }
        catch (error) {
            this.logger.warn(`Invalid admin token: ${error.message}`);
            throw new common_1.UnauthorizedException('Invalid or expired admin token');
        }
        // Strict separation: never accept customer or merchant tokens
        if (payload.tokenType !== admin_constants_1.ADMIN_TOKEN_TYPE || !payload.sub) {
            throw new common_1.UnauthorizedException('Invalid token type for platform administration');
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
            throw new common_1.UnauthorizedException('Admin account not found');
        }
        if (admin.status !== 'ACTIVE') {
            throw new common_1.ForbiddenException(`Admin account is ${admin.status.toLowerCase()}`);
        }
        if (!admin.role?.isActive) {
            throw new common_1.ForbiddenException('Assigned admin role is inactive');
        }
        if (payload.tokenVersion !== admin.tokenVersion) {
            throw new common_1.UnauthorizedException('Admin session has been revoked');
        }
        if (payload.sessionId) {
            const session = await this.prisma.adminSession.findUnique({
                where: { id: payload.sessionId },
            });
            if (!session || session.adminId !== admin.id || session.revokedAt) {
                throw new common_1.UnauthorizedException('Admin session has been revoked');
            }
            await this.prisma.adminSession.update({
                where: { id: session.id },
                data: { lastActiveAt: new Date() },
            });
        }
        const requireMfaInProd = this.configService.get('NODE_ENV') === 'production' &&
            this.configService.get('ADMIN_REQUIRE_MFA', 'true') !== 'false';
        const routeUrl = request.originalUrl || request.url || '';
        const isMfaSetupRoute = routeUrl.includes('/admin/auth/mfa') || routeUrl.includes('/admin/auth/me');
        if (requireMfaInProd && admin.role.code === 'SUPER_ADMIN' && !admin.mfaEnabled && !isMfaSetupRoute) {
            throw new common_1.ForbiddenException('MFA must be enabled for privileged production Super Admin accounts');
        }
        const primaryMembership = admin.departmentMemberships?.[0] || null;
        const dept = primaryMembership?.department || null;
        const evaluatedScope = (0, admin_access_evaluator_1.evaluateAccountAccessScope)(admin);
        let effectivePermissions = admin.role.rolePermissions.map((rp) => rp.permission.key);
        if (admin.role.code !== 'SUPER_ADMIN') {
            if (!evaluatedScope.isOperational) {
                effectivePermissions = [];
            }
            else if (dept) {
                if (dept.status !== 'ACTIVE') {
                    effectivePermissions = [];
                }
                else {
                    const allowedSet = new Set(dept.allowedModules);
                    effectivePermissions = admin.role.rolePermissions
                        .filter((rp) => allowedSet.has(rp.permission.module))
                        .map((rp) => rp.permission.key);
                }
            }
        }
        const principal = {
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
};
exports.AdminAuthGuard = AdminAuthGuard;
exports.AdminAuthGuard = AdminAuthGuard = AdminAuthGuard_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService,
        prisma_service_1.PrismaService])
], AdminAuthGuard);
