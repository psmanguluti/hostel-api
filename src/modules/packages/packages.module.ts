import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsModule } from '../settings/settings.module';
import { PackagesService } from './application/packages.service';
import { PackageRepository } from './domain/package.repository';
import { MongoPackageRepository } from './infrastructure/mongo-package.repository';
import { PackageDocument, PackageSchema } from './infrastructure/package.schema';
import { PackagesController } from './presentation/packages.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: PackageDocument.name, schema: PackageSchema }]), SettingsModule],
  controllers: [PackagesController],
  providers: [PackagesService, { provide: PackageRepository, useClass: MongoPackageRepository }],
  exports: [PackagesService],
})
export class PackagesModule {}
