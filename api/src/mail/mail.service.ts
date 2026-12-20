// Sends emails with Nodemailer. Without SMTP_HOST (local development) it creates a free
// Ethereal test inbox and logs a preview URL for every email, so you can open them in a browser.
// Callers send emails only after their database transaction has committed.
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';
import { EnvironmentVariables } from '../config/env.validation';
import {
  EmailContent,
  lowStockEmail,
  LowStockEmailItem,
  purchaseOrderEmail,
  staffInviteEmail,
} from './mail-templates';

export interface OutgoingEmail extends EmailContent {
  to: string | string[];
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter?: Promise<Transporter>;

  constructor(private readonly config: ConfigService<EnvironmentVariables, true>) {}

  /** Link into the web app, e.g. appUrl('/accept-invite?token=...'). */
  appUrl(path: string): string {
    return `${this.config.get('FRONTEND_URL', { infer: true }).replace(/\/$/, '')}${path}`;
  }

  /**
   * Sends one email and never throws. A broken SMTP server must not make a sale or a
   * purchase order fail, so errors are logged and swallowed here.
   */
  async send(email: OutgoingEmail): Promise<void> {
    try {
      const transporter = await this.getTransporter();
      const info = await transporter.sendMail({ from: this.config.get('MAIL_FROM', { infer: true }), ...email });
      const preview = nodemailer.getTestMessageUrl(info);
      if (preview) this.logger.log(`"${email.subject}" -> ${String(email.to)}\n  Preview: ${preview}`);
    } catch (error) {
      this.logger.error(`Could not send "${email.subject}" to ${String(email.to)}: ${(error as Error).message}`);
      // Forget a broken transporter so the next email tries to connect again.
      this.transporter = undefined;
    }
  }

  sendStaffInvite(to: string, params: { businessName: string; inviterName: string; token: string }) {
    const link = this.appUrl(`/accept-invite?token=${encodeURIComponent(params.token)}`);
    return this.send({ to, ...staffInviteEmail({ businessName: params.businessName, inviterName: params.inviterName, link }) });
  }

  sendPurchaseOrder(to: string, params: Parameters<typeof purchaseOrderEmail>[0]) {
    return this.send({ to, ...purchaseOrderEmail(params) });
  }

  sendLowStockAlert(to: string[], params: { businessName: string; items: LowStockEmailItem[] }) {
    return this.send({ to, ...lowStockEmail({ ...params, link: this.appUrl('/purchase-orders/new') }) });
  }

  private getTransporter(): Promise<Transporter> {
    this.transporter ??= this.createTransporter();
    return this.transporter;
  }

  private async createTransporter(): Promise<Transporter> {
    const host = this.config.get('SMTP_HOST', { infer: true });
    if (host) {
      const port = this.config.get('SMTP_PORT', { infer: true });
      const user = this.config.get('SMTP_USER', { infer: true });
      return nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: user ? { user, pass: this.config.get('SMTP_PASS', { infer: true }) } : undefined,
      });
    }

    // Tests never reach the network: the message is only turned into JSON.
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') {
      return nodemailer.createTransport({ jsonTransport: true });
    }

    const account = await nodemailer.createTestAccount();
    this.logger.log(`SMTP_HOST is empty, using the Ethereal test inbox ${account.user}`);
    return nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    });
  }
}
