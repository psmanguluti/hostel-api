import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { BlacklistEntry, VisitorPass } from '../domain/visitor.entity';
import { BlacklistRepository, VisitorRepository } from '../domain/visitor.repository';
import { BlacklistDocument, VisitorPassDocument } from './visitor.schema';

@Injectable()
export class MongoVisitorRepository extends MongoRepository<VisitorPass> implements VisitorRepository {
  constructor(@InjectModel(VisitorPassDocument.name) model: Model<any>) {
    super(model);
  }
  findByCode(passCode: string) {
    return this.findOne({ passCode });
  }
  async expireOld(now: Date, validityMs: number) {
    // passes never used within their window (expectedUntil, or expectedAt + validity) are marked expired
    const res = await this.model.updateMany(
      {
        status: 'expected',
        $or: [
          { expectedUntil: { $lt: now } },
          { expectedUntil: null, expectedAt: { $lt: new Date(now.getTime() - validityMs) } },
        ],
      },
      { $set: { status: 'expired' } },
    );
    return res.modifiedCount;
  }
}

@Injectable()
export class MongoBlacklistRepository extends MongoRepository<BlacklistEntry> implements BlacklistRepository {
  constructor(@InjectModel(BlacklistDocument.name) model: Model<any>) {
    super(model);
  }
}
