import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { CountersModule } from '../../common/counters/counters.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { PaymentsService } from './application/payments.service';
import { PaymentProvider } from './domain/payment.provider';
import { PaymentRepository, ReconciliationRepository } from './domain/payment.repository';
import { KhusaProvider } from './infrastructure/khusa.provider';
import { MockProvider } from './infrastructure/mock.provider';
import { MongoPaymentRepository, MongoReconciliationRepository } from './infrastructure/mongo-payment.repository';
import { PaymentDocument, PaymentSchema, ReconciliationRunDocument, ReconciliationRunSchema } from './infrastructure/payment.schema';
import { PaymentsController, PaymentWebhookController } from './presentation/payments.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PaymentDocument.name, schema: PaymentSchema },
      { name: ReconciliationRunDocument.name, schema: ReconciliationRunSchema },
    ]),
    CountersModule, InvoicesModule, NotificationsModule, SettingsModule, UsersModule,
  ],
  // PaymentWebhookController is listed first so its static path wins over payments/:id
  controllers: [PaymentWebhookController, PaymentsController],
  providers: [
    PaymentsService,
    { provide: PaymentRepository, useClass: MongoPaymentRepository },
    { provide: ReconciliationRepository, useClass: MongoReconciliationRepository },
    {
      provide: PaymentProvider,
      inject: [ConfigService],
      useFactory: (c: ConfigService): PaymentProvider =>
        c.get('payments.provider') === 'khusa' ? new KhusaProvider(c.get('payments.khusa')) : new MockProvider(c.get<string>('publicUrl')),
    },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
