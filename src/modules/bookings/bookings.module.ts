import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CountersModule } from '../../common/counters/counters.module';
import { HostelsModule } from '../hostels/hostels.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { MediaModule } from '../media/media.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PricingModule } from '../pricing/pricing.module';
import { RoomsModule } from '../rooms/rooms.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { ApplicationsService } from './application/applications.service';
import { BookingsService } from './application/bookings.service';
import { ApplicationRepository, BookingRepository } from './domain/bookings.repository';
import { ApplicationDocument, ApplicationSchema, BookingDocument, BookingSchema } from './infrastructure/bookings.schema';
import { MongoApplicationRepository, MongoBookingRepository } from './infrastructure/mongo-bookings.repository';
import { ApplicationsController, BookingsController } from './presentation/bookings.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ApplicationDocument.name, schema: ApplicationSchema },
      { name: BookingDocument.name, schema: BookingSchema },
    ]),
    CountersModule, HostelsModule, InvoicesModule, MediaModule, NotificationsModule, PricingModule, RoomsModule, SettingsModule, UsersModule,
  ],
  controllers: [ApplicationsController, BookingsController],
  providers: [
    ApplicationsService, BookingsService,
    { provide: ApplicationRepository, useClass: MongoApplicationRepository },
    { provide: BookingRepository, useClass: MongoBookingRepository },
  ],
  exports: [ApplicationsService, BookingsService],
})
export class BookingsModule {}
