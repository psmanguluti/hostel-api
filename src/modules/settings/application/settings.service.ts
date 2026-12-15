import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Setting, SettingScope } from '../domain/setting.entity';
import { SettingRepository } from '../domain/setting.repository';
import {
  SETTING_DEFINITIONS,
  SETTING_DEFINITION_MAP,
  validateSettingValue,
} from '../domain/setting.registry';

/**
 * Resolves configuration at runtime: hostel override > global value > registry default.
 * Values are cached for a short time and the cache is invalidated on every write.
 */
@Injectable()
export class SettingsService {
  private readonly cache = new Map<string, { value: any; expires: number }>();
  private readonly ttlMs: number;

  constructor(
    private readonly repo: SettingRepository,
    config: ConfigService,
  ) {
    this.ttlMs = config.get<number>('settingsCacheTtlMs') ?? 30000;
  }

  definitions() {
    return SETTING_DEFINITIONS;
  }

  async get<T = any>(key: string, hostelId?: string): Promise<T> {
    const def = SETTING_DEFINITION_MAP[key];
    if (!def) throw new NotFoundException(`Unknown setting "${key}"`);

    const cacheKey = `${key}|${hostelId ?? ''}`;
    const hit = this.cache.get(cacheKey);
    if (hit && hit.expires > Date.now()) return hit.value as T;

    const resolved = await this.resolve(key, hostelId);
    this.cache.set(cacheKey, { value: resolved.value, expires: Date.now() + this.ttlMs });
    return resolved.value as T;
  }

  async isEnabled(feature: string, hostelId?: string): Promise<boolean> {
    return !!(await this.get<boolean>(`features.${feature}`, hostelId));
  }

  /** Effective value and where it came from. */
  async resolve(key: string, hostelId?: string): Promise<{ value: any; source: 'default' | SettingScope }> {
    const def = SETTING_DEFINITION_MAP[key];
    if (!def) throw new NotFoundException(`Unknown setting "${key}"`);
    if (hostelId && def.scopes.includes('hostel')) {
      const override = await this.repo.find(key, 'hostel', hostelId);
      if (override) return { value: override.value, source: 'hostel' };
    }
    const global = await this.repo.find(key, 'global');
    if (global) return { value: global.value, source: 'global' };
    return { value: def.default, source: 'default' };
  }

  async listEffective(group?: string, hostelId?: string) {
    const defs = SETTING_DEFINITIONS.filter((d) => !group || d.group === group);
    return Promise.all(
      defs.map(async (d) => {
        const r = await this.resolve(d.key, hostelId);
        return { key: d.key, group: d.group, type: d.type, description: d.description, scopes: d.scopes, value: r.value, source: r.source };
      }),
    );
  }

  async set(
    key: string,
    value: any,
    scope: SettingScope = 'global',
    scopeId: string | undefined,
    updatedBy?: string,
  ): Promise<Setting> {
    const def = SETTING_DEFINITION_MAP[key];
    if (!def) throw new NotFoundException(`Unknown setting "${key}"`);
    if (!def.scopes.includes(scope)) throw new BadRequestException(`"${key}" cannot be set at ${scope} level`);
    if (scope === 'hostel' && !scopeId) throw new BadRequestException('scopeId (hostel id) is required for hostel scope');
    const error = validateSettingValue(def, value);
    if (error) throw new BadRequestException(`Invalid value for "${key}": ${error}`);
    const saved = await this.repo.upsert(key, scope, scope === 'hostel' ? scopeId : undefined, value, updatedBy);
    this.invalidate(key);
    return saved;
  }

  async reset(key: string, scope: SettingScope = 'global', scopeId?: string): Promise<void> {
    if (!SETTING_DEFINITION_MAP[key]) throw new NotFoundException(`Unknown setting "${key}"`);
    await this.repo.remove(key, scope, scope === 'hostel' ? scopeId : undefined);
    this.invalidate(key);
  }

  private invalidate(key: string) {
    for (const k of this.cache.keys()) if (k.startsWith(`${key}|`)) this.cache.delete(k);
  }
}
