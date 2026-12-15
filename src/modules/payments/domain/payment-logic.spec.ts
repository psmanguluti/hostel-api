import { allocateAcrossInvoices, allocateRefund, nextPaymentStatus } from './payment-logic';
import { hmacSha256Hex, verifyHmacSha256 } from './signature';
import { headerValue, mapStatus, parseWebhookBody } from '../infrastructure/khusa.mapping';

describe('payment state machine', () => {
  it('moves in-flight payments to the reported status', () => {
    expect(nextPaymentStatus('pending', 'successful')).toEqual({ status: 'successful', changed: true });
    expect(nextPaymentStatus('initiated', 'failed')).toEqual({ status: 'failed', changed: true });
    expect(nextPaymentStatus('pending', 'pending').changed).toBe(false);
  });
  it('accepts money that arrives after we gave up, and flags it', () => {
    expect(nextPaymentStatus('expired', 'successful')).toEqual({ status: 'successful', changed: true, anomaly: 'late_success' });
    expect(nextPaymentStatus('failed', 'successful').anomaly).toBe('late_success');
  });
  it('never undoes money that is already in', () => {
    expect(nextPaymentStatus('successful', 'failed')).toEqual({ status: 'successful', changed: false, anomaly: 'conflicting_event' });
    expect(nextPaymentStatus('successful', 'successful').changed).toBe(false);
    expect(nextPaymentStatus('refunded', 'cancelled').changed).toBe(false);
  });
  it('ignores events for payments waiting on a person', () => {
    expect(nextPaymentStatus('pending_approval', 'successful').changed).toBe(false);
  });
});

describe('allocation', () => {
  it('pays the earliest due invoice first and reports what does not fit', () => {
    const r = allocateAcrossInvoices(
      [{ id: 'b', due: new Date('2026-10-01'), outstanding: 300 }, { id: 'a', due: new Date('2026-09-01'), outstanding: 200 }],
      600,
    );
    expect(r.allocations.map((x) => [x.invoiceId, x.amount])).toEqual([['a', 200], ['b', 300]]);
    expect(r.unallocated).toBe(100);
  });
  it('splits a refund over allocations newest first without exceeding them', () => {
    const base = [{ invoiceId: 'a', amount: 200, refunded: 0 }, { invoiceId: 'b', amount: 300, refunded: 0 }];
    const r = allocateRefund(base, 350);
    expect(r.reversals.map((x) => [x.invoiceId, x.amount])).toEqual([['b', 300], ['a', 50]]);
    expect(r.allocations.map((a) => a.refunded)).toEqual([50, 300]);
    expect(allocateRefund(r.allocations, 200).reversals).toEqual([{ invoiceId: 'a', amount: 150 }]);
  });
});

describe('webhook signature', () => {
  const secret = 'whsec_test_secret_123456';
  const body = Buffer.from(JSON.stringify({ reference: 'PAY-1', status: 'paid' }));
  it('accepts a correct signature and rejects tampering', () => {
    const sig = hmacSha256Hex(body, secret);
    expect(verifyHmacSha256(body, sig, secret)).toBe(true);
    expect(verifyHmacSha256(body, `sha256=${sig}`, secret)).toBe(true);
    expect(verifyHmacSha256(Buffer.from('{"reference":"PAY-1","status":"failed"}'), sig, secret)).toBe(false);
    expect(verifyHmacSha256(body, sig, 'another-secret-value-123')).toBe(false);
    expect(verifyHmacSha256(body, undefined, secret)).toBe(false);
    expect(verifyHmacSha256(body, sig, '')).toBe(false);
  });
});

describe('khusa mapping (assumed contract)', () => {
  it('maps statuses, treating unknown values as pending', () => {
    expect(mapStatus('PAID')).toBe('successful');
    expect(mapStatus('declined')).toBe('failed');
    expect(mapStatus('canceled')).toBe('cancelled');
    expect(mapStatus('whatever')).toBe('pending');
    expect(mapStatus(undefined)).toBe('pending');
  });
  it('parses webhook bodies and rejects incomplete ones', () => {
    const e = parseWebhookBody({ event_id: 'evt_1', id: 'k_9', reference: 'PAY-2026-000001', status: 'paid', amount: '450000', currency: 'MWK' });
    expect(e.eventId).toBe('evt_1');
    expect(e.status).toBe('successful');
    expect(e.amount).toBe(450000);
    expect(parseWebhookBody({ status: 'paid' })).toBe(null);
    expect(parseWebhookBody({ id: 'k_1', reference: 'R', status: 'paid' }).eventId).toBe('k_1:successful');
  });
  it('reads headers case-insensitively', () => {
    expect(headerValue({ 'X-Khusa-Signature': 'abc' }, 'x-khusa-signature')).toBe('abc');
  });
});
