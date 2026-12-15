import { Module } from '@nestjs/common';
import { JobLockService } from '../../common/jobs/job-lock.service';
import { BookingsModule } from '../bookings/bookings.module';
import { ComplaintsModule } from '../complaints/complaints.module';
import { FaultsModule } from '../faults/faults.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { NoticesModule } from '../notices/notices.module';
import { PaymentsModule } from '../payments/payments.module';
import { VisitorsModule } from '../visitors/visitors.module';
import { JobsService } from './jobs.service';

@Module({
  imports: [BookingsModule, ComplaintsModule, FaultsModule, InvoicesModule, NoticesModule, PaymentsModule, VisitorsModule],
  providers: [JobsService, JobLockService],
})
export class JobsModule {}
