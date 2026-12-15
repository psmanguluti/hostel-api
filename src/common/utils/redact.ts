const SENSITIVE = /pass(word)?|token|secret|authorization|otp|pin|cvv|card/i;

/** Deep-copies an object replacing sensitive values; used by the audit log. */
export function redact(value: any, depth = 0): any {
  if (value === null || typeof value !== 'object' || depth > 5) return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE.test(k) ? '[REDACTED]' : redact(v, depth + 1);
  }
  return out;
}
