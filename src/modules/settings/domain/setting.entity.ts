export type SettingScope = 'global' | 'hostel';

export class Setting {
  id: string;
  key: string;
  scope: SettingScope;
  /** Hostel id when scope is "hostel". */
  scopeId?: string;
  value: any;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
