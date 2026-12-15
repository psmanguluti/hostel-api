import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { Page } from '../../../common/domain/base.repository';
import { toSort } from '../../../common/dto/pagination.dto';
import { BookingsService } from '../../bookings/application/bookings.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { SettingsService } from '../../settings/application/settings.service';
import { UsersService } from '../../users/application/users.service';
import { Notice } from '../domain/notice.entity';
import { feedFilter, noticeVisibleTo, Viewer } from '../domain/notice-logic';
import { NoticeRepository } from '../domain/notice.repository';
import { CreateNoticeDto, NoticeManageQueryDto, UpdateNoticeDto } from './dto/notice.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Injectable()
export class NoticesService {
  private readonly logger = new Logger('Notices');

  constructor(
    private readonly repo: NoticeRepository,
    private readonly bookings: BookingsService,
    private readonly users: UsersService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Staff may only target their own hostels; an "all hostels" notice needs global scope. */
  private assertTargets(user: AuthUser, hostelIds: string[]) {
    if (!hostelIds.length) {
      if (!user.globalScope) throw new ForbiddenException('Choose the hostels this notice is for');
      return;
    }
    if (!user.globalScope && hostelIds.some((h) => !(user.hostelIds ?? []).includes(h))) throw new ForbiddenException('You can only post to your own hostels');
  }

  async create(user: AuthUser, dto: CreateNoticeDto): Promise<Notice> {
    const hostelIds = dto.hostelIds ?? [];
    this.assertTargets(user, hostelIds);
    return this.repo.create({
      title: dto.title, body: dto.body, hostelIds, audienceRoles: dto.audienceRoles ?? [], pinned: !!dto.pinned,
      publishAt: dto.publishAt ? new Date(dto.publishAt) : undefined, expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      notify: dto.notify ?? true, status: 'draft', createdBy: user.id,
    } as Partial<Notice>);
  }

  async update(user: AuthUser, id: string, dto: UpdateNoticeDto): Promise<Notice> {
    const notice = await this.loadManaged(user, id);
    if (dto.hostelIds) this.assertTargets(user, dto.hostelIds);
    const { publishAt, expiresAt, ...rest } = dto;
    return this.repo.update(id, {
      ...rest, ...(publishAt ? { publishAt: new Date(publishAt) } : {}), ...(expiresAt ? { expiresAt: new Date(expiresAt) } : {}),
    } as Partial<Notice>).then((n) => n ?? notice);
  }

  /** Publishes now (or schedules when publishAt is in the future) and sends the messages. */
  async publish(user: AuthUser, id: string): Promise<Notice> {
    const notice = await this.loadManaged(user, id);
    if (!['draft', 'scheduled'].includes(notice.status)) throw new BadRequestException('Only drafts can be published');
    if (notice.publishAt && new Date(notice.publishAt) > new Date()) return this.repo.update(id, { status: 'scheduled' });
    return this.publishNow(notice);
  }

  async archive(user: AuthUser, id: string): Promise<Notice> {
    await this.loadManaged(user, id);
    return this.repo.update(id, { status: 'archived' });
  }

  /** The noticeboard for the caller: published, current and meant for their roles and hostels. */
  async feed(user: AuthUser, q: PaginationQueryDto): Promise<Page<Notice>> {
    const viewer = await this.viewerFor(user);
    return this.repo.paginate(feedFilter(viewer, new Date()), { page: q.page, limit: q.limit, sort: { pinned: -1, publishedAt: -1 } });
  }

  async get(user: AuthUser, id: string): Promise<Notice> {
    const notice = await this.repo.findById(id);
    if (!notice) throw new NotFoundException('Notice not found');
    const managed = notice.createdBy === user.id || (user.globalScope && user.permissions.some((p) => p === '*' || p.startsWith('notices:')));
    if (!managed && !noticeVisibleTo(notice, await this.viewerFor(user), new Date())) throw new NotFoundException('Notice not found');
    return notice;
  }

  async listManaged(user: AuthUser, q: NoticeManageQueryDto): Promise<Page<Notice>> {
    const filter: Record<string, any> = {};
    if (q.status) filter.status = q.status;
    if (!user.globalScope) filter.$or = [{ createdBy: user.id }, { hostelIds: { $in: user.hostelIds ?? [] } }];
    return this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort) });
  }

  /** Scheduled: publishes notices whose publishAt has arrived. */
  async publishScheduled(): Promise<number> {
    const due = await this.repo.find({ status: 'scheduled', publishAt: { $lte: new Date() } });
    for (const n of due) await this.publishNow(n);
    return due.length;
  }

  // ------------------------------------------------------------ helpers
  private async publishNow(notice: Notice): Promise<Notice> {
    const published = await this.repo.update(notice.id, { status: 'published', publishedAt: new Date() });
    if (notice.notify) void this.sendMessages(published);
    return published;
  }

  private async sendMessages(notice: Notice) {
    try {
      const wantsStudents = !notice.audienceRoles.length || notice.audienceRoles.includes('student');
      const staffRoles = notice.audienceRoles.filter((r) => r !== 'student');
      const wantsStaff = !notice.audienceRoles.length || staffRoles.length > 0;
      const ids = new Set<string>();
      if (wantsStudents) (await this.bookings.activeStudentIds(notice.hostelIds)).forEach((i) => ids.add(i));
      if (wantsStaff) {
        const globalRoles = await this.settings.get<string[]>('access.globalRoles');
        (await this.users.findStaffByHostels(notice.hostelIds, globalRoles, staffRoles)).forEach((u) => ids.add(u.id));
      }
      await this.notifications.notify('notice.published', Array.from(ids), { title: notice.title, body: notice.body.slice(0, 500), noticeId: notice.id }, { hostelId: notice.hostelIds[0] });
    } catch (e: any) {
      this.logger.error(`Could not send messages for notice ${notice.id}: ${e?.message}`);
    }
  }

  private async viewerFor(user: AuthUser): Promise<Viewer> {
    const hostelIds = new Set<string>(user.hostelIds ?? []);
    if (user.roles.includes('student') || user.roles.includes('parent')) (await this.bookings.hostelIdsFor(user.id)).forEach((h) => hostelIds.add(h));
    return { roles: user.roles, hostelIds: Array.from(hostelIds), globalScope: user.globalScope };
  }

  private async loadManaged(user: AuthUser, id: string): Promise<Notice> {
    const notice = await this.repo.findById(id);
    if (!notice) throw new NotFoundException('Notice not found');
    if (!user.globalScope && notice.createdBy !== user.id && !notice.hostelIds.some((h) => (user.hostelIds ?? []).includes(h))) {
      throw new NotFoundException('Notice not found');
    }
    return notice;
  }
}
