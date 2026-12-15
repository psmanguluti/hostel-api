import { RefreshToken } from './refresh-token.entity';

export abstract class RefreshTokenRepository {
  abstract create(data: Partial<RefreshToken>): Promise<RefreshToken>;
  abstract findByTokenId(tokenId: string): Promise<RefreshToken | null>;
  abstract revoke(tokenId: string): Promise<void>;
  abstract revokeFamily(family: string): Promise<void>;
  abstract revokeAllForUser(userId: string): Promise<void>;
}
