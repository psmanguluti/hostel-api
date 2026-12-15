import { BadRequestException, Injectable } from '@nestjs/common';
import { SettingsService } from './settings.service';

export type CustomFieldEntity = 'hostel' | 'room' | 'complaint' | 'fault' | 'user' | 'package';

/**
 * Validates admin-defined extra fields (settings key "customFields.<entity>").
 * Unknown keys are dropped; values are type-checked; required fields are enforced.
 */
@Injectable()
export class CustomFieldsService {
  constructor(private readonly settings: SettingsService) {}

  async validate(
    entity: CustomFieldEntity,
    values: Record<string, any> | undefined,
    hostelId?: string,
  ): Promise<Record<string, any>> {
    const defs = await this.settings.get<any[]>(`customFields.${entity}`, hostelId);
    const input = values ?? {};
    const out: Record<string, any> = {};
    const errors: string[] = [];

    for (const d of defs) {
      const label = d.label ?? d.key;
      const v = input[d.key];
      if (v === undefined || v === null || v === '') {
        if (d.required) errors.push(`${label} is required`);
        continue;
      }
      switch (d.type) {
        case 'number':
          if (typeof v !== 'number' || Number.isNaN(v)) errors.push(`${label} must be a number`);
          else out[d.key] = v;
          break;
        case 'boolean':
          if (typeof v !== 'boolean') errors.push(`${label} must be true or false`);
          else out[d.key] = v;
          break;
        case 'date':
          if (Number.isNaN(Date.parse(v))) errors.push(`${label} must be a date`);
          else out[d.key] = new Date(v).toISOString();
          break;
        case 'select':
          if (!d.options.includes(v)) errors.push(`${label} must be one of: ${d.options.join(', ')}`);
          else out[d.key] = v;
          break;
        default:
          if (typeof v !== 'string') errors.push(`${label} must be text`);
          else out[d.key] = v.slice(0, 1000);
      }
    }
    if (errors.length) throw new BadRequestException(errors);
    return out;
  }
}
