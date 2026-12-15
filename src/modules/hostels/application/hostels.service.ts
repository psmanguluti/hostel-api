import { Injectable, NotFoundException } from '@nestjs/common';
import { isValidObjectId } from 'mongoose';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { Page } from '../../../common/domain/base.repository';
import { escapeRegex, toSort } from '../../../common/dto/pagination.dto';
import { slugify } from '../../../common/utils/slug';
import { MediaService } from '../../media/application/media.service';
import { MediaView } from '../../media/application/dto/media.dto';
import { CustomFieldsService } from '../../settings/application/custom-fields.service';
import { Hostel } from '../domain/hostel.entity';
import { HostelRepository } from '../domain/hostel.repository';
import { CreateHostelDto, HostelQueryDto, UpdateHostelDto } from './dto/hostel.dto';

export type HostelView = Hostel & { cover: MediaView | null; gallery: MediaView[] };

const isStaff = (u?: AuthUser) => !!u && hasPermission(u.permissions, PERMISSIONS.HOSTELS_WRITE);

@Injectable()
export class HostelsService {
  constructor(
    private readonly repo: HostelRepository,
    private readonly media: MediaService,
    private readonly customFields: CustomFieldsService,
  ) {}

  async create(dto: CreateHostelDto): Promise<Hostel> {
    const { customFields, ...rest } = dto;
    return this.repo.create({
      ...rest,
      slug: await this.uniqueSlug(dto.name),
      genderPolicy: dto.genderPolicy ?? 'mixed',
      facilities: dto.facilities ?? [],
      rules: dto.rules ?? [],
      blocks: dto.blocks ?? [],
      galleryIds: [],
      status: 'draft',
      customFields: await this.customFields.validate('hostel', customFields),
    } as Partial<Hostel>);
  }

  async list(user: AuthUser | undefined, q: HostelQueryDto): Promise<Page<Hostel & { cover: MediaView | null }>> {
    const filter: Record<string, any> = {};
    filter.status = isStaff(user) ? (q.status ?? { $ne: 'archived' }) : 'published';
    if (q.genderPolicy) filter.genderPolicy = q.genderPolicy;
    if (q.facility) filter.facilities = new RegExp(`^${escapeRegex(q.facility)}$`, 'i');
    if (q.search) {
      const rx = new RegExp(escapeRegex(q.search), 'i');
      filter.$or = [{ name: rx }, { address: rx }, { description: rx }];
    }
    const page = await this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort, { name: 1 }) });
    const items = await Promise.all(
      page.items.map(async (h) => ({ ...h, cover: (await this.media.resolvePublic(h.coverImageId ? [h.coverImageId] : []))[0] ?? null })),
    );
    return { ...page, items };
  }

  /** Detail page: hostel with cover and gallery picture URLs. Drafts are visible to staff only. */
  async view(user: AuthUser | undefined, idOrSlug: string): Promise<HostelView> {
    const hostel = await this.findByIdOrSlug(idOrSlug);
    if (!hostel || (hostel.status !== 'published' && !isStaff(user))) throw new NotFoundException('Hostel not found');
    const gallery = await this.media.resolvePublic(hostel.galleryIds);
    const cover = (await this.media.resolvePublic(hostel.coverImageId ? [hostel.coverImageId] : []))[0] ?? gallery[0] ?? null;
    return { ...hostel, cover, gallery };
  }

  async getOrThrow(id: string): Promise<Hostel> {
    const hostel = await this.repo.findById(id);
    if (!hostel) throw new NotFoundException('Hostel not found');
    return hostel;
  }

  async update(id: string, dto: UpdateHostelDto): Promise<Hostel> {
    await this.getOrThrow(id);
    const { customFields, ...rest } = dto;
    const patch: Partial<Hostel> = { ...rest } as Partial<Hostel>;
    if (customFields) patch.customFields = await this.customFields.validate('hostel', customFields, id);
    return this.repo.update(id, patch);
  }

  /** Called by the reviews module after a review is added or hidden. */
  async setRating(id: string, ratingAvg: number, ratingCount: number): Promise<void> {
    await this.repo.update(id, { ratingAvg, ratingCount });
  }

  async setStatus(id: string, status: Hostel['status']): Promise<Hostel> {
    await this.getOrThrow(id);
    return this.repo.update(id, { status });
  }

  async addGallery(user: AuthUser, id: string, mediaIds: string[]): Promise<HostelView> {
    await this.getOrThrow(id);
    await this.media.attach(user, mediaIds, 'hostel', id);
    await this.repo.addGallery(id, mediaIds);
    return this.view(user, id);
  }

  async setCover(user: AuthUser, id: string, mediaId: string): Promise<HostelView> {
    await this.getOrThrow(id);
    await this.media.attach(user, [mediaId], 'hostel', id);
    await this.repo.addGallery(id, [mediaId]);
    await this.repo.update(id, { coverImageId: mediaId });
    return this.view(user, id);
  }

  async removeFromGallery(user: AuthUser, id: string, mediaId: string): Promise<HostelView> {
    const hostel = await this.getOrThrow(id);
    await this.repo.removeGallery(id, mediaId);
    if (hostel.coverImageId === mediaId) await this.repo.update(id, { coverImageId: null });
    return this.view(user, id);
  }

  // ---------- helpers ----------
  private findByIdOrSlug(idOrSlug: string) {
    return isValidObjectId(idOrSlug) ? this.repo.findById(idOrSlug) : this.repo.findBySlug(idOrSlug);
  }

  private async uniqueSlug(name: string): Promise<string> {
    const base = slugify(name) || 'hostel';
    let slug = base;
    for (let i = 2; await this.repo.findBySlug(slug); i++) slug = `${base}-${i}`;
    return slug;
  }
}
