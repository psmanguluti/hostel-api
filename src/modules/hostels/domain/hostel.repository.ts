import { BaseRepository } from '../../../common/domain/base.repository';
import { Hostel } from './hostel.entity';

export abstract class HostelRepository extends BaseRepository<Hostel> {
  abstract findBySlug(slug: string): Promise<Hostel | null>;
  abstract addGallery(id: string, mediaIds: string[]): Promise<Hostel | null>;
  abstract removeGallery(id: string, mediaId: string): Promise<Hostel | null>;
}
