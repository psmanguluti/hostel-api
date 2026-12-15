import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { MediaAsset } from '../domain/media-asset.entity';
import { MediaAssetRepository } from '../domain/media-asset.repository';
import { MediaAssetDocument } from './media-asset.schema';

@Injectable()
export class MongoMediaAssetRepository extends MongoRepository<MediaAsset> implements MediaAssetRepository {
  constructor(@InjectModel(MediaAssetDocument.name) model: Model<any>) {
    super(model);
  }
  async findByIds(ids: string[]) {
    const valid = ids.filter((i) => isValidObjectId(i));
    return valid.length ? this.find({ _id: { $in: valid } }) : [];
  }
  countByOwner(ownerType: string, ownerId: string) {
    return this.model.countDocuments({ ownerType, ownerId, status: 'ready' });
  }
  async setOwner(ids: string[], ownerId: string) {
    await this.model.updateMany({ _id: { $in: ids } }, { $set: { ownerId } });
  }
}
