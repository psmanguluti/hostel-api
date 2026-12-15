import { BaseRepository } from '../../../common/domain/base.repository';
import { Role } from './role.entity';

export abstract class RoleRepository extends BaseRepository<Role> {
  abstract findByName(name: string): Promise<Role | null>;
  abstract findByNames(names: string[]): Promise<Role[]>;
}
