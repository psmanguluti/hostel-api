import {
  BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';
import { decryptSecret, encryptSecret, generateSecret, otpauthUrl, verifyTotp } from '../../../common/utils/totp';
import { SettingsService } from '../../settings/application/settings.service';
import { PasswordService } from '../../users/application/password.service';
import { toUserView, UsersService } from '../../users/application/users.service';
import { User } from '../../users/domain/user.entity';
import { UserRepository } from '../../users/domain/user.repository';
import { ChangePasswordDto, DisableTwoFactorDto, LoginDto, RegisterDto } from './dto/auth.dto';
import { RequestMeta, TokenService } from './token.service';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const normaliseRecovery = (v: string) => v.replace(/[\s-]/g, '').toUpperCase();

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly userRepo: UserRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService,
  ) {}

  private get key() {
    return this.config.getOrThrow<string>('security.encryptionKey');
  }

  // ------------------------------------------------------------ register / login
  async register(dto: RegisterDto) {
    if (!(await this.settings.get<boolean>('auth.selfRegistration'))) {
      throw new ForbiddenException('Self registration is disabled');
    }
    const needsApproval = await this.settings.get<boolean>('auth.requireApproval');
    const user = await this.users.create(
      { ...dto, roles: ['student'] },
      { status: needsApproval ? 'pending' : 'active' },
    );
    return {
      user: toUserView(user),
      message: needsApproval ? 'Registration received. Your account is awaiting approval.' : 'Registration successful. You can now sign in.',
    };
  }

  async login(dto: LoginDto, meta: RequestMeta) {
    const user = await this.userRepo.findByIdentifier(dto.identifier);
    const invalid = new UnauthorizedException('Invalid email/phone or password');
    if (!user) throw invalid;

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      throw new HttpException('Account temporarily locked. Try again later.', HttpStatus.LOCKED);
    }
    if (!(await this.passwords.verify(user.passwordHash, dto.password))) {
      await this.recordFailedLogin(user);
      throw invalid;
    }
    if (user.status === 'pending') throw new ForbiddenException('Your account is awaiting approval');
    if (user.status !== 'active') throw new ForbiddenException('Your account is not active. Contact the hostel office.');

    if (user.twoFactorEnabled) {
      if (!dto.otp) {
        throw new HttpException(
          { statusCode: 401, error: 'Unauthorized', message: 'A two-factor code is required', code: 'TWO_FACTOR_REQUIRED' },
          HttpStatus.UNAUTHORIZED,
        );
      }
      if (!(await this.verifySecondFactor(user, dto.otp))) {
        await this.recordFailedLogin(user);
        throw new UnauthorizedException('Invalid two-factor code');
      }
    }

    await this.userRepo.update(user.id, { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() });
    const tokens = await this.tokens.issue(user, meta);
    const required = await this.settings.get<string[]>('auth.twoFactorRequiredRoles');
    return {
      ...tokens,
      user: toUserView(user),
      mustChangePassword: !!user.mustChangePassword,
      mustSetupTwoFactor: !user.twoFactorEnabled && user.roles.some((r) => required.includes(r)),
    };
  }

  async refresh(refreshToken: string, meta: RequestMeta) {
    const { user, tokens } = await this.tokens.rotate(refreshToken, meta);
    return { ...tokens, user: toUserView(user) };
  }

  async logout(refreshToken: string) {
    await this.tokens.revoke(refreshToken);
  }

  async me(userId: string) {
    return toUserView(await this.users.getById(userId));
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.users.getById(userId);
    if (!(await this.passwords.verify(user.passwordHash, dto.currentPassword))) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) throw new BadRequestException('Choose a different password');
    await this.passwords.assertPolicy(dto.newPassword);
    await this.userRepo.update(userId, {
      passwordHash: await this.passwords.hash(dto.newPassword),
      mustChangePassword: false,
    });
    await this.tokens.revokeAllForUser(userId); // sign out everywhere
  }

  // ------------------------------------------------------------ two-factor (TOTP)
  /** Step 1: create a secret. The user adds it to an authenticator app, then confirms with a code. */
  async setupTwoFactor(userId: string) {
    const user = await this.users.getById(userId);
    if (user.twoFactorEnabled) throw new BadRequestException('Two-factor authentication is already enabled');
    const secret = generateSecret();
    await this.userRepo.update(userId, { twoFactorPendingEnc: encryptSecret(secret, this.key) });
    const issuer = this.config.get<string>('security.twoFactorIssuer') ?? 'Hostel Management';
    return { secret, otpauthUrl: otpauthUrl(user.email, issuer, secret) };
  }

  /** Step 2: confirm with a code. Returns one-time recovery codes (shown only now). */
  async enableTwoFactor(userId: string, code: string) {
    const user = await this.users.getById(userId);
    if (!user.twoFactorPendingEnc) throw new BadRequestException('Start setup first (POST /auth/2fa/setup)');
    const step = verifyTotp(decryptSecret(user.twoFactorPendingEnc, this.key), code);
    if (step === null) throw new BadRequestException('That code is not correct');

    const recoveryCodes = Array.from({ length: 10 }, () => {
      const raw = randomBytes(5).toString('hex').toUpperCase();
      return `${raw.slice(0, 5)}-${raw.slice(5)}`;
    });
    await this.userRepo.update(userId, {
      twoFactorEnabled: true,
      twoFactorSecretEnc: user.twoFactorPendingEnc,
      twoFactorPendingEnc: null,
      twoFactorLastStep: step,
      recoveryCodeHashes: recoveryCodes.map((c) => sha256(normaliseRecovery(c))),
    });
    return { recoveryCodes };
  }

  async disableTwoFactor(userId: string, dto: DisableTwoFactorDto) {
    const user = await this.users.getById(userId);
    if (!user.twoFactorEnabled) throw new BadRequestException('Two-factor authentication is not enabled');
    if (!(await this.passwords.verify(user.passwordHash, dto.password))) throw new BadRequestException('Password is incorrect');
    if (!(await this.verifySecondFactor(user, dto.code))) throw new BadRequestException('That code is not correct');
    await this.userRepo.update(userId, {
      twoFactorEnabled: false, twoFactorSecretEnc: null, twoFactorPendingEnc: null, recoveryCodeHashes: [],
    });
  }

  // ------------------------------------------------------------ helpers
  /** Accepts a current TOTP code (each code works once) or an unused recovery code. */
  private async verifySecondFactor(user: User, input: string): Promise<boolean> {
    if (/^\d{6}$/.test(input)) {
      const step = verifyTotp(decryptSecret(user.twoFactorSecretEnc, this.key), input);
      if (step === null || step <= (user.twoFactorLastStep ?? 0)) return false;
      await this.userRepo.update(user.id, { twoFactorLastStep: step });
      return true;
    }
    const hash = sha256(normaliseRecovery(input));
    const remaining = (user.recoveryCodeHashes ?? []).filter((h) => h !== hash);
    if (remaining.length === (user.recoveryCodeHashes ?? []).length) return false;
    await this.userRepo.update(user.id, { recoveryCodeHashes: remaining }); // recovery codes work once
    return true;
  }

  private async recordFailedLogin(user: User) {
    const policy = await this.settings.get<{ maxAttempts: number; lockMinutes: number }>('auth.lockout');
    const failed = (user.failedLogins ?? 0) + 1;
    if (failed >= policy.maxAttempts) {
      await this.userRepo.update(user.id, { failedLogins: 0, lockedUntil: new Date(Date.now() + policy.lockMinutes * 60_000) });
    } else {
      await this.userRepo.update(user.id, { failedLogins: failed });
    }
  }
}
