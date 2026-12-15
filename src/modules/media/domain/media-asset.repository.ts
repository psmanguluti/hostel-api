import { BaseRepository } from '../../../common/domain/base.repository';
import { MediaAsset } from './media-asset.entity';

export abstract class MediaAssetRepository extends BaseRepository<MediaAsset> {
  abstract findByIds(ids: string[]): Promise<MediaAsset[]>;
  abstract countByOwner(ownerType: string, ownerId: string): Promise<number>;
  abstract setOwner(ids: string[], ownerId: string): Promise<void>;
}
