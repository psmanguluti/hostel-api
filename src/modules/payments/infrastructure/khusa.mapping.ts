import { ProviderEvent } from '../domain/payment.provider';
import { ProviderStatus } from '../domain/payment-logic';

/**
 * ====================  KHUSA CONTRACT (ASSUMED)  ====================
 * The real Khusa API documentation has not been supplied yet. Everything that depends on its field names
 * is isolated in THIS file so adapting it is a small, local change. Assumed contract:
 *
 *   POST {base}/payments            Authorization: Bearer <apiKey>
 *     { reference, amount, currency, description, customer:{name,email,phone}, return_url, callback_url, expires_at, metadata }
 *     -> { id, checkout_url, status }
 *   GET  {base}/payments/{id}       -> { id, reference, status, amount, currency }
 *   POST {base}/payments/{id}/refunds  { amount, reason, reference } -> { id, status }
 *   GET  {base}/settlements?date=YYYY-MM-DD -> { data: [{ reference, id, amount, currency, status, fee }] }
 *   Webhook: POST (our callback_url), header  x-khusa-signature = hex HMAC-SHA256(rawBody, webhookSecret)
 *     { event_id, id, reference, status, amount, currency }
 * Statuses are mapped below; unknown statuses are treated as "pending" (never as paid).
 * ====================================================================
 */

export function mapStatus(raw: unknown): ProviderStatus {
  switch (String(raw ?? '').toLowerCase()) {
    case 'paid': case 'success': case 'successful': case 'succeeded': case 'completed': case 'complete':
      return 'successful';
    case 'failed': case 'declined': case 'error': case 'rejected':
      return 'failed';
    case 'cancelled': case 'canceled': case 'abandoned':
      return 'cancelled';
    case 'expired': case 'timeout': case 'timed_out':
      return 'expired';
    default:
      return 'pending';
  }
}

export function buildCreateBody(r: {
  reference: string; amount: number; currency: string; description: string;
  customer: { name: string; email?: string; phone?: string }; returnUrl: string; callbackUrl: string; expiresAt?: Date;
  metadata?: Record<string, string>;
}) {
  return {
    reference: r.reference,
    amount: r.amount,
    currency: r.currency,
    description: r.description,
    customer: r.customer,
    return_url: r.returnUrl,
    callback_url: r.callbackUrl,
    expires_at: r.expiresAt?.toISOString(),
    metadata: r.metadata,
  };
}

/** Converts a webhook body into our event. Returns null when it lacks the fields we need. */
export function parseWebhookBody(body: any): ProviderEvent | null {
  if (!body || typeof body !== 'object' || !body.reference) return null;
  const status = mapStatus(body.status);
  const amount = body.amount === undefined ? undefined : Number(body.amount);
  return {
    eventId: String(body.event_id ?? `${body.id ?? body.reference}:${status}`),
    reference: String(body.reference),
    providerRef: body.id ? String(body.id) : undefined,
    status,
    amount: amount !== undefined && Number.isFinite(amount) ? amount : undefined,
    currency: body.currency ? String(body.currency) : undefined,
    raw: { id: body.id, status: body.status },
  };
}

export const headerValue = (headers: Record<string, any>, name: string): string | undefined => {
  const key = Object.keys(headers ?? {}).find((k) => k.toLowerCase() === name.toLowerCase());
  const v = key ? headers[key] : undefined;
  return Array.isArray(v) ? v[0] : v;
};
