import { SETTING_DEFINITIONS } from '../../../modules/settings/domain/setting.registry';
import { Migration } from '../migration.types';

const migration: Migration = {
  async up({ db, logger }) {
    const settings = db.collection('settings');
    const now = new Date();
    for (const def of SETTING_DEFINITIONS) {
      // Only insert when missing so administrator changes are never overwritten
      await settings.updateOne(
        { key: def.key, scope: 'global', scopeId: null },
        { $setOnInsert: { value: def.default, createdAt: now, updatedAt: now } },
        { upsert: true },
      );
    }
    logger.log(`Seeded ${SETTING_DEFINITIONS.length} default settings`);
  },
  async down({ logger }) {
    logger.warn('Seeded settings are kept on rollback to avoid losing configuration');
  },
};

export default migration;
