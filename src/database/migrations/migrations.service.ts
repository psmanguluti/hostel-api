import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { MigrationRunner } from './migration-runner';

@Injectable()
export class MigrationsService {
  private readonly logger = new Logger('Migrations');

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService,
  ) {}

  private runner() {
    return new MigrationRunner({ db: this.connection.db, env: process.env, logger: this.logger });
  }

  /** Called from main.ts before the HTTP server starts listening. */
  async runOnStartup(): Promise<void> {
    const runner = this.runner();
    if (!this.config.get<boolean>('database.autoMigrate')) {
      const pending = await runner.pendingCount();
      if (pending > 0) this.logger.warn(`${pending} pending migration(s). Run "npm run migration:up" or set MIGRATIONS_AUTO_RUN=true`);
      return;
    }
    const ran = await runner.up();
    if (ran.length) this.logger.log(`Applied ${ran.length} migration(s)`);
  }
}
