import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { NotificationsService } from './application/notifications.service';
import { NotificationRepository } from './domain/notification.repository';
import { EmailProvider, SmsProvider } from './domain/providers';
import { LogEmailProvider, SmtpEmailProvider } from './infrastructure/email.providers';
import { MongoNotificationRepository } from './infrastructure/mongo-notification.repository';
import { NotificationDocument, NotificationSchema } from './infrastructure/notification.schema';
import { HttpSmsProvider, LogSmsProvider } from './infrastructure/sms.providers';
import { NotificationsController } from './presentation/notifications.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: NotificationDocument.name, schema: NotificationSchema }]),
    SettingsModule,
    UsersModule,
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    { provide: NotificationRepository, useClass: MongoNotificationRepository },
    {
      provide: EmailProvider,
      inject: [ConfigService],
      useFactory: (c: ConfigService): EmailProvider =>
        c.get('mail.host') ? new SmtpEmailProvider(c.get('mail'), c.get<string>('mail.from')) : new LogEmailProvider(),
    },
    {
      provide: SmsProvider,
      inject: [ConfigService],
      useFactory: (c: ConfigService): SmsProvider =>
        c.get('sms.url') ? new HttpSmsProvider(c.get<string>('sms.url'), c.get<string>('sms.apiKey'), c.get<string>('sms.sender')) : new LogSmsProvider(),
    },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
