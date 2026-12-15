import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CountersModule } from '../../common/counters/counters.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { InvoicesService } from './application/invoices.service';
import { LedgerService } from './application/ledger.service';
import { InvoiceRepository } from './domain/invoice.repository';
import { LedgerRepository } from './domain/ledger.repository';
import { InvoiceDocument, InvoiceSchema } from './infrastructure/invoice.schema';
import { LedgerEntryDocument, LedgerEntrySchema, StudentAccountDocument, StudentAccountSchema } from './infrastructure/ledger.schema';
import { MongoInvoiceRepository } from './infrastructure/mongo-invoice.repository';
import { MongoLedgerRepository } from './infrastructure/mongo-ledger.repository';
import { InvoicesController } from './presentation/invoices.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: InvoiceDocument.name, schema: InvoiceSchema },
      { name: LedgerEntryDocument.name, schema: LedgerEntrySchema },
      { name: StudentAccountDocument.name, schema: StudentAccountSchema },
    ]),
    CountersModule, NotificationsModule, SettingsModule,
  ],
  controllers: [InvoicesController],
  providers: [
    InvoicesService, LedgerService,
    { provide: InvoiceRepository, useClass: MongoInvoiceRepository },
    { provide: LedgerRepository, useClass: MongoLedgerRepository },
  ],
  exports: [InvoicesService, LedgerService],
})
export class InvoicesModule {}
