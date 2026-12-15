import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Review } from '../domain/review.entity';
import { ReviewRepository } from '../domain/review.repository';
import { ReviewDocument } from './review.schema';

@Injectable()
export class MongoReviewRepository extends MongoRepository<Review> implements ReviewRepository {
  constructor(@InjectModel(ReviewDocument.name) model: Model<any>) {
    super(model);
  }
  async ratingsFor(hostelId: string) {
    const docs = await this.model.find({ hostelId, status: 'published' }, { rating: 1 }).lean();
    return docs.map((d: any) => d.rating);
  }
}
