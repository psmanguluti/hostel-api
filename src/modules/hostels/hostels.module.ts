import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MediaModule } from '../media/media.module';
import { SettingsModule } from '../settings/settings.module';
import { HostelsService } from './application/hostels.service';
import { HostelRepository } from './domain/hostel.repository';
import { HostelDocument, HostelSchema } from './infrastructure/hostel.schema';
import { MongoHostelRepository } from './infrastructure/mongo-hostel.repository';
import { HostelsController } from './presentation/hostels.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: HostelDocument.name, schema: HostelSchema }]), MediaModule, SettingsModule],
  controllers: [HostelsController],
  providers: [HostelsService, { provide: HostelRepository, useClass: MongoHostelRepository }],
  exports: [HostelsService],
})
export class HostelsModule {}
