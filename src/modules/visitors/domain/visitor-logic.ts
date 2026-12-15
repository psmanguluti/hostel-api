import { randomInt } from 'crypto';

/** Crockford style alphabet without look-alikes (no 0/O, 1/I/L, U). */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Pass code the visitor shows at the gate (typed or as a QR payload), e.g. K7M2-Q9XB. */
export function generatePassCode(length = 8): string {
  let code = '';
  for (let i = 0; i < length; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

export const normalisePassCode = (input: string): string => {
  const c = (input ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
};

/** The time window in which a pass may be used at the gate. */
export function passWindow(pass: { expectedAt: Date; expectedUntil?: Date }, validityHours: number) {
  const from = new Date(new Date(pass.expectedAt).getTime() - 2 * 3_600_000);
  const to = pass.expectedUntil ? new Date(pass.expectedUntil) : new Date(new Date(pass.expectedAt).getTime() + validityHours * 3_600_000);
  return { from, to };
}

const clean = (s?: string) => (s ?? '').replace(/[\s-]/g, '').toLowerCase();

export interface BlacklistEntry { idNumber?: string; phone?: string; hostelId?: string | null }

/** A visitor is barred when their ID number or phone matches an entry for this hostel (or a global entry). */
export function isBlacklisted(entries: BlacklistEntry[], visitor: { idNumber?: string; phone?: string }, hostelId: string): boolean {
  return entries.some((e) => {
    if (e.hostelId && e.hostelId !== hostelId) return false;
    return (!!clean(e.idNumber) && clean(e.idNumber) === clean(visitor.idNumber)) || (!!clean(e.phone) && clean(e.phone) === clean(visitor.phone));
  });
}
