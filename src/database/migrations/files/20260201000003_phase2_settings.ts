import { SETTING_DEFINITIONS } from '../../../modules/settings/domain/setting.registry';
import { Migration } from '../migration.types';

/** Inserts any setting that does not exist yet (new in phase 2). Existing values are never changed. */
const migration: Migration = {
  async up({ db, logger }) {
    const settings = db.collection('settings');
    const now = new Date();
    let added = 0;
    for (const def of SETTING_DEFINITIONS) {
      const res = await settings.updateOne(
        { key: def.key, scope: 'global', scopeId: null },
        { $setOnInsert: { value: def.default, createdAt: now, updatedAt: now } },
        { upsert: true },
      );
      if (res.upsertedCount) added++;
    }
    logger.log(`Added ${added} new default settings`);
  },
  async down({ logger }) {
    logger.warn('Settings are kept on rollback to avoid losing configuration');
  },
};

export default migration;
