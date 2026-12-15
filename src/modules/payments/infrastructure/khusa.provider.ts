import {
  CreatePaymentRequest, CreatePaymentResult, PaymentProvider, RefundResult, SettlementRow, WebhookVerification,
} from '../domain/payment.provider';
import { verifyHmacSha256 } from '../domain/signature';
import { buildCreateBody, headerValue, mapStatus, parseWebhookBody } from './khusa.mapping';

export interface KhusaOptions {
  baseUrl: string;
  apiKey: string;
  webhookSecret: string;
  timeoutMs: number;
}

/** Khusa adapter. See khusa.mapping.ts for the (assumed) API contract; adjust there once the real docs arrive. */
export class KhusaProvider extends PaymentProvider {
  readonly name = 'khusa';

  constructor(private readonly o: KhusaOptions) {
    super();
  }

  private async request<T = any>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.o.baseUrl.replace(/\/$/, '')}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.o.apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.o.timeoutMs),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Khusa ${method} ${path} answered ${res.status}: ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : ({} as T);
  }

  async createPayment(req: CreatePaymentRequest): Promise<CreatePaymentResult> {
    const r = await this.request('POST', '/payments', buildCreateBody(req));
    if (!r?.id) throw new Error('Khusa did not return a payment id');
    return {
      providerRef: String(r.id),
      checkoutUrl: r.checkout_url ?? r.checkoutUrl,
      status: mapStatus(r.status) === 'successful' ? 'successful' : 'pending',
    };
  }

  verifyWebhook(headers: Record<string, any>, rawBody: Buffer): WebhookVerification {
    const signature = headerValue(headers, 'x-khusa-signature');
    if (!verifyHmacSha256(rawBody, signature, this.o.webhookSecret)) return { valid: false, reason: 'bad signature' };
    let body: any;
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return { valid: false, reason: 'body is not JSON' };
    }
    const event = parseWebhookBody(body);
    return event ? { valid: true, event } : { valid: false, reason: 'missing reference' };
  }

  async getStatus(ref: { reference: string; providerRef?: string }) {
    const r = await this.request('GET', `/payments/${encodeURIComponent(ref.providerRef ?? ref.reference)}`);
    return { status: mapStatus(r.status), amount: r.amount === undefined ? undefined : Number(r.amount), currency: r.currency };
  }

  async refund(req: { providerRef: string; reference: string; amount: number; reason: string }): Promise<RefundResult> {
    const r = await this.request('POST', `/payments/${encodeURIComponent(req.providerRef)}/refunds`, {
      amount: req.amount, reason: req.reason, reference: req.reference,
    });
    const s = mapStatus(r.status);
    return { refundRef: String(r.id ?? req.reference), status: s === 'successful' ? 'successful' : s === 'failed' ? 'failed' : 'pending' };
  }

  async settlementReport(date: Date): Promise<SettlementRow[]> {
    const day = date.toISOString().slice(0, 10);
    const r = await this.request('GET', `/settlements?date=${day}`);
    return (r.data ?? []).map((x: any) => ({
      reference: String(x.reference), providerRef: x.id ? String(x.id) : undefined, amount: Number(x.amount),
      currency: String(x.currency), status: mapStatus(x.status), fee: x.fee === undefined ? undefined : Number(x.fee),
    }));
  }
}
