import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { escapeRegex, toSort } from '../../../common/dto/pagination.dto';
import { Page } from '../../../common/domain/base.repository';
import { CustomFieldsService } from '../../settings/application/custom-fields.service';
import { RolesService } from '../../roles/application/roles.service';
import { User } from '../domain/user.entity';
import { UserRepository } from '../domain/user.repository';
import { CreateUserDto, UpdateUserDto, UserQueryDto, UserView } from './dto/user.dto';
import { PasswordService } from './password.service';

export function toUserView(u: User): UserView {
  return {
    id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, roles: u.roles, status: u.status,
    studentNo: u.studentNo, gender: u.gender, nationality: u.nationality, programme: u.programme,
    level: u.level, profilePhotoId: u.profilePhotoId, customFields: u.customFields,
    mustChangePassword: u.mustChangePassword, hostelIds: u.hostelIds ?? [], twoFactorEnabled: !!u.twoFactorEnabled, lastLoginAt: u.lastLoginAt, createdAt: u.createdAt,
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly repo: UserRepository,
    private readonly roles: RolesService,
    private readonly passwords: PasswordService,
    private readonly customFields: CustomFieldsService,
  ) {}

  async create(
    dto: CreateUserDto,
    opts: { status?: User['status']; mustChangePassword?: boolean } = {},
  ): Promise<User> {
    await this.roles.assertExist(dto.roles);
    await this.passwords.assertPolicy(dto.password);
    const email = dto.email.trim().toLowerCase();
    if (await this.repo.findByEmail(email)) throw new ConflictException('Email is already registered');
    if (dto.phone && (await this.repo.findByIdentifier(dto.phone))) {
      throw new ConflictException('Phone number is already registered');
    }
    const { password, customFields, ...rest } = dto;
    return this.repo.create({
      ...rest,
      email,
      passwordHash: await this.passwords.hash(password),
      customFields: await this.customFields.validate('user', customFields),
      status: opts.status ?? 'active',
      mustChangePassword: opts.mustChangePassword ?? false,
      failedLogins: 0,
    } as Partial<User>);
  }

  async getById(id: string): Promise<User> {
    const user = await this.repo.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  getMany(ids: string[]): Promise<User[]> {
    return this.repo.findByIds(ids);
  }

  async list(q: UserQueryDto): Promise<Page<UserView>> {
    const filter: Record<string, any> = {};
    if (q.role) filter.roles = q.role;
    if (q.status) filter.status = q.status;
    if (q.search) {
      const rx = new RegExp(escapeRegex(q.search), 'i');
      filter.$or = [{ fullName: rx }, { email: rx }, { phone: rx }, { studentNo: rx }];
    }
    const page = await this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort) });
    return { ...page, items: page.items.map(toUserView) };
  }

  async update(id: string, dto: UpdateUserDto): Promise<User> {
    await this.getById(id);
    const { customFields, ...rest } = dto;
    const patch: Partial<User> = { ...rest } as Partial<User>;
    if (customFields) patch.customFields = await this.customFields.validate('user', customFields);
    return this.repo.update(id, patch);
  }

  async setStatus(id: string, status: User['status']): Promise<User> {
    await this.getById(id);
    return this.repo.update(id, { status, failedLogins: 0, lockedUntil: null } as Partial<User>);
  }

  async setHostels(id: string, hostelIds: string[]): Promise<User> {
    await this.getById(id);
    return this.repo.update(id, { hostelIds });
  }

  /** Active non-student users who may act on any of these hostels (or on all, for global roles). */
  async findStaffByHostels(hostelIds: string[], globalRoles: string[], onlyRoles?: string[]): Promise<User[]> {
    const filter: Record<string, any> = { status: 'active', roles: { $nin: ['student', 'parent'] } };
    if (onlyRoles?.length) filter.roles = { $in: onlyRoles.filter((r) => r !== 'student') };
    if (hostelIds.length) filter.$or = [{ hostelIds: { $in: hostelIds } }, { roles: { $in: globalRoles } }];
    return (await this.repo.find(filter)).slice(0, 5000);
  }

  /** Active staff who hold a permission and may act on a hostel (used for alerts). */
  async staffFor(hostelId: string, permission: string, globalRoles: string[]): Promise<User[]> {
    const roleNames = await this.roles.rolesWithPermission(permission);
    if (!roleNames.length) return [];
    return this.repo.find({
      status: 'active',
      roles: { $in: roleNames },
      $or: [{ hostelIds: hostelId }, { roles: { $in: globalRoles } }],
    });
  }

  async setRoles(id: string, roles: string[]): Promise<User> {
    await this.getById(id);
    await this.roles.assertExist(roles);
    return this.repo.update(id, { roles });
  }
}
