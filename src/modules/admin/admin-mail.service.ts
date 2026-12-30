import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface AdminInvitationEmailPayload {
  toEmail: string;
  inviteeName: string;
  inviterName: string;
  inviterEmail: string;
  departmentName: string;
  roleName: string;
  acceptUrl: string;
  expiresAt: Date;
  personalMessage?: string | null;
}

@Injectable()
export class AdminMailService {
  private readonly logger = new Logger(AdminMailService.name);

  constructor(private readonly configService: ConfigService) {}

  getPortalBaseUrl(): string {
    return (
      this.configService.get<string>('ADMIN_PORTAL_URL') ||
      this.configService.get<string>('FRONTEND_ADMIN_URL') ||
      'http://localhost:4001'
    ).replace(/\/+$/, '');
  }

  isSmtpConfigured(): boolean {
    const host = this.configService.get<string>('SMTP_HOST');
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');
    return Boolean(host && user && pass);
  }

  buildInvitationHtml(payload: AdminInvitationEmailPayload): string {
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
            ${
              payload.personalMessage
                ? `<div style="border-left:3px solid #FF6325; padding:8px 12px; background:#FFF5F0; margin-bottom:16px; font-size:13px;">${this.escapeHtml(payload.personalMessage)}</div>`
                : ''
            }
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

  async sendInvitationEmail(
    payload: AdminInvitationEmailPayload,
  ): Promise<{ status: 'NOT_CONFIGURED' | 'SENT' | 'FAILED'; error?: string }> {
    if (!this.isSmtpConfigured()) {
      return {
        status: 'NOT_CONFIGURED',
        error: 'SMTP credentials are not configured in backend environment.',
      };
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const nodemailer = require('nodemailer');
      const port = Number(this.configService.get<string>('SMTP_PORT') || 587);
      const transporter = nodemailer.createTransport({
        host: this.configService.get<string>('SMTP_HOST'),
        port,
        secure: port === 465,
        auth: {
          user: this.configService.get<string>('SMTP_USER'),
          pass: this.configService.get<string>('SMTP_PASS'),
        },
      });

      const from =
        this.configService.get<string>('SMTP_FROM') ||
        this.configService.get<string>('SMTP_USER');

      await transporter.sendMail({
        from,
        to: payload.toEmail,
        subject: `You are invited to BOKSPOT Admin Console (${payload.roleName})`,
        html: this.buildInvitationHtml(payload),
      });

      return { status: 'SENT' };
    } catch (err: any) {
      this.logger.warn(`Invitation email delivery failed for ${payload.toEmail}: ${err?.message}`);
      return {
        status: 'FAILED',
        error: err?.message || 'SMTP delivery failed',
      };
    }
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}

