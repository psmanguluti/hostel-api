import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { randomUUID } from 'crypto';

/**
 * Cluster-safe lock for scheduled jobs: with several API instances only one runs a given job at a time.
 * Uses a unique _id per job and a time-to-live, so a crashed instance never blocks the job forever.
 */
@Injectable()
export class JobLockService {
  private readonly logger = new Logger('Jobs');
  private readonly owner = randomUUID();

  constructor(@InjectConnection() private readonly connection: Connection) {}

  private get locks() {
    return this.connection.db.collection('job_locks');
  }

  async tryAcquire(name: string, ttlMs: number): Promise<boolean> {
    const now = new Date();
    await this.locks.deleteOne({ _id: name as any, expiresAt: { $lt: now } });
    try {
      await this.locks.insertOne({ _id: name as any, owner: this.owner, expiresAt: new Date(now.getTime() + ttlMs) });
      return true;
    } catch (e: any) {
      if (e?.code === 11000) return false;
      throw e;
    }
  }

  async release(name: string): Promise<void> {
    await this.locks.deleteOne({ _id: name as any, owner: this.owner });
  }

  /** Runs fn only if this instance wins the lock. Errors are logged, never thrown (cron must not crash the app). */
  async runExclusive(name: string, ttlMs: number, fn: () => Promise<any>): Promise<void> {
    if (!(await this.tryAcquire(name, ttlMs))) return;
    const started = Date.now();
    try {
      const result = await fn();
      this.logger.log(`${name} finished in ${Date.now() - started}ms${result !== undefined ? ` (${JSON.stringify(result)})` : ''}`);
    } catch (e: any) {
      this.logger.error(`${name} failed: ${e?.message}`, e?.stack);
    } finally {
      await this.release(name);
    }
  }
}
