import type { Connection } from 'mongoose';

/** Native MongoDB driver database handle (same type Mongoose exposes as connection.db). */
export type Db = Connection['db'];

export interface MigrationLogger {
  log(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface MigrationContext {
  db: Db;
  env: NodeJS.ProcessEnv;
  logger: MigrationLogger;
}

/**
 * A migration is a file in src/database/migrations/files named <14-digit-timestamp>_<name>.ts
 * that default-exports an object of this shape. Migrations must be idempotent where possible.
 */
export interface Migration {
  up(ctx: MigrationContext): Promise<void>;
  down?(ctx: MigrationContext): Promise<void>;
}

export interface LoadedMigration {
  name: string;
  migration: Migration;
}

export interface MigrationStatusRow {
  name: string;
  applied: boolean;
  appliedAt?: Date;
}
