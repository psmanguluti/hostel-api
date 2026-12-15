import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsModule } from '../settings/settings.module';
import { ImageProcessor } from './application/image-processor.service';
import { MediaService } from './application/media.service';
import { MediaAssetRepository } from './domain/media-asset.repository';
import { StorageProvider } from './domain/storage.provider';
import { LocalStorageProvider } from './infrastructure/local-storage.provider';
import { MediaAssetDocument, MediaAssetSchema } from './infrastructure/media-asset.schema';
import { MongoMediaAssetRepository } from './infrastructure/mongo-media-asset.repository';
import { S3StorageProvider } from './infrastructure/s3-storage.provider';
import { LocalMediaController } from './presentation/local-media.controller';
import { MediaController } from './presentation/media.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: MediaAssetDocument.name, schema: MediaAssetSchema }]),
    SettingsModule,
  ],
  controllers: [MediaController, LocalMediaController],
  providers: [
    MediaService,
    ImageProcessor,
    { provide: MediaAssetRepository, useClass: MongoMediaAssetRepository },
    {
      provide: StorageProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService): StorageProvider =>
        config.get('storage.driver') === 's3'
          ? new S3StorageProvider(config.get('storage.s3'))
          : new LocalStorageProvider(
              config.get<string>('storage.localDir'),
              config.get<string>('publicUrl'),
              config.getOrThrow<string>('jwt.accessSecret'),
            ),
    },
  ],
  exports: [MediaService],
})
export class MediaModule {}
