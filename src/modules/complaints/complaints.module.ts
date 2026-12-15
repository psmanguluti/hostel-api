import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CountersModule } from '../../common/counters/counters.module';
import { MediaModule } from '../media/media.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { ComplaintsService } from './application/complaints.service';
import { ComplaintRepository } from './domain/complaint.repository';
import { ComplaintDocument, ComplaintSchema } from './infrastructure/complaint.schema';
import { MongoComplaintRepository } from './infrastructure/mongo-complaint.repository';
import { ComplaintsController } from './presentation/complaints.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: ComplaintDocument.name, schema: ComplaintSchema }]),
    CountersModule, MediaModule, NotificationsModule, SettingsModule, UsersModule,
  ],
  controllers: [ComplaintsController],
  providers: [ComplaintsService, { provide: ComplaintRepository, useClass: MongoComplaintRepository }],
  exports: [ComplaintsService],
})
export class ComplaintsModule {}
