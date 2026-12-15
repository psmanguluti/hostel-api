import { SETTING_DEFINITIONS, validateSettingValue } from './setting.registry';

describe('setting registry', () => {
  it('has unique keys', () => {
    const keys = SETTING_DEFINITIONS.map((d) => d.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('every default value passes its own validation', () => {
    for (const def of SETTING_DEFINITIONS) {
      const error = validateSettingValue(def, def.default);
      if (error) throw new Error(`${def.key}: ${error}`);
    }
  });

  it('rejects wrong types and invalid json shapes', () => {
    const rounding = SETTING_DEFINITIONS.find((d) => d.key === 'pricing.rounding');
    expect(validateSettingValue(rounding, { mode: 'sideways', unit: 1 })).toContain('mode');
    const flag = SETTING_DEFINITIONS.find((d) => d.key === 'features.complaints');
    expect(validateSettingValue(flag, 'yes')).toContain('true or false');
    const plans = SETTING_DEFINITIONS.find((d) => d.key === 'billing.instalmentPlans');
    expect(validateSettingValue(plans, [{ code: 'bad', parts: [{ percent: 60, dueInDays: 0 }] }])).toContain('100%');
  });
});
