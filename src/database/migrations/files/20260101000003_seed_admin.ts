import * as argon2 from 'argon2';
import { Migration } from '../migration.types';

const migration: Migration = {
  async up({ db, env, logger }) {
    const email = (env.ADMIN_EMAIL ?? 'admin@hostel.local').toLowerCase();
    const password = env.ADMIN_PASSWORD ?? 'ChangeMe123!';
    const users = db.collection('users');
    if (await users.findOne({ email })) {
      logger.log(`Admin ${email} already exists`);
      return;
    }
    const now = new Date();
    await users.insertOne({
      email,
      fullName: env.ADMIN_NAME ?? 'System Administrator',
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      roles: ['super_admin'],
      status: 'active',
      failedLogins: 0,
      mustChangePassword: true, // the seeded password must be changed at first login
      customFields: {},
      createdAt: now,
      updatedAt: now,
    });
    logger.log(`Created super admin ${email} (password change required at first login)`);
  },
  async down({ db, env }) {
    await db.collection('users').deleteOne({ email: (env.ADMIN_EMAIL ?? 'admin@hostel.local').toLowerCase() });
  },
};

export default migration;
