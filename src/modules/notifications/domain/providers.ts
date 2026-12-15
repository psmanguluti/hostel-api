export interface EmailMessage { to: string; subject: string; text: string }
export interface SmsMessage { to: string; message: string }

/** Port: how e-mails leave the system (SMTP, or a log in development). */
export abstract class EmailProvider {
  abstract send(message: EmailMessage): Promise<void>;
}
/** Port: how SMS messages leave the system (an HTTP gateway, or a log in development). */
export abstract class SmsProvider {
  abstract send(message: SmsMessage): Promise<void>;
}
