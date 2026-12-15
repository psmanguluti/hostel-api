import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { ttlToSeconds } from '../../../common/utils/ttl';
import { RolesService } from '../../roles/application/roles.service';
import { SettingsService } from '../../settings/application/settings.service';
import { User } from '../../users/domain/user.entity';
import { UserRepository } from '../../users/domain/user.repository';
import { RefreshTokenRepository } from '../domain/refresh-token.repository';
import { TokenResponse } from './dto/auth.dto';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly roles: RolesService,
    private readonly tokens: RefreshTokenRepository,
    private readonly users: UserRepository,
    private readonly settings: SettingsService,
  ) {}

  /** Issues an access token (short lived) and a rotating refresh token (stored hashed). */
  async issue(user: User, meta: RequestMeta, family?: string): Promise<TokenResponse> {
    const permissions = await this.roles.permissionsFor(user.roles);
    const globalRoles = await this.settings.get<string[]>('access.globalRoles');
    const globalScope = permissions.includes('*') || user.roles.some((r) => globalRoles.includes(r));
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      roles: user.roles,
      permissions,
      hostelIds: user.hostelIds ?? [],
      globalScope,
    });

    const tokenId = randomUUID();
    const secret = randomBytes(32).toString('base64url');
    const days = this.config.get<number>('jwt.refreshTtlDays') ?? 30;
    await this.tokens.create({
      tokenId,
      userId: user.id,
      family: family ?? randomUUID(),
      tokenHash: sha256(secret),
      expiresAt: new Date(Date.now() + days * 86400_000),
      ip: meta.ip,
      userAgent: meta.userAgent?.slice(0, 200),
    });

    return {
      accessToken,
      refreshToken: `${tokenId}.${secret}`,
      tokenType: 'Bearer',
      expiresIn: ttlToSeconds(this.config.get<string>('jwt.accessTtl') ?? '15m'),
    };
  }

  /** Validates a refresh token, revokes it and returns a new pair (rotation + reuse detection). */
  async rotate(refreshToken: string, meta: RequestMeta): Promise<{ user: User; tokens: TokenResponse }> {
    const [tokenId, secret] = (refreshToken ?? '').split('.');
    if (!tokenId || !secret) throw new UnauthorizedException('Invalid refresh token');

    const record = await this.tokens.findByTokenId(tokenId);
    if (!record) throw new UnauthorizedException('Invalid refresh token');

    if (record.revokedAt) {
      // A revoked token being presented again means it may have been stolen: kill the whole family.
      await this.tokens.revokeFamily(record.family);
      throw new UnauthorizedException('Refresh token reuse detected. Please sign in again.');
    }
    if (record.expiresAt.getTime() < Date.now()) throw new UnauthorizedException('Refresh token expired');

    const a = Buffer.from(sha256(secret));
    const b = Buffer.from(record.tokenHash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException('Invalid refresh token');

    const user = await this.users.findById(record.userId);
    if (!user || user.status !== 'active') throw new UnauthorizedException('Account is not active');

    await this.tokens.revoke(tokenId);
    return { user, tokens: await this.issue(user, meta, record.family) };
  }

  async revoke(refreshToken: string): Promise<void> {
    const [tokenId] = (refreshToken ?? '').split('.');
    if (tokenId) await this.tokens.revoke(tokenId);
  }

  revokeAllForUser(userId: string) {
    return this.tokens.revokeAllForUser(userId);
  }
}
