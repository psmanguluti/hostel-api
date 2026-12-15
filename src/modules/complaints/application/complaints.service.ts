import {
  BadRequestException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { canAccessHostel } from '../../../common/auth/scope';
import { CounterService } from '../../../common/counters/counter.service';
import { Page } from '../../../common/domain/base.repository';
import { escapeRegex, toSort } from '../../../common/dto/pagination.dto';
import {
  availableTransitions, checkTransition, isFinalState, isTransitionDefined, WorkflowDefinition,
} from '../../../common/workflow/workflow';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { MediaView } from '../../media/application/dto/media.dto';
import { MediaService } from '../../media/application/media.service';
import { CustomFieldsService } from '../../settings/application/custom-fields.service';
import { SettingsService } from '../../settings/application/settings.service';
import { UsersService } from '../../users/application/users.service';
import { Complaint } from '../domain/complaint.entity';
import { ComplaintRepository } from '../domain/complaint.repository';
import {
  AddMessageDto, ComplaintQueryDto, CreateComplaintDto, RateDto, TransitionDto,
} from './dto/complaint.dto';

export type ComplaintView = Omit<Complaint, 'reporterId'> & {
  reporterId?: string;
  statusLabel: string;
  overdue: boolean;
  attachments: MediaView[];
  availableTransitions: Array<{ to: string; label: string; requireNote: boolean }>;
};

@Injectable()
export class ComplaintsService {
  constructor(
    private readonly repo: ComplaintRepository,
    private readonly settings: SettingsService,
    private readonly counters: CounterService,
    private readonly media: MediaService,
    private readonly users: UsersService,
    private readonly customFields: CustomFieldsService,
    private readonly notifications: NotificationsService,
  ) {}

  private readAll = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.COMPLAINTS_READ_ALL);
  private manage = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.COMPLAINTS_MANAGE);

  // ------------------------------------------------------------ create
  async create(user: AuthUser, dto: CreateComplaintDto): Promise<ComplaintView> {
    if (!(await this.settings.isEnabled('complaints', dto.hostelId))) {
      throw new ForbiddenException('Complaints are not enabled for this hostel');
    }
    if (dto.anonymous && !(await this.settings.get<boolean>('complaints.allowAnonymous', dto.hostelId))) {
      throw new BadRequestException('Anonymous complaints are not allowed');
    }
    const categories = await this.settings.get<any[]>('complaints.categories', dto.hostelId);
    const category = categories.find((c) => c.code === dto.category);
    if (!category) throw new BadRequestException(`Unknown category "${dto.category}"`);

    const workflow = await this.settings.get<WorkflowDefinition>('complaints.workflow', dto.hostelId);
    const prefix = await this.settings.get<string>('complaints.refPrefix');
    const now = new Date();

    const complaint = await this.repo.create({
      refNo: await this.counters.reference(prefix),
      reporterId: user.id,
      anonymous: !!dto.anonymous,
      hostelId: dto.hostelId,
      roomId: dto.roomId,
      category: dto.category,
      subject: dto.subject,
      description: dto.description,
      priority: category.priority,
      sensitive: !!category.sensitive,
      status: workflow.initial,
      slaDueAt: new Date(now.getTime() + category.slaHours * 3_600_000),
      attachmentIds: [],
      messages: [],
      history: [{ to: workflow.initial, by: user.id, at: now }],
      customFields: await this.customFields.validate('complaint', dto.customFields, dto.hostelId),
    } as Partial<Complaint>);

    if (dto.attachmentIds?.length) {
      try {
        await this.media.attach(user, dto.attachmentIds, 'complaint', complaint.id);
        await this.repo.update(complaint.id, { attachmentIds: dto.attachmentIds });
        complaint.attachmentIds = dto.attachmentIds;
      } catch (e) {
        await this.repo.delete(complaint.id); // do not keep a half created complaint
        throw e;
      }
    }
    void this.notifications.notify('complaint.received', [user.id], {
      refNo: complaint.refNo, subject: complaint.subject, slaDue: complaint.slaDueAt?.toISOString().slice(0, 16).replace('T', ' '), complaintId: complaint.id,
    }, { hostelId: dto.hostelId });
    return this.toView(user, complaint);
  }

  // ------------------------------------------------------------ read
  async list(user: AuthUser, q: ComplaintQueryDto): Promise<Page<ComplaintView>> {
    const filter: Record<string, any> = {};
    if (this.readAll(user)) {
      if (!hasPermission(user.permissions, PERMISSIONS.COMPLAINTS_READ_SENSITIVE)) {
        filter.$and = [{ $or: [{ sensitive: false }, { reporterId: user.id }] }];
      }
      if (q.assigneeId) filter.assigneeId = q.assigneeId;
      // staff only see the hostels they are assigned to (global roles see everything)
      if (!user.globalScope) {
        filter.hostelId = q.hostelId ? (canAccessHostel(user, q.hostelId) ? q.hostelId : { $in: [] }) : { $in: user.hostelIds ?? [] };
      } else if (q.hostelId) {
        filter.hostelId = q.hostelId;
      }
    } else {
      filter.reporterId = user.id; // students only ever see their own complaints
    }
    if (q.status) filter.status = q.status;
    if (q.category) filter.category = q.category;
    if (q.priority) filter.priority = q.priority;
    if (q.overdue) {
      filter.slaDueAt = { $lt: new Date() };
      filter.status = { $nin: ['resolved', 'closed', 'rejected'] };
    }
    if (q.search) {
      const rx = new RegExp(escapeRegex(q.search), 'i');
      filter.$or = [{ refNo: rx }, { subject: rx }];
    }
    const page = await this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort) });
    const items = await Promise.all(page.items.map((c) => this.toView(user, c, { light: true })));
    return { ...page, items };
  }

  async get(user: AuthUser, id: string): Promise<ComplaintView> {
    return this.toView(user, await this.loadAccessible(user, id));
  }

  // ------------------------------------------------------------ actions
  async addMessage(user: AuthUser, id: string, dto: AddMessageDto): Promise<ComplaintView> {
    const complaint = await this.loadAccessible(user, id);
    const workflow = await this.workflowFor(complaint);
    if (isFinalState(workflow, complaint.status)) throw new BadRequestException('This complaint is closed');

    const staff = this.manage(user);
    if (dto.internal && !staff) throw new ForbiddenException('Only staff can add internal notes');
    if (dto.attachmentIds?.length) await this.media.attach(user, dto.attachmentIds, 'complaint', complaint.id);

    const updated = await this.repo.addMessage(id, {
      authorId: user.id,
      authorRole: complaint.reporterId === user.id ? 'reporter' : 'staff',
      body: dto.body,
      internal: !!dto.internal,
      attachmentIds: dto.attachmentIds ?? [],
      createdAt: new Date(),
    });
    return this.toView(user, updated);
  }

  async transition(user: AuthUser, id: string, dto: TransitionDto): Promise<ComplaintView> {
    const complaint = await this.loadAccessible(user, id);
    const workflow = await this.workflowFor(complaint);
    const check = checkTransition(workflow, complaint.status, dto.to, {
      permissions: user.permissions,
      isOwner: complaint.reporterId === user.id,
    });
    if (!check.ok) throw new BadRequestException((check as any).reason);
    if ((check as any).transition.requireNote && !dto.note?.trim()) {
      throw new BadRequestException('A note is required for this change');
    }

    const now = new Date();
    const set: Partial<Complaint> = {};
    if (dto.to === 'resolved') set.resolvedAt = now;
    if (isFinalState(workflow, dto.to)) set.closedAt = now;
    const updated = await this.repo.applyTransition(id, { from: complaint.status, to: dto.to, by: user.id, note: dto.note, at: now }, set);
    if (complaint.reporterId !== user.id) {
      void this.notifications.notify('complaint.status', [complaint.reporterId], {
        refNo: complaint.refNo, statusLabel: workflow.states[dto.to]?.label ?? dto.to, note: dto.note ?? '', complaintId: complaint.id,
      }, { hostelId: complaint.hostelId });
    }
    return this.toView(user, updated);
  }

  async assign(user: AuthUser, id: string, assigneeId: string): Promise<ComplaintView> {
    await this.loadAccessible(user, id);
    if (!this.manage(user)) throw new ForbiddenException('Only staff can assign complaints');
    const assignee = await this.users.getById(assigneeId);
    if (assignee.status !== 'active') throw new BadRequestException('Assignee account is not active');
    const updated = await this.repo.update(id, { assigneeId });
    return this.toView(user, updated);
  }

  async rate(user: AuthUser, id: string, dto: RateDto): Promise<ComplaintView> {
    const complaint = await this.loadAccessible(user, id);
    if (complaint.reporterId !== user.id) throw new ForbiddenException('Only the person who lodged the complaint can rate it');
    if (!['resolved', 'closed'].includes(complaint.status)) throw new BadRequestException('You can rate once the complaint is resolved');
    if (complaint.rating) throw new BadRequestException('You have already rated this complaint');
    const updated = await this.repo.update(id, { rating: { stars: dto.stars, comment: dto.comment, at: new Date() } });
    return this.toView(user, updated);
  }

  // ------------------------------------------------------------ helpers
  /** Loads a complaint the caller may see; unknown and forbidden both answer 404 to avoid leaking ids. */
  private async loadAccessible(user: AuthUser, id: string): Promise<Complaint> {
    const complaint = await this.repo.findById(id);
    if (!complaint) throw new NotFoundException('Complaint not found');
    const owner = complaint.reporterId === user.id;
    if (owner) return complaint;
    if (!this.readAll(user) || !canAccessHostel(user, complaint.hostelId)) throw new NotFoundException('Complaint not found');
    if (complaint.sensitive && !hasPermission(user.permissions, PERMISSIONS.COMPLAINTS_READ_SENSITIVE)) {
      throw new NotFoundException('Complaint not found');
    }
    return complaint;
  }

  private workflowFor(c: Complaint) {
    return this.settings.get<WorkflowDefinition>('complaints.workflow', c.hostelId);
  }

  private async toView(user: AuthUser, c: Complaint, opts: { light?: boolean } = {}): Promise<ComplaintView> {
    const workflow = await this.workflowFor(c);
    const owner = c.reporterId === user.id;
    const staff = this.readAll(user);
    const hideIdentity = c.anonymous && !owner && !hasPermission(user.permissions, PERMISSIONS.COMPLAINTS_READ_IDENTITY);

    const transitions = availableTransitions(workflow, c.status, { permissions: user.permissions, isOwner: owner }).map((t) => ({
      to: t.to, label: workflow.states[t.to]?.label ?? t.to, requireNote: !!t.requireNote,
    }));
    const messages = (c.messages ?? []).filter((m) => !m.internal || staff);

    const { reporterId, ...rest } = c;
    return {
      ...rest,
      reporterId: hideIdentity ? undefined : reporterId,
      messages: opts.light ? [] : messages,
      statusLabel: workflow.states[c.status]?.label ?? c.status,
      overdue: !!c.slaDueAt && new Date(c.slaDueAt) < new Date() && !isFinalState(workflow, c.status) && c.status !== 'resolved',
      attachments: opts.light ? [] : await this.media.resolve(c.attachmentIds),
      availableTransitions: transitions,
    };
  }

  // ------------------------------------------------------------ scheduled jobs
  /** Alerts the hostel's staff once when a complaint passes its SLA deadline. */
  async processSla(): Promise<number> {
    const open = ['new', 'acknowledged', 'investigating', 'info_requested', 'escalated', 'reopened'];
    const breached = await this.repo.findSlaBreached(new Date(), open);
    for (const c of breached) {
      await this.notifications.notifyStaff('sla.breach', c.hostelId, PERMISSIONS.COMPLAINTS_MANAGE, {
        kind: 'complaint', refNo: c.refNo, category: c.category, complaintId: c.id,
      });
    }
    await this.repo.markBreachNotified(breached.map((c) => c.id));
    return breached.length;
  }

  /** Closes complaints that stayed "resolved" longer than complaints.autoCloseDays without a reply from the reporter. */
  async autoClose(): Promise<number> {
    let closed = 0;
    for (const c of await this.repo.findResolved(500)) {
      const days = await this.settings.get<number>('complaints.autoCloseDays', c.hostelId);
      if (!days || !c.resolvedAt || new Date(c.resolvedAt).getTime() > Date.now() - days * 86_400_000) continue;
      const workflow = await this.workflowFor(c);
      if (!isTransitionDefined(workflow, 'resolved', 'closed')) continue;
      await this.repo.applyTransition(c.id, { from: 'resolved', to: 'closed', by: 'system', note: `Closed automatically after ${days} days`, at: new Date() }, { closedAt: new Date() });
      closed++;
    }
    return closed;
  }
}
