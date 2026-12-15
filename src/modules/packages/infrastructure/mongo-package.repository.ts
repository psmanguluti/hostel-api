import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Package } from '../domain/package.entity';
import { PackageRepository } from '../domain/package.repository';
import { PackageDocument } from './package.schema';

@Injectable()
export class MongoPackageRepository extends MongoRepository<Package> implements PackageRepository {
  constructor(@InjectModel(PackageDocument.name) model: Model<any>) {
    super(model);
  }
  findByCode(code: string) {
    return this.findOne({ code: code.toLowerCase() });
  }
}
