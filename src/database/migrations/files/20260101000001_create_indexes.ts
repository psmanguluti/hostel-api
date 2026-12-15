import { Migration } from '../migration.types';

/** Every index the application relies on (Mongoose autoIndex is disabled on purpose). */
const INDEXES: Array<{ collection: string; spec: Record<string, 1 | -1>; options: Record<string, any> }> = [
  { collection: 'users', spec: { email: 1 }, options: { unique: true, name: 'users_email_unique' } },
  { collection: 'users', spec: { phone: 1 }, options: { unique: true, name: 'users_phone_unique', partialFilterExpression: { phone: { $type: 'string' } } } },
  { collection: 'users', spec: { roles: 1, status: 1 }, options: { name: 'users_roles_status' } },
  { collection: 'users', spec: { studentNo: 1 }, options: { name: 'users_student_no', sparse: true } },
  { collection: 'roles', spec: { name: 1 }, options: { unique: true, name: 'roles_name_unique' } },
  { collection: 'settings', spec: { key: 1, scope: 1, scopeId: 1 }, options: { unique: true, name: 'settings_key_scope_unique' } },
  { collection: 'refresh_tokens', spec: { tokenId: 1 }, options: { unique: true, name: 'refresh_token_id_unique' } },
  { collection: 'refresh_tokens', spec: { userId: 1 }, options: { name: 'refresh_token_user' } },
  { collection: 'refresh_tokens', spec: { family: 1 }, options: { name: 'refresh_token_family' } },
  { collection: 'refresh_tokens', spec: { expiresAt: 1 }, options: { name: 'refresh_token_ttl', expireAfterSeconds: 0 } },
  { collection: 'hostels', spec: { slug: 1 }, options: { unique: true, name: 'hostels_slug_unique' } },
  { collection: 'hostels', spec: { status: 1 }, options: { name: 'hostels_status' } },
  { collection: 'rooms', spec: { hostelId: 1, block: 1, number: 1 }, options: { unique: true, name: 'rooms_hostel_block_number_unique' } },
  { collection: 'rooms', spec: { hostelId: 1, category: 1, status: 1 }, options: { name: 'rooms_hostel_category_status' } },
  { collection: 'media_assets', spec: { ownerType: 1, ownerId: 1 }, options: { name: 'media_owner' } },
  { collection: 'media_assets', spec: { status: 1, createdAt: 1 }, options: { name: 'media_status_created' } },
  { collection: 'packages', spec: { code: 1 }, options: { unique: true, name: 'packages_code_unique' } },
  { collection: 'packages', spec: { hostelIds: 1, status: 1 }, options: { name: 'packages_hostel_status' } },
  { collection: 'pricing_rules', spec: { packageId: 1, active: 1 }, options: { name: 'pricing_package_active' } },
  { collection: 'pricing_rules', spec: { hostelId: 1, active: 1 }, options: { name: 'pricing_hostel_active' } },
  { collection: 'complaints', spec: { refNo: 1 }, options: { unique: true, name: 'complaints_ref_unique' } },
  { collection: 'complaints', spec: { reporterId: 1, createdAt: -1 }, options: { name: 'complaints_reporter' } },
  { collection: 'complaints', spec: { hostelId: 1, status: 1, createdAt: -1 }, options: { name: 'complaints_hostel_status' } },
  { collection: 'complaints', spec: { assigneeId: 1, status: 1 }, options: { name: 'complaints_assignee_status' } },
  { collection: 'complaints', spec: { slaDueAt: 1 }, options: { name: 'complaints_sla_due' } },
  { collection: 'fault_tickets', spec: { refNo: 1 }, options: { unique: true, name: 'faults_ref_unique' } },
  { collection: 'fault_tickets', spec: { reporterId: 1, createdAt: -1 }, options: { name: 'faults_reporter' } },
  { collection: 'fault_tickets', spec: { hostelId: 1, status: 1, createdAt: -1 }, options: { name: 'faults_hostel_status' } },
  { collection: 'fault_tickets', spec: { roomId: 1 }, options: { name: 'faults_room' } },
  { collection: 'fault_tickets', spec: { assigneeId: 1, status: 1 }, options: { name: 'faults_assignee_status' } },
  { collection: 'audit_logs', spec: { at: -1 }, options: { name: 'audit_at' } },
  { collection: 'audit_logs', spec: { actorId: 1, at: -1 }, options: { name: 'audit_actor' } },
];

const migration: Migration = {
  async up({ db, logger }) {
    for (const idx of INDEXES) {
      await db.collection(idx.collection).createIndex(idx.spec, idx.options);
    }
    logger.log(`Created ${INDEXES.length} indexes`);
  },
  async down({ db }) {
    for (const idx of INDEXES) {
      try {
        await db.collection(idx.collection).dropIndex(idx.options.name);
      } catch {
        /* index or collection missing: nothing to drop */
      }
    }
  },
};

export default migration;
