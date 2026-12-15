import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { EmailMessage, EmailProvider } from '../domain/providers';

export class SmtpEmailProvider extends EmailProvider {
  private readonly transporter: any;
  constructor(
    cfg: { host: string; port: number; secure: boolean; user: string; pass: string },
    private readonly from: string,
  ) {
    super();
    this.transporter = nodemailer.createTransport({
      host: cfg.host, port: cfg.port, secure: cfg.secure,
      auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    });
  }
  async send(m: EmailMessage): Promise<void> {
    await this.transporter.sendMail({ from: this.from, to: m.to, subject: m.subject, text: m.text });
  }
}

/** Development fallback: writes the e-mail to the log instead of sending it. */
export class LogEmailProvider extends EmailProvider {
  private readonly logger = new Logger('Email');
  async send(m: EmailMessage): Promise<void> {
    this.logger.log(`(not sent, SMTP_HOST is empty) to=${m.to} subject="${m.subject}"`);
  }
}
