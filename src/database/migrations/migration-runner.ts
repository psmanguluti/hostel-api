import { existsSync, readdirSync } from 'fs';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import {
  Db,
  LoadedMigration,
  MigrationContext,
  MigrationLogger,
  MigrationStatusRow,
} from './migration.types';

const FILE_PATTERN = /^\d{14}_[a-z0-9_]+\.(ts|js)$/;

export interface RunnerOptions {
  db: Db;
  env: NodeJS.ProcessEnv;
  logger: MigrationLogger;
  /** Directory containing migration files. Defaults to ./files next to this file. */
  directory?: string;
  /** A lock older than this is considered abandoned (crashed process). */
  lockTtlMs?: number;
  /** How long to wait for another instance that is migrating. */
  lockWaitMs?: number;
}

/**
 * Small, dependency free migration runner for MongoDB.
 *  - discovers files automatically (sorted by timestamp prefix)
 *  - records applied migrations in the "migrations_changelog" collection
 *  - uses a lock document so several API instances can start at once safely
 */
export class MigrationRunner {
  private readonly owner = randomUUID();
  private readonly dir: string;
  private readonly lockTtlMs: number;
  private readonly lockWaitMs: number;

  constructor(private readonly opts: RunnerOptions) {
    this.dir = opts.directory ?? join(__dirname, 'files');
    this.lockTtlMs = opts.lockTtlMs ?? 10 * 60_000;
    this.lockWaitMs = opts.lockWaitMs ?? 120_000;
  }

  private get changelog() {
    return this.opts.db.collection('migrations_changelog');
  }
  private get locks() {
    return this.opts.db.collection('migrations_lock');
  }
  private get ctx(): MigrationContext {
    return { db: this.opts.db, env: this.opts.env, logger: this.opts.logger };
  }

  /** Loads migration modules from disk in order. */
  load(): LoadedMigration[] {
    if (!existsSync(this.dir)) return [];
    const runningTs = extname(__filename) === '.ts';
    return readdirSync(this.dir)
      .filter((f) => FILE_PATTERN.test(f) && !f.endsWith('.d.ts'))
      .filter((f) => (runningTs ? f.endsWith('.ts') : f.endsWith('.js')))
      .sort()
      .map((file) => {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const mod = require(join(this.dir, file));
        const migration = mod.default ?? mod.migration;
        if (!migration || typeof migration.up !== 'function') {
          throw new Error(`Migration ${file} must default-export an object with an up() function`);
        }
        return { name: file.replace(/\.(ts|js)$/, ''), migration };
      });
  }

  async status(): Promise<MigrationStatusRow[]> {
    const applied = await this.changelog.find({}).toArray();
    const byName = new Map<string, any>(applied.map((a: any) => [a.name, a]));
    return this.load().map((m) => ({
      name: m.name,
      applied: byName.has(m.name),
      appliedAt: byName.get(m.name)?.appliedAt,
    }));
  }

  async pendingCount(): Promise<number> {
    return (await this.status()).filter((s) => !s.applied).length;
  }

  /** Applies every pending migration. Returns the names that ran. */
  async up(): Promise<string[]> {
    return this.withLock(async () => {
      const done = new Set((await this.changelog.find({}).toArray()).map((d: any) => d.name));
      const ran: string[] = [];
      for (const m of this.load()) {
        if (done.has(m.name)) continue;
        const started = Date.now();
        this.opts.logger.log(`Applying migration ${m.name}`);
        await m.migration.up(this.ctx);
        await this.changelog.insertOne({ name: m.name, appliedAt: new Date(), durationMs: Date.now() - started });
        ran.push(m.name);
      }
      if (!ran.length) this.opts.logger.log('Database is up to date');
      return ran;
    });
  }

  /** Reverts the most recent `steps` migrations (default 1). */
  async down(steps = 1): Promise<string[]> {
    return this.withLock(async () => {
      const applied = await this.changelog.find({}).sort({ name: -1 }).limit(steps).toArray();
      const byName = new Map(this.load().map((m) => [m.name, m]));
      const reverted: string[] = [];
      for (const row of applied as any[]) {
        const m = byName.get(row.name);
        if (!m?.migration.down) throw new Error(`Migration ${row.name} has no down() and cannot be reverted`);
        this.opts.logger.log(`Reverting migration ${row.name}`);
        await m.migration.down(this.ctx);
        await this.changelog.deleteOne({ name: row.name });
        reverted.push(row.name);
      }
      return reverted;
    });
  }

  // ---------- locking ----------
  private async tryLock(): Promise<boolean> {
    const staleBefore = new Date(Date.now() - this.lockTtlMs);
    await this.locks.deleteOne({ _id: 'migrations' as any, lockedAt: { $lt: staleBefore } });
    try {
      await this.locks.insertOne({ _id: 'migrations' as any, lockedAt: new Date(), owner: this.owner });
      return true;
    } catch (e: any) {
      if (e?.code === 11000) return false;
      throw e;
    }
  }

  private async withLock<T>(fn: () => Promise<T>): Promise<T> {
    const deadline = Date.now() + this.lockWaitMs;
    while (!(await this.tryLock())) {
      if (Date.now() > deadline) throw new Error('Timed out waiting for another instance to finish migrating');
      this.opts.logger.log('Another instance is running migrations, waiting...');
      await new Promise((r) => setTimeout(r, 2000));
    }
    try {
      return await fn();
    } finally {
      await this.locks.deleteOne({ _id: 'migrations' as any, owner: this.owner });
    }
  }
}
