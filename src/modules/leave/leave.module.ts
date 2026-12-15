import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CountersModule } from '../../common/counters/counters.module';
import { BookingsModule } from '../bookings/bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { LeaveService } from './application/leave.service';
import { LeaveRepository } from './domain/leave.repository';
import { LeaveRequestDocument, LeaveRequestSchema } from './infrastructure/leave.schema';
import { MongoLeaveRepository } from './infrastructure/mongo-leave.repository';
import { LeaveController } from './presentation/leave.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: LeaveRequestDocument.name, schema: LeaveRequestSchema }]), BookingsModule, CountersModule, NotificationsModule, SettingsModule],
  controllers: [LeaveController],
  providers: [LeaveService, { provide: LeaveRepository, useClass: MongoLeaveRepository }],
  exports: [LeaveService],
})
export class LeaveModule {}
