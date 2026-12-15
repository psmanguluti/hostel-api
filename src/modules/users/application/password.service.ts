import { BadRequestException, Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { SettingsService } from '../../settings/application/settings.service';

@Injectable()
export class PasswordService {
  constructor(private readonly settings: SettingsService) {}

  hash(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /** Enforces the configurable policy (setting "auth.passwordPolicy"). */
  async assertPolicy(password: string): Promise<void> {
    const p = await this.settings.get<any>('auth.passwordPolicy');
    const problems: string[] = [];
    if (password.length < p.minLength) problems.push(`at least ${p.minLength} characters`);
    if (p.requireUppercase && !/[A-Z]/.test(password)) problems.push('an uppercase letter');
    if (p.requireNumber && !/[0-9]/.test(password)) problems.push('a number');
    if (p.requireSymbol && !/[^A-Za-z0-9]/.test(password)) problems.push('a symbol');
    if (problems.length) throw new BadRequestException(`Password must contain ${problems.join(', ')}`);
  }
}
