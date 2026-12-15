import { BaseRepository } from '../../../common/domain/base.repository';
import { Room } from './room.entity';

export interface CategorySummary {
  category: string;
  rooms: number;
  availableBeds: number;
  capacity: number;
  /** One room of this category, used to pick showcase pictures. */
  sampleRoomId: string;
  sampleImageIds: string[];
}

export abstract class RoomRepository extends BaseRepository<Room> {
  abstract createMany(rooms: Partial<Room>[]): Promise<number>;
  abstract existingNumbers(hostelId: string, block: string, numbers: string[]): Promise<string[]>;
  abstract addImages(id: string, mediaIds: string[]): Promise<Room | null>;
  abstract removeImage(id: string, mediaId: string): Promise<Room | null>;
  abstract setBedStatus(id: string, bedNumber: number, status: string): Promise<Room | null>;
  abstract categorySummary(hostelId: string): Promise<CategorySummary[]>;
  /** Atomic bed state change: only succeeds when the bed is currently in one of `from`. */
  abstract transitionBed(roomId: string, bedNumber: number, from: string[], to: string): Promise<boolean>;
  abstract findCandidates(hostelId: string, category: string, limit: number): Promise<Room[]>;
}
