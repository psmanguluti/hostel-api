import { Migration } from '../migration.types';

/** Adds the phase 2 permissions to the default roles. Edits made by administrators are kept ($addToSet). */
const GRANTS: Record<string, string[]> = {
  hostel_manager: ['bookings:read-all', 'bookings:manage', 'invoices:read-all', 'invoices:write', 'payments:read-all', 'payments:approve', 'visitors:manage', 'leave:read-all', 'leave:manage', 'notices:write', 'reviews:moderate', 'reports:read'],
  warden: ['bookings:read-all', 'visitors:manage', 'leave:read-all', 'leave:manage', 'notices:write'],
  accommodation_officer: ['bookings:read-all', 'bookings:manage', 'invoices:read-all', 'reports:read'],
  finance_officer: ['bookings:read-all', 'invoices:read-all', 'invoices:write', 'payments:read-all', 'payments:record', 'payments:approve', 'payments:refund', 'payments:reconcile', 'reports:read'],
  security: ['visitors:manage', 'leave:read-all'],
  student: ['bookings:create', 'visitors:create', 'leave:create', 'reviews:create'],
};

const migration: Migration = {
  async up({ db, logger }) {
    const roles = db.collection('roles');
    for (const [name, perms] of Object.entries(GRANTS)) {
      await roles.updateOne({ name }, { $addToSet: { permissions: { $each: perms } }, $set: { updatedAt: new Date() } });
    }
    logger.log(`Granted phase 2 permissions to ${Object.keys(GRANTS).length} roles`);
  },
  async down({ db }) {
    for (const [name, perms] of Object.entries(GRANTS)) {
      await db.collection('roles').updateOne({ name }, { $pull: { permissions: { $in: perms } } } as any);
    }
  },
};

export default migration;
