import { Logger } from '@nestjs/common';
import { SmsMessage, SmsProvider } from '../domain/providers';

/**
 * Generic HTTP SMS gateway adapter: POST { to, message, sender } with a Bearer key.
 * Most bulk-SMS providers (and a thin proxy in front of any of them) can accept this shape;
 * adapt only the body mapping below for a specific provider.
 */
export class HttpSmsProvider extends SmsProvider {
  constructor(private readonly url: string, private readonly apiKey: string, private readonly sender: string) {
    super();
  }
  async send(m: SmsMessage): Promise<void> {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}) },
      body: JSON.stringify({ to: m.to, message: m.message.slice(0, 480), sender: this.sender }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`SMS gateway answered ${res.status}`);
  }
}

export class LogSmsProvider extends SmsProvider {
  private readonly logger = new Logger('Sms');
  async send(m: SmsMessage): Promise<void> {
    this.logger.log(`(not sent, SMS_GATEWAY_URL is empty) to=${m.to} "${m.message.slice(0, 80)}"`);
  }
}
