export type BedStatus = 'available' | 'reserved' | 'occupied' | 'blocked';
export type RoomStatus = 'available' | 'maintenance' | 'blocked' | 'out_of_service';

export class Bed {
  number: number;
  status: BedStatus;
}

export class Room {
  id: string;
  hostelId: string;
  block: string;
  floor: number;
  number: string;
  /** Code from setting "rooms.categories", e.g. "double". */
  category: string;
  capacity: number;
  amenities: string[];
  beds: Bed[];
  status: RoomStatus;
  description?: string;
  sizeSqm?: number;
  imageIds: string[];
  customFields?: Record<string, any>;
  createdAt?: Date;
  updatedAt?: Date;
}
