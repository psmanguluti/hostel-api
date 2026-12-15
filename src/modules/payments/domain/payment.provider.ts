import { ProviderStatus } from './payment-logic';

export interface CreatePaymentRequest {
  /** Our unique merchant reference (idempotency key at the gateway). */
  reference: string;
  amount: number;
  currency: string;
  description: string;
  customer: { name: string; email?: string; phone?: string };
  returnUrl: string;
  callbackUrl: string;
  expiresAt?: Date;
  metadata?: Record<string, string>;
}
export interface CreatePaymentResult {
  providerRef: string;
  checkoutUrl?: string;
  status: 'pending' | 'successful';
}
export interface ProviderEvent {
  /** Unique per event: used to ignore repeated deliveries. */
  eventId: string;
  reference: string;
  providerRef?: string;
  status: ProviderStatus;
  amount?: number;
  currency?: string;
  raw?: any;
}
export interface WebhookVerification {
  valid: boolean;
  event?: ProviderEvent;
  reason?: string;
}
export interface SettlementRow {
  reference: string;
  providerRef?: string;
  amount: number;
  currency: string;
  status: ProviderStatus;
  fee?: number;
}
export interface RefundResult {
  refundRef: string;
  status: 'pending' | 'successful' | 'failed';
}

/**
 * Port for an online payment gateway. The business code only knows this interface; the Khusa specifics
 * live in one adapter file, and a mock adapter keeps development and tests independent of the gateway.
 */
export abstract class PaymentProvider {
  abstract readonly name: string;
  abstract createPayment(req: CreatePaymentRequest): Promise<CreatePaymentResult>;
  /** Must verify authenticity using the RAW body. Never trust an unsigned webhook. */
  abstract verifyWebhook(headers: Record<string, any>, rawBody: Buffer): WebhookVerification;
  abstract getStatus(ref: { reference: string; providerRef?: string }): Promise<{ status: ProviderStatus; amount?: number; currency?: string }>;
  abstract refund(req: { providerRef: string; reference: string; amount: number; reason: string }): Promise<RefundResult>;
  abstract settlementReport(date: Date): Promise<SettlementRow[]>;
}
