/* Migration CLI:  npm run migration:status | migration:up | migration:down [steps] | migration:create <name> */
import 'dotenv/config';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import mongoose from 'mongoose';
import { MigrationRunner } from './migrations/migration-runner';

const logger = {
  log: (m: string) => console.log(m),
  warn: (m: string) => console.warn(m),
  error: (m: string) => console.error(m),
};

async function main() {
  const [command, arg] = process.argv.slice(2);

  if (command === 'create') {
    if (!arg || !/^[a-z0-9_]+$/.test(arg)) {
      console.error('Usage: npm run migration:create <snake_case_name>');
      process.exit(1);
    }
    const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
    const dir = join(__dirname, '..', '..', 'src', 'database', 'migrations', 'files');
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const file = join(dir, `${stamp}_${arg}.ts`);
    writeFileSync(
      file,
      `import { Migration } from '../migration.types';\n\nconst migration: Migration = {\n  async up({ db, logger }) {\n    // TODO: write the change\n  },\n  async down({ db, logger }) {\n    // TODO: undo the change\n  },\n};\n\nexport default migration;\n`,
    );
    console.log(`Created ${file}`);
    return;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  const connection = await mongoose.createConnection(uri).asPromise();
  const runner = new MigrationRunner({ db: connection.db, env: process.env, logger });
  try {
    switch (command) {
      case 'up': await runner.up(); break;
      case 'down': await runner.down(arg ? parseInt(arg, 10) : 1); break;
      case 'status':
        for (const row of await runner.status()) {
          console.log(`${row.applied ? '[x]' : '[ ]'} ${row.name}${row.appliedAt ? '  ' + row.appliedAt.toISOString() : ''}`);
        }
        break;
      default:
        console.log('Commands: status | up | down [steps] | create <name>');
    }
  } finally {
    await connection.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
