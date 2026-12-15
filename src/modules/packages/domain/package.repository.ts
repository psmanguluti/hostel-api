import { BaseRepository } from '../../../common/domain/base.repository';
import { Package } from './package.entity';

export abstract class PackageRepository extends BaseRepository<Package> {
  abstract findByCode(code: string): Promise<Package | null>;
}
