import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { PricingRuleEntity } from '../domain/pricing-rule.entity';
import { PricingRuleRepository } from '../domain/pricing-rule.repository';
import { PricingRuleDocument } from './pricing-rule.schema';

@Injectable()
export class MongoPricingRuleRepository extends MongoRepository<PricingRuleEntity> implements PricingRuleRepository {
  constructor(@InjectModel(PricingRuleDocument.name) model: Model<any>) {
    super(model);
  }
  findApplicable(packageId: string, hostelId: string) {
    return this.find(
      {
        active: true,
        $and: [
          { $or: [{ packageId }, { packageId: null }] },
          { $or: [{ hostelId }, { hostelId: null }] },
        ],
      },
      { priority: 1 },
    );
  }
}
