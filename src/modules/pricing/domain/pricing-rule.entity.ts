import { Condition, Effect, PricingRule, RuleKind } from './pricing-engine';

/** Persisted pricing rule. Extends the engine's rule with scoping and audit fields. */
export class PricingRuleEntity implements PricingRule {
  id: string;
  code: string;
  label: string;
  kind: RuleKind;
  component?: string;
  conditions: Condition[];
  effect: Effect;
  priority: number;
  recurring?: boolean;
  stackable?: boolean;
  exclusiveGroup?: string;
  active?: boolean;
  effectiveFrom?: Date;
  effectiveTo?: Date;
  /** Limit the rule to one package (empty = applies to every package). */
  packageId?: string;
  /** Limit the rule to one hostel (empty = applies to every hostel). */
  hostelId?: string;
  /** Incremented on every change; invoices store the version used. */
  version: number;
  createdAt?: Date;
  updatedAt?: Date;
}
