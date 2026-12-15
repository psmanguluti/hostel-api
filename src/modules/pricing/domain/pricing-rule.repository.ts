import { BaseRepository } from '../../../common/domain/base.repository';
import { PricingRuleEntity } from './pricing-rule.entity';

export abstract class PricingRuleRepository extends BaseRepository<PricingRuleEntity> {
  /** Active rules for a package and hostel, including rules that apply to everything. */
  abstract findApplicable(packageId: string, hostelId: string): Promise<PricingRuleEntity[]>;
}
