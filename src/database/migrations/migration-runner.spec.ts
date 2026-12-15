import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { MigrationRunner } from './migration-runner';

/** Minimal in-memory stand-in for the MongoDB driver: only what the runner uses. */
class FakeCollection {
  docs: any[] = [];
  private match(doc: any, q: any) {
    return Object.entries(q).every(([k, v]: [string, any]) =>
      v && typeof v === 'object' && '$lt' in v ? doc[k] < v.$lt : doc[k] === v,
    );
  }
  find(q: any = {}) {
    let rows = this.docs.filter((d) => this.match(d, q));
    const cursor: any = {
      sort: (s: any) => {
        const [k, dir] = Object.entries(s)[0] as [string, number];
        rows = [...rows].sort((a, b) => (a[k] < b[k] ? -dir : a[k] > b[k] ? dir : 0));
        return cursor;
      },
      limit: (n: number) => { rows = rows.slice(0, n); return cursor; },
      toArray: async () => rows,
    };
    return cursor;
  }
  async insertOne(doc: any) {
    if (doc._id !== undefined && this.docs.some((d) => d._id === doc._id)) throw { code: 11000 };
    this.docs.push(doc);
  }
  async deleteOne(q: any) {
    const i = this.docs.findIndex((d) => this.match(d, q));
    if (i >= 0) this.docs.splice(i, 1);
  }
}
class FakeDb {
  cols: Record<string, FakeCollection> = {};
  collection(n: string) { return (this.cols[n] ??= new FakeCollection()); }
}

const logger = { log: () => undefined, warn: () => undefined, error: () => undefined };

function fixtureDir() {
  const dir = mkdtempSync(join(tmpdir(), 'mig-'));
  (global as any).__migLog = [];
  const body = (n: string) =>
    `exports.default = { async up() { global.__migLog.push('${n}-up'); }, async down() { global.__migLog.push('${n}-down'); } };`;
  writeFileSync(join(dir, '20260101000002_second.ts'), body('second'));
  writeFileSync(join(dir, '20260101000001_first.ts'), body('first'));
  writeFileSync(join(dir, 'README.md'), 'ignored');
  writeFileSync(join(dir, 'not_a_migration.ts'), 'throw new Error("must not be loaded")');
  return dir;
}

const make = (db: FakeDb, directory: string, extra: any = {}) =>
  new MigrationRunner({ db: db as any, env: {}, logger, directory, lockWaitMs: 50, ...extra });

describe('migration runner', () => {
  it('applies pending migrations in timestamp order and records them', async () => {
    const db = new FakeDb();
    const ran = await make(db, fixtureDir()).up();
    expect(ran).toEqual(['20260101000001_first', '20260101000002_second']);
    expect((global as any).__migLog).toEqual(['first-up', 'second-up']);
    expect(db.collection('migrations_changelog').docs.length).toBe(2);
  });

  it('is idempotent: a second run does nothing', async () => {
    const db = new FakeDb();
    const dir = fixtureDir();
    await make(db, dir).up();
    (global as any).__migLog.length = 0;
    expect(await make(db, dir).up()).toEqual([]);
    expect((global as any).__migLog).toEqual([]);
  });

  it('reports status and pending count', async () => {
    const db = new FakeDb();
    const dir = fixtureDir();
    const runner = make(db, dir);
    expect(await runner.pendingCount()).toBe(2);
    await runner.up();
    expect(await runner.pendingCount()).toBe(0);
    expect((await runner.status()).every((s) => s.applied)).toBe(true);
  });

  it('reverts the latest migration with down()', async () => {
    const db = new FakeDb();
    const dir = fixtureDir();
    const runner = make(db, dir);
    await runner.up();
    expect(await runner.down(1)).toEqual(['20260101000002_second']);
    expect((global as any).__migLog.slice(-1)).toEqual(['second-down']);
    expect(await runner.pendingCount()).toBe(1);
  });

  it('releases the lock after running', async () => {
    const db = new FakeDb();
    await make(db, fixtureDir()).up();
    expect(db.collection('migrations_lock').docs.length).toBe(0);
  });

  it('times out when another instance holds a fresh lock, but takes over a stale one', async () => {
    const db = new FakeDb();
    const dir = fixtureDir();
    db.collection('migrations_lock').docs.push({ _id: 'migrations', lockedAt: new Date(), owner: 'other' });
    let failed = false;
    try { await make(db, dir).up(); } catch { failed = true; }
    expect(failed).toBe(true);

    db.collection('migrations_lock').docs[0].lockedAt = new Date(Date.now() - 3_600_000);
    expect((await make(db, dir).up()).length).toBe(2);
  });
});
