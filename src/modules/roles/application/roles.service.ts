import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ALL_PERMISSIONS } from '../../../common/auth/permissions';
import { RoleRepository } from '../domain/role.repository';
import { Role } from '../domain/role.entity';
import { CreateRoleDto, UpdateRoleDto } from './dto/role.dto';

@Injectable()
export class RolesService {
  private cache = new Map<string, { permissions: string[]; expires: number }>();

  constructor(private readonly repo: RoleRepository) {}

  catalog(): string[] {
    return ALL_PERMISSIONS;
  }

  list(): Promise<Role[]> {
    return this.repo.find({}, { name: 1 });
  }

  async get(id: string): Promise<Role> {
    const role = await this.repo.findById(id);
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  async create(dto: CreateRoleDto): Promise<Role> {
    this.assertPermissions(dto.permissions);
    if (await this.repo.findByName(dto.name)) throw new ConflictException('Role name already exists');
    return this.repo.create({ ...dto, system: false });
  }

  async update(id: string, dto: UpdateRoleDto): Promise<Role> {
    const role = await this.get(id);
    if (dto.permissions) {
      this.assertPermissions(dto.permissions);
      if (role.name === 'super_admin') throw new BadRequestException('super_admin permissions cannot be changed');
    }
    const updated = await this.repo.update(id, dto);
    this.cache.clear();
    return updated;
  }

  async remove(id: string): Promise<void> {
    const role = await this.get(id);
    if (role.system) throw new BadRequestException('System roles cannot be deleted');
    await this.repo.delete(id);
    this.cache.clear();
  }

  /** Throws when any role name is unknown. */
  async assertExist(names: string[]): Promise<void> {
    const found = await this.repo.findByNames(names);
    const missing = names.filter((n) => !found.some((r) => r.name === n));
    if (missing.length) throw new BadRequestException(`Unknown role(s): ${missing.join(', ')}`);
  }

  /** Union of permissions for the given role names (cached for 30 seconds). */
  async permissionsFor(names: string[]): Promise<string[]> {
    const key = [...names].sort().join(',');
    const hit = this.cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.permissions;
    const roles = await this.repo.findByNames(names);
    const permissions = Array.from(new Set(roles.flatMap((r) => r.permissions)));
    this.cache.set(key, { permissions, expires: Date.now() + 30_000 });
    return permissions;
  }

  /** Names of roles that grant a permission (wildcards honoured). */
  async rolesWithPermission(permission: string): Promise<string[]> {
    const all = await this.repo.find({});
    const resource = permission.split(':')[0];
    return all
      .filter((r) => r.permissions.some((p) => p === '*' || p === permission || p === `${resource}:*`))
      .map((r) => r.name);
  }

  private assertPermissions(perms: string[]) {
    const resources = new Set(ALL_PERMISSIONS.map((p) => p.split(':')[0]));
    const invalid = perms.filter(
      (p) => !(p === '*' || ALL_PERMISSIONS.includes(p) || (p.endsWith(':*') && resources.has(p.split(':')[0]))),
    );
    if (invalid.length) throw new BadRequestException(`Unknown permission(s): ${invalid.join(', ')}`);
  }
}
