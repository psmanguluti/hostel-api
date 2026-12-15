import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CustomFieldsService } from './application/custom-fields.service';
import { SettingsService } from './application/settings.service';
import { SettingRepository } from './domain/setting.repository';
import { MongoSettingRepository } from './infrastructure/mongo-setting.repository';
import { SettingDocument, SettingSchema } from './infrastructure/setting.schema';
import { SettingsController } from './presentation/settings.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: SettingDocument.name, schema: SettingSchema }])],
  controllers: [SettingsController],
  providers: [
    SettingsService,
    CustomFieldsService,
    { provide: SettingRepository, useClass: MongoSettingRepository },
  ],
  exports: [SettingsService, CustomFieldsService],
})
export class SettingsModule {}
