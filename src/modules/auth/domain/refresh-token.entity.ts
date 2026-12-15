export class RefreshToken {
  id: string;
  tokenId: string;
  userId: string;
  /** All tokens descended from one login share a family; reuse of a revoked token revokes the family. */
  family: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt?: Date;
  userAgent?: string;
  ip?: string;
}
