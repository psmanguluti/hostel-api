import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BookingsModule } from '../bookings/bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { NoticesService } from './application/notices.service';
import { NoticeRepository } from './domain/notice.repository';
import { MongoNoticeRepository } from './infrastructure/mongo-notice.repository';
import { NoticeDocument, NoticeSchema } from './infrastructure/notice.schema';
import { NoticesController } from './presentation/notices.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: NoticeDocument.name, schema: NoticeSchema }]), BookingsModule, NotificationsModule, SettingsModule, UsersModule],
  controllers: [NoticesController],
  providers: [NoticesService, { provide: NoticeRepository, useClass: MongoNoticeRepository }],
  exports: [NoticesService],
})
export class NoticesModule {}
