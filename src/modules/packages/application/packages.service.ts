import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { Page } from '../../../common/domain/base.repository';
import { escapeRegex, toSort } from '../../../common/dto/pagination.dto';
import { CustomFieldsService } from '../../settings/application/custom-fields.service';
import { Package } from '../domain/package.entity';
import { PackageRepository } from '../domain/package.repository';
import { CreatePackageDto, PackageQueryDto, UpdatePackageDto } from './dto/package.dto';

@Injectable()
export class PackagesService {
  constructor(
    private readonly repo: PackageRepository,
    private readonly customFields: CustomFieldsService,
  ) {}

  private isStaff(u?: AuthUser) {
    return !!u && hasPermission(u.permissions, PERMISSIONS.PACKAGES_WRITE);
  }

  async create(dto: CreatePackageDto): Promise<Package> {
    if (await this.repo.findByCode(dto.code)) throw new ConflictException(`Package code "${dto.code}" already exists`);
    this.assertDates(dto.availableFrom, dto.availableTo);
    const { customFields, ...rest } = dto;
    return this.repo.create({
      ...rest,
      inclusions: dto.inclusions ?? [],
      addOns: dto.addOns ?? [],
      eligibility: dto.eligibility ?? [],
      availableFrom: dto.availableFrom ? new Date(dto.availableFrom) : undefined,
      availableTo: dto.availableTo ? new Date(dto.availableTo) : undefined,
      status: 'draft',
      imageIds: [],
      version: 1,
      customFields: await this.customFields.validate('package', customFields),
    } as unknown as Partial<Package>);
  }

  async list(user: AuthUser | undefined, q: PackageQueryDto): Promise<Page<Package>> {
    const filter: Record<string, any> = {};
    if (this.isStaff(user)) {
      if (q.status) filter.status = q.status;
    } else {
      const now = new Date();
      filter.status = 'active';
      filter.$and = [
        { $or: [{ availableFrom: null }, { availableFrom: { $lte: now } }] },
        { $or: [{ availableTo: null }, { availableTo: { $gte: now } }] },
      ];
    }
    if (q.hostelId) filter.hostelIds = q.hostelId;
    if (q.roomCategory) filter.roomCategories = q.roomCategory;
    if (q.search) {
      const rx = new RegExp(escapeRegex(q.search), 'i');
      filter.$or = [{ name: rx }, { code: rx }];
    }
    return this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort, { name: 1 }) });
  }

  async getOrThrow(id: string): Promise<Package> {
    const pkg = await this.repo.findById(id);
    if (!pkg) throw new NotFoundException('Package not found');
    return pkg;
  }

  async view(user: AuthUser | undefined, id: string): Promise<Package> {
    const pkg = await this.getOrThrow(id);
    if (pkg.status !== 'active' && !this.isStaff(user)) throw new NotFoundException('Package not found');
    return pkg;
  }

  /** Every change bumps the version so invoices can record which version of the package they used. */
  async update(id: string, dto: UpdatePackageDto): Promise<Package> {
    const pkg = await this.getOrThrow(id);
    this.assertDates(dto.availableFrom ?? pkg.availableFrom?.toISOString(), dto.availableTo ?? pkg.availableTo?.toISOString());
    const patch: Record<string, any> = { ...dto, version: pkg.version + 1 };
    if (dto.customFields) patch.customFields = await this.customFields.validate('package', dto.customFields);
    if (dto.availableFrom) patch.availableFrom = new Date(dto.availableFrom);
    if (dto.availableTo) patch.availableTo = new Date(dto.availableTo);
    return this.repo.update(id, patch as Partial<Package>);
  }

  async setStatus(id: string, status: Package['status']): Promise<Package> {
    await this.getOrThrow(id);
    return this.repo.update(id, { status });
  }

  private assertDates(from?: string, to?: string) {
    if (from && to && new Date(from) > new Date(to)) throw new BadRequestException('availableFrom must be before availableTo');
  }
}
