import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BookingsModule } from '../bookings/bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { VisitorsService } from './application/visitors.service';
import { BlacklistRepository, VisitorRepository } from './domain/visitor.repository';
import { MongoBlacklistRepository, MongoVisitorRepository } from './infrastructure/mongo-visitor.repository';
import { BlacklistDocument, BlacklistSchema, VisitorPassDocument, VisitorPassSchema } from './infrastructure/visitor.schema';
import { VisitorsController } from './presentation/visitors.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: VisitorPassDocument.name, schema: VisitorPassSchema },
      { name: BlacklistDocument.name, schema: BlacklistSchema },
    ]),
    BookingsModule, NotificationsModule, SettingsModule,
  ],
  controllers: [VisitorsController],
  providers: [
    VisitorsService,
    { provide: VisitorRepository, useClass: MongoVisitorRepository },
    { provide: BlacklistRepository, useClass: MongoBlacklistRepository },
  ],
  exports: [VisitorsService],
})
export class VisitorsModule {}
