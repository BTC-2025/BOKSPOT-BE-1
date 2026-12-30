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
var AdminMailService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminMailService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
let AdminMailService = AdminMailService_1 = class AdminMailService {
    constructor(configService) {
        this.configService = configService;
        this.logger = new common_1.Logger(AdminMailService_1.name);
    }
    getPortalBaseUrl() {
        return (this.configService.get('ADMIN_PORTAL_URL') ||
            this.configService.get('FRONTEND_ADMIN_URL') ||
            'http://localhost:4001').replace(/\/+$/, '');
    }
    isSmtpConfigured() {
        const host = this.configService.get('SMTP_HOST');
        const user = this.configService.get('SMTP_USER');
        const pass = this.configService.get('SMTP_PASS');
        return Boolean(host && user && pass);
    }
    buildInvitationHtml(payload) {
        const expiryIst = payload.expiresAt.toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            dateStyle: 'medium',
            timeStyle: 'short',
        });
        return `
      <div style="font-family: Inter, Arial, sans-serif; background:#F8FAFC; padding:32px 16px; color:#0A3161;">
        <div style="max-width:560px; margin:0 auto; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:16px; overflow:hidden;">
          <div style="background:#FF5201; padding:20px 24px; color:#FFFFFF;">
            <div style="font-size:18px; font-weight:800; letter-spacing:0.3px;">BOKSPOT Admin Console</div>
            <div style="font-size:12px; opacity:0.92; margin-top:2px;">Platform Administration Invitation</div>
          </div>
          <div style="padding:24px; font-size:14px; line-height:1.6;">
            <p style="margin:0 0 12px;">Hello <strong>${this.escapeHtml(payload.inviteeName)}</strong>,</p>
            <p style="margin:0 0 16px;">
              <strong>${this.escapeHtml(payload.inviterName)}</strong> (${this.escapeHtml(payload.inviterEmail)})
              has invited you to join the BOKSPOT Admin Console.
            </p>
            <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:14px 16px; margin-bottom:16px; font-size:13px;">
              <div><strong>Department:</strong> ${this.escapeHtml(payload.departmentName)}</div>
              <div><strong>Assigned Role:</strong> ${this.escapeHtml(payload.roleName)}</div>
              <div><strong>Expires:</strong> ${this.escapeHtml(expiryIst)} IST</div>
            </div>
            ${payload.personalMessage
            ? `<div style="border-left:3px solid #FF6325; padding:8px 12px; background:#FFF5F0; margin-bottom:16px; font-size:13px;">${this.escapeHtml(payload.personalMessage)}</div>`
            : ''}
            <div style="margin:20px 0;">
              <a href="${this.escapeHtml(payload.acceptUrl)}" style="display:inline-block; background:#FF6325; color:#FFFFFF; text-decoration:none; font-weight:700; padding:12px 22px; border-radius:10px; font-size:14px;">
                Accept Invitation
              </a>
            </div>
            <p style="font-size:12px; color:#64748B; margin:16px 0 0;">
              Security notice: This single-use invitation link expires on ${this.escapeHtml(expiryIst)} IST.
              Never share this link or your password with anyone.
            </p>
          </div>
        </div>
      </div>
    `;
    }
    async sendInvitationEmail(payload) {
        if (!this.isSmtpConfigured()) {
            return {
                status: 'NOT_CONFIGURED',
                error: 'SMTP credentials are not configured in backend environment.',
            };
        }
        try {
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const nodemailer = require('nodemailer');
            const port = Number(this.configService.get('SMTP_PORT') || 587);
            const transporter = nodemailer.createTransport({
                host: this.configService.get('SMTP_HOST'),
                port,
                secure: port === 465,
                auth: {
                    user: this.configService.get('SMTP_USER'),
                    pass: this.configService.get('SMTP_PASS'),
                },
            });
            const from = this.configService.get('SMTP_FROM') ||
                this.configService.get('SMTP_USER');
            await transporter.sendMail({
                from,
                to: payload.toEmail,
                subject: `You are invited to BOKSPOT Admin Console (${payload.roleName})`,
                html: this.buildInvitationHtml(payload),
            });
            return { status: 'SENT' };
        }
        catch (err) {
            this.logger.warn(`Invitation email delivery failed for ${payload.toEmail}: ${err?.message}`);
            return {
                status: 'FAILED',
                error: err?.message || 'SMTP delivery failed',
            };
        }
    }
    escapeHtml(str) {
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
};
exports.AdminMailService = AdminMailService;
exports.AdminMailService = AdminMailService = AdminMailService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], AdminMailService);
