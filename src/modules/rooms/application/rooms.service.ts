import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { Page } from '../../../common/domain/base.repository';
import { toSort } from '../../../common/dto/pagination.dto';
import { HostelsService } from '../../hostels/application/hostels.service';
import { MediaView } from '../../media/application/dto/media.dto';
import { MediaService } from '../../media/application/media.service';
import { CustomFieldsService } from '../../settings/application/custom-fields.service';
import { SettingsService } from '../../settings/application/settings.service';
import { pickBed } from '../domain/allocation';
import { Room } from '../domain/room.entity';
import { RoomRepository } from '../domain/room.repository';
import { BulkCreateRoomsDto, CreateRoomDto, RoomQueryDto, UpdateRoomDto } from './dto/room.dto';

export type RoomView = Room & { images: MediaView[] };

@Injectable()
export class RoomsService {
  constructor(
    private readonly repo: RoomRepository,
    private readonly hostels: HostelsService,
    private readonly media: MediaService,
    private readonly settings: SettingsService,
    private readonly customFields: CustomFieldsService,
  ) {}

  private async categoryFor(hostelId: string, code: string) {
    const categories = await this.settings.get<Array<{ code: string; capacity: number }>>('rooms.categories', hostelId);
    const found = categories.find((c) => c.code === code);
    if (!found) throw new BadRequestException(`Unknown room category "${code}". Allowed: ${categories.map((c) => c.code).join(', ')}`);
    return found;
  }

  private beds(capacity: number) {
    return Array.from({ length: capacity }, (_, i) => ({ number: i + 1, status: 'available' as const }));
  }

  async create(hostelId: string, dto: CreateRoomDto): Promise<Room> {
    await this.hostels.getOrThrow(hostelId);
    const category = await this.categoryFor(hostelId, dto.category);
    const capacity = dto.capacity ?? category.capacity;
    if (await this.repo.findOne({ hostelId, block: dto.block, number: dto.number })) {
      throw new ConflictException(`Room ${dto.number} already exists in ${dto.block}`);
    }
    const { customFields, ...rest } = dto;
    return this.repo.create({
      ...rest,
      hostelId,
      capacity,
      amenities: dto.amenities ?? [],
      beds: this.beds(capacity),
      status: 'available',
      imageIds: [],
      customFields: await this.customFields.validate('room', customFields, hostelId),
    } as Partial<Room>);
  }

  /** Creates many rooms at once: floors floorFrom..floorTo with roomsPerFloor each (e.g. 101..120). */
  async bulkCreate(hostelId: string, dto: BulkCreateRoomsDto) {
    await this.hostels.getOrThrow(hostelId);
    if (dto.floorTo < dto.floorFrom) throw new BadRequestException('floorTo must be >= floorFrom');
    const category = await this.categoryFor(hostelId, dto.category);
    const capacity = dto.capacity ?? category.capacity;

    const wanted: Array<{ floor: number; number: string }> = [];
    for (let floor = dto.floorFrom; floor <= dto.floorTo; floor++) {
      for (let i = 1; i <= dto.roomsPerFloor; i++) {
        wanted.push({ floor, number: `${floor}${String(i).padStart(2, '0')}` });
      }
    }
    if (wanted.length > 1000) throw new BadRequestException('Too many rooms in one request (max 1000)');

    const existing = new Set(await this.repo.existingNumbers(hostelId, dto.block, wanted.map((w) => w.number)));
    const toCreate = wanted.filter((w) => !existing.has(w.number));
    const created = await this.repo.createMany(
      toCreate.map(
        (w) =>
          ({
            hostelId, block: dto.block, floor: w.floor, number: w.number, category: dto.category, capacity,
            amenities: dto.amenities ?? [], beds: this.beds(capacity), status: 'available', imageIds: [], customFields: {},
          }) as Partial<Room>,
      ),
    );
    return { requested: wanted.length, created, skippedExisting: existing.size };
  }

  async list(user: AuthUser | undefined, hostelId: string, q: RoomQueryDto): Promise<Page<RoomView>> {
    const staff = !!user && hasPermission(user.permissions, PERMISSIONS.ROOMS_WRITE);
    await this.hostels.view(user, hostelId); // 404 for drafts when not staff
    const filter: Record<string, any> = { hostelId };
    if (q.category) filter.category = q.category;
    if (q.block) filter.block = q.block;
    if (q.floor !== undefined) filter.floor = q.floor;
    if (staff) {
      if (q.status) filter.status = q.status;
    } else {
      filter.status = { $ne: 'out_of_service' };
    }
    if (q.availableOnly) {
      filter.status = 'available';
      filter.beds = { $elemMatch: { status: 'available' } };
    }
    const page = await this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort, { block: 1, number: 1 }) });
    const items = await Promise.all(page.items.map((r) => this.withImages(r)));
    return { ...page, items };
  }

  async view(id: string): Promise<RoomView> {
    return this.withImages(await this.getOrThrow(id));
  }

  async getOrThrow(id: string): Promise<Room> {
    const room = await this.repo.findById(id);
    if (!room) throw new NotFoundException('Room not found');
    return room;
  }

  async update(id: string, dto: UpdateRoomDto): Promise<Room> {
    const room = await this.getOrThrow(id);
    const { customFields, ...rest } = dto;
    const patch: Partial<Room> = { ...rest } as Partial<Room>;
    if (dto.category) await this.categoryFor(room.hostelId, dto.category);
    if (customFields) patch.customFields = await this.customFields.validate('room', customFields, room.hostelId);
    return this.repo.update(id, patch);
  }

  async remove(id: string): Promise<void> {
    const room = await this.getOrThrow(id);
    if (room.beds.some((b) => b.status === 'occupied' || b.status === 'reserved')) {
      throw new BadRequestException('Room has occupied or reserved beds. Move the students first.');
    }
    await this.repo.delete(id);
  }

  async addImages(user: AuthUser, id: string, mediaIds: string[]): Promise<RoomView> {
    await this.getOrThrow(id);
    await this.media.attach(user, mediaIds, 'room', id);
    return this.withImages(await this.repo.addImages(id, mediaIds));
  }

  async removeImage(id: string, mediaId: string): Promise<RoomView> {
    await this.getOrThrow(id);
    return this.withImages(await this.repo.removeImage(id, mediaId));
  }

  async setBedStatus(id: string, bedNumber: number, status: string): Promise<Room> {
    const updated = await this.repo.setBedStatus(id, bedNumber, status);
    if (!updated) throw new NotFoundException('Room or bed not found');
    return updated;
  }

  /** Room types of a hostel with counts, free beds and showcase pictures (hostel detail page). */
  async roomTypes(user: AuthUser | undefined, hostelId: string) {
    await this.hostels.view(user, hostelId);
    const categories = await this.settings.get<Array<{ code: string; label: string }>>('rooms.categories', hostelId);
    const rows = await this.repo.categorySummary(hostelId);
    return Promise.all(
      rows.map(async (r) => ({
        category: r.category,
        label: categories.find((c) => c.code === r.category)?.label ?? r.category,
        rooms: r.rooms,
        capacity: r.capacity,
        availableBeds: r.availableBeds,
        sampleRoomId: r.sampleRoomId,
        images: await this.media.resolvePublic(r.sampleImageIds),
      })),
    );
  }

  // ------------------------------------------------------------ bed operations (used by bookings)
  /** Reserves a bed atomically. Returns false when somebody else got it first. */
  async reserveBed(roomId: string, bedNumber: number): Promise<boolean> {
    const room = await this.repo.findById(roomId);
    if (!room || room.status !== 'available') return false;
    return this.repo.transitionBed(roomId, bedNumber, ['available'], 'reserved');
  }
  occupyBed(roomId: string, bedNumber: number): Promise<boolean> {
    return this.repo.transitionBed(roomId, bedNumber, ['reserved'], 'occupied');
  }
  releaseBed(roomId: string, bedNumber: number): Promise<boolean> {
    return this.repo.transitionBed(roomId, bedNumber, ['reserved', 'occupied'], 'available');
  }

  /** Finds (but does not reserve) the best free bed for a student, honouring hostel and block gender policy. */
  async findAvailableBed(hostelId: string, category: string, gender: 'male' | 'female' | 'other' | undefined) {
    const hostel = await this.hostels.getOrThrow(hostelId);
    const candidates = await this.repo.findCandidates(hostelId, category, 200);
    return pickBed(candidates, hostel, gender);
  }

  /** Number of free beds of a category (used to decide between an offer and the waiting list). */
  async countFreeBeds(hostelId: string, category: string): Promise<number> {
    const rows = await this.repo.categorySummary(hostelId);
    return rows.find((r) => r.category === category)?.availableBeds ?? 0;
  }

  private async withImages(room: Room): Promise<RoomView> {
    return { ...room, images: await this.media.resolvePublic(room.imageIds) };
  }
}
