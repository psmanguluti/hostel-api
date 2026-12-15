import { Setting, SettingScope } from './setting.entity';

export abstract class SettingRepository {
  abstract find(key: string, scope: SettingScope, scopeId?: string): Promise<Setting | null>;
  abstract list(filter: { keys?: string[]; scope?: SettingScope; scopeId?: string }): Promise<Setting[]>;
  abstract upsert(
    key: string,
    scope: SettingScope,
    scopeId: string | undefined,
    value: any,
    updatedBy?: string,
  ): Promise<Setting>;
  abstract remove(key: string, scope: SettingScope, scopeId?: string): Promise<boolean>;
}
