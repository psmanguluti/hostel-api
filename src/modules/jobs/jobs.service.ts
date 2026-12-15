import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobLockService } from '../../common/jobs/job-lock.service';
import { ApplicationsService } from '../bookings/application/applications.service';
import { BookingsService } from '../bookings/application/bookings.service';
import { ComplaintsService } from '../complaints/application/complaints.service';
import { FaultsService } from '../faults/application/faults.service';
import { InvoicesService } from '../invoices/application/invoices.service';
import { NoticesService } from '../notices/application/notices.service';
import { PaymentsService } from '../payments/application/payments.service';
import { VisitorsService } from '../visitors/application/visitors.service';

/**
 * Scheduled work. Every job takes a cluster-wide lock first, so running several API containers never
 * duplicates a job. Times are UTC (00:00 UTC = 02:00 in Malawi). Disable all with JOBS_ENABLED=false.
 */
@Injectable()
export class JobsService {
  private readonly logger = new Logger('Jobs');

  constructor(
    private readonly lock: JobLockService,
    private readonly config: ConfigService,
    private readonly payments: PaymentsService,
    private readonly bookings: BookingsService,
    private readonly applications: ApplicationsService,
    private readonly complaints: ComplaintsService,
    private readonly faults: FaultsService,
    private readonly invoices: InvoicesService,
    private readonly notices: NoticesService,
    private readonly visitors: VisitorsService,
  ) {}

  private run(name: string, ttlMs: number, fn: () => Promise<any>) {
    if (!this.config.get<boolean>('jobs.enabled')) return Promise.resolve();
    return this.lock.runExclusive(name, ttlMs, fn);
  }

  /** Every 5 minutes: missed payment webhooks, unpaid holds, unaccepted offers. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  frequent() {
    return Promise.all([
      this.run('payments.pollPending', 4 * 60_000, () => this.payments.pollPending()),
      this.run('bookings.expireUnpaid', 4 * 60_000, () => this.bookings.expireUnpaid()),
      this.run('applications.expireOffers', 4 * 60_000, () => this.applications.expireOffers()),
    ]);
  }

  /** Every 15 minutes: SLA breach alerts, scheduled notices, expired visitor passes. */
  @Cron('*/15 * * * *')
  regular() {
    return Promise.all([
      this.run('complaints.processSla', 10 * 60_000, () => this.complaints.processSla()),
      this.run('faults.processSla', 10 * 60_000, () => this.faults.processSla()),
      this.run('notices.publishScheduled', 10 * 60_000, () => this.notices.publishScheduled()),
      this.run('visitors.expireOld', 10 * 60_000, () => this.visitors.expireOld()),
    ]);
  }

  /** Nightly: late fees, reminders, auto-close, waiting list, reconciliation of yesterday's payments. */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async nightly() {
    await this.run('invoices.applyLateFees', 30 * 60_000, () => this.invoices.applyLateFees());
    await this.run('invoices.sendReminders', 30 * 60_000, () => this.invoices.sendReminders());
    await this.run('complaints.autoClose', 30 * 60_000, () => this.complaints.autoClose());
    await this.run('applications.promoteWaitlist', 30 * 60_000, () => this.applications.promoteWaitlist());
    await this.run('payments.reconcile', 30 * 60_000, () => this.payments.reconcile(new Date(Date.now() - 86_400_000)).then((r) => ({ checked: r.checked, exceptions: r.exceptions.length })));
  }
}
