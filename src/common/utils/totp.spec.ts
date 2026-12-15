import { base32Decode, base32Encode, decryptSecret, encryptSecret, generateSecret, hotp, totp, verifyTotp } from './totp';

describe('totp', () => {
  const ascii = Buffer.from('12345678901234567890');

  it('matches the RFC 6238 test vectors (SHA1)', () => {
    expect(hotp(ascii, Math.floor(59 / 30), 8)).toBe('94287082');
    expect(hotp(ascii, Math.floor(1111111109 / 30), 8)).toBe('07081804');
    expect(hotp(ascii, Math.floor(2000000000 / 30), 8)).toBe('69279037');
  });

  it('base32 round trips', () => {
    const s = generateSecret();
    expect(base32Encode(base32Decode(s))).toBe(s);
    expect(base32Encode(ascii)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });

  it('verifies the current code and tolerates one step of drift', () => {
    const secret = base32Encode(ascii);
    const now = 1_700_000_000_000;
    const code = totp(secret, now);
    expect(verifyTotp(secret, code, 1, now) !== null).toBe(true);
    expect(verifyTotp(secret, code, 1, now + 30_000) !== null).toBe(true);
    expect(verifyTotp(secret, code, 1, now + 120_000)).toBe(null);
    expect(verifyTotp(secret, '12345', 1, now)).toBe(null);
  });

  it('returns the matched step so a code cannot be replayed', () => {
    const secret = base32Encode(ascii);
    const now = 1_700_000_000_000;
    expect(verifyTotp(secret, totp(secret, now), 1, now)).toBe(Math.floor(now / 1000 / 30));
  });

  it('encrypts and decrypts secrets, and detects tampering', () => {
    const blob = encryptSecret('JBSWY3DPEHPK3PXP', 'a-long-application-key-123456789');
    expect(decryptSecret(blob, 'a-long-application-key-123456789')).toBe('JBSWY3DPEHPK3PXP');
    let failed = false;
    try { decryptSecret(blob, 'wrong-key-wrong-key-wrong-key-1'); } catch { failed = true; }
    expect(failed).toBe(true);
  });
});
