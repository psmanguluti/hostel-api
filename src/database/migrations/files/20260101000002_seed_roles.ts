import { Migration } from '../migration.types';

const ROLES = [
  { name: 'super_admin', label: 'Super administrator', permissions: ['*'] },
  {
    name: 'hostel_manager', label: 'Hostel manager',
    permissions: ['users:read', 'settings:read', 'hostels:write', 'rooms:write', 'media:upload', 'media:read-any', 'media:delete',
      'packages:write', 'pricing:write', 'pricing:simulate', 'complaints:*', 'faults:*', 'audit:read'],
  },
  {
    name: 'warden', label: 'Warden',
    permissions: ['users:read', 'media:upload', 'media:read-any', 'complaints:create', 'complaints:read-all', 'complaints:manage',
      'faults:create', 'faults:read-all', 'faults:manage'],
  },
  {
    name: 'accommodation_officer', label: 'Accommodation officer',
    permissions: ['users:read', 'rooms:write', 'media:upload', 'media:read-any', 'packages:write', 'pricing:simulate'],
  },
  { name: 'finance_officer', label: 'Finance officer', permissions: ['users:read', 'pricing:write', 'pricing:simulate', 'packages:write'] },
  { name: 'maintenance', label: 'Maintenance technician', permissions: ['media:upload', 'faults:read-all', 'faults:manage'] },
  { name: 'security', label: 'Security officer', permissions: ['users:read', 'media:upload'] },
  { name: 'student', label: 'Student', permissions: ['complaints:create', 'faults:create', 'media:upload'] },
  { name: 'parent', label: 'Parent / guardian', permissions: [] },
];

const migration: Migration = {
  async up({ db, logger }) {
    const roles = db.collection('roles');
    const now = new Date();
    for (const r of ROLES) {
      // $setOnInsert keeps any later edits made by administrators
      await roles.updateOne(
        { name: r.name },
        { $setOnInsert: { label: r.label, permissions: r.permissions, system: true, createdAt: now, updatedAt: now } },
        { upsert: true },
      );
    }
    logger.log(`Seeded ${ROLES.length} default roles`);
  },
  async down({ db }) {
    await db.collection('roles').deleteMany({ system: true, name: { $in: ROLES.map((r) => r.name) } });
  },
};

export default migration;
