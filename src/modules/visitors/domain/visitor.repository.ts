import { BaseRepository } from '../../../common/domain/base.repository';
import { BlacklistEntry, VisitorPass } from './visitor.entity';

export abstract class VisitorRepository extends BaseRepository<VisitorPass> {
  abstract findByCode(passCode: string): Promise<VisitorPass | null>;
  abstract expireOld(now: Date, validityMs: number): Promise<number>;
}
export abstract class BlacklistRepository extends BaseRepository<BlacklistEntry> {}
