import { createHmac, timingSafeEqual } from 'crypto';

export const hmacSha256Hex = (body: Buffer | string, secret: string): string =>
  createHmac('sha256', secret).update(body).digest('hex');

/** Constant-time check of a hex HMAC-SHA256 signature over the RAW request body. */
export function verifyHmacSha256(body: Buffer | string, signature: string | undefined, secret: string): boolean {
  if (!signature || !secret) return false;
  const given = Buffer.from(signature.trim().replace(/^sha256=/i, '').toLowerCase(), 'utf8');
  const expected = Buffer.from(hmacSha256Hex(body, secret), 'utf8');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
