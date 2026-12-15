import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Hostel } from '../domain/hostel.entity';
import { HostelRepository } from '../domain/hostel.repository';
import { HostelDocument } from './hostel.schema';

@Injectable()
export class MongoHostelRepository extends MongoRepository<Hostel> implements HostelRepository {
  constructor(@InjectModel(HostelDocument.name) model: Model<any>) {
    super(model);
  }
  findBySlug(slug: string) {
    return this.findOne({ slug: slug.toLowerCase() });
  }
  async addGallery(id: string, mediaIds: string[]) {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(
      await this.model.findByIdAndUpdate(id, { $addToSet: { galleryIds: { $each: mediaIds } } }, { new: true }).lean(),
    );
  }
  async removeGallery(id: string, mediaId: string) {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(
      await this.model.findByIdAndUpdate(id, { $pull: { galleryIds: mediaId } }, { new: true }).lean(),
    );
  }
}
