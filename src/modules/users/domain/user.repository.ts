import { BaseRepository } from '../../../common/domain/base.repository';
import { User } from './user.entity';

export abstract class UserRepository extends BaseRepository<User> {
  abstract findByEmail(email: string): Promise<User | null>;
  abstract findByIdentifier(identifier: string): Promise<User | null>;
  abstract findByIds(ids: string[]): Promise<User[]>;
}
