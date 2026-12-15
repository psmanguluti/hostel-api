import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CountersModule } from '../../common/counters/counters.module';
import { MediaModule } from '../media/media.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RoomsModule } from '../rooms/rooms.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { FaultsService } from './application/faults.service';
import { FaultRepository } from './domain/fault.repository';
import { FaultDocument, FaultSchema } from './infrastructure/fault.schema';
import { MongoFaultRepository } from './infrastructure/mongo-fault.repository';
import { FaultsController } from './presentation/faults.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: FaultDocument.name, schema: FaultSchema }]),
    CountersModule, MediaModule, NotificationsModule, RoomsModule, SettingsModule, UsersModule,
  ],
  controllers: [FaultsController],
  providers: [FaultsService, { provide: FaultRepository, useClass: MongoFaultRepository }],
  exports: [FaultsService],
})
export class FaultsModule {}
