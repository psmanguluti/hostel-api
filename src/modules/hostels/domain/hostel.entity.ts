export type HostelStatus = 'draft' | 'published' | 'archived';
export type GenderPolicy = 'male' | 'female' | 'mixed';

export class HostelBlock {
  name: string;
  floors: number;
  /** Optional per block restriction, e.g. a female-only block inside a mixed hostel. */
  genderPolicy?: GenderPolicy;
}

export class Hostel {
  id: string;
  name: string;
  slug: string;
  description?: string;
  address?: string;
  location?: { lat: number; lng: number };
  genderPolicy: GenderPolicy;
  facilities: string[];
  rules: string[];
  blocks: HostelBlock[];
  contact?: { phone?: string; email?: string };
  coverImageId?: string;
  galleryIds: string[];
  status: HostelStatus;
  customFields?: Record<string, any>;
  ratingAvg?: number;
  ratingCount?: number;
  createdAt?: Date;
  updatedAt?: Date;
}
