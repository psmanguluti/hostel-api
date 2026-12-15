import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Notice } from '../domain/notice.entity';
import { NoticeRepository } from '../domain/notice.repository';
import { NoticeDocument } from './notice.schema';

@Injectable()
export class MongoNoticeRepository extends MongoRepository<Notice> implements NoticeRepository {
  constructor(@InjectModel(NoticeDocument.name) model: Model<any>) {
    super(model);
  }
}
