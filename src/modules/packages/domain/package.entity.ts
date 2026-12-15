import { Condition } from '../../pricing/domain/pricing-engine';

export type PackageStatus = 'draft' | 'active' | 'retired';
export type BillingPeriod = 'night' | 'week' | 'month' | 'semester' | 'year';

export class PackageInclusion { code: string; label: string }
export class PackageAddOn { code: string; label: string; description?: string }
export class BillingOption { period: BillingPeriod; label: string }

/**
 * A room package: what the student gets (inclusions), what they may add (add-ons), how they pay
 * (billing options) and who may choose it (eligibility conditions). PRICES are not stored here:
 * they come from pricing rules, so finance can change them without touching packages.
 */
export class Package {
  id: string;
  code: string;
  name: string;
  description?: string;
  hostelIds: string[];
  roomCategories: string[];
  inclusions: PackageInclusion[];
  addOns: PackageAddOn[];
  billingOptions: BillingOption[];
  eligibility: Condition[];
  /** Maximum number of students who can take this package (optional). */
  quota?: number;
  availableFrom?: Date;
  availableTo?: Date;
  status: PackageStatus;
  imageIds: string[];
  version: number;
  customFields?: Record<string, any>;
  createdAt?: Date;
  updatedAt?: Date;
}
