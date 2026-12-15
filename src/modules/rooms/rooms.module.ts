import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HostelsModule } from '../hostels/hostels.module';
import { MediaModule } from '../media/media.module';
import { SettingsModule } from '../settings/settings.module';
import { RoomsService } from './application/rooms.service';
import { RoomRepository } from './domain/room.repository';
import { MongoRoomRepository } from './infrastructure/mongo-room.repository';
import { RoomDocument, RoomSchema } from './infrastructure/room.schema';
import { RoomsController } from './presentation/rooms.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: RoomDocument.name, schema: RoomSchema }]),
    HostelsModule,
    MediaModule,
    SettingsModule,
  ],
  controllers: [RoomsController],
  providers: [RoomsService, { provide: RoomRepository, useClass: MongoRoomRepository }],
  exports: [RoomsService],
})
export class RoomsModule {}
