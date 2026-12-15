import {
  BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException,
} from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { canAccessHostel } from '../../../common/auth/scope';
import { CounterService } from '../../../common/counters/counter.service';
import { Page } from '../../../common/domain/base.repository';
import { escapeRegex, toSort } from '../../../common/dto/pagination.dto';
import {
  availableTransitions, checkTransition, isFinalState, WorkflowDefinition,
} from '../../../common/workflow/workflow';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { MediaView } from '../../media/application/dto/media.dto';
import { MediaService } from '../../media/application/media.service';
import { RoomsService } from '../../rooms/application/rooms.service';
import { CustomFieldsService } from '../../settings/application/custom-fields.service';
import { SettingsService } from '../../settings/application/settings.service';
import { UsersService } from '../../users/application/users.service';
import { FaultTicket } from '../domain/fault.entity';
import { FaultRepository } from '../domain/fault.repository';
import {
  AssignFaultDto, CreateFaultDto, FaultQueryDto, FaultTransitionDto, WorkLogDto,
} from './dto/fault.dto';

export type FaultView = FaultTicket & {
  statusLabel: string;
  overdue: boolean;
  attachments: MediaView[];
  availableTransitions: Array<{ to: string; label: string; requireNote: boolean }>;
};

@Injectable()
export class FaultsService {
  private readonly logger = new Logger('Faults');

  constructor(
    private readonly repo: FaultRepository,
    private readonly settings: SettingsService,
    private readonly counters: CounterService,
    private readonly media: MediaService,
    private readonly users: UsersService,
    private readonly rooms: RoomsService,
    private readonly customFields: CustomFieldsService,
    private readonly notifications: NotificationsService,
  ) {}

  private readAll = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.FAULTS_READ_ALL);
  private manage = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.FAULTS_MANAGE);

  async create(user: AuthUser, dto: CreateFaultDto): Promise<FaultView> {
    if (!(await this.settings.isEnabled('faults', dto.hostelId))) throw new ForbiddenException('Fault reporting is not enabled for this hostel');
    if (!dto.roomId && !dto.location) throw new BadRequestException('Tell us where the problem is: pick a room or describe the location');
    if (dto.roomId) {
      const room = await this.rooms.getOrThrow(dto.roomId);
      if (room.hostelId !== dto.hostelId) throw new BadRequestException('That room is not in the selected hostel');
    }
    const categories = await this.settings.get<any[]>('faults.categories', dto.hostelId);
    const category = categories.find((c) => c.code === dto.category);
    if (!category) throw new BadRequestException(`Unknown category "${dto.category}"`);

    const workflow = await this.settings.get<WorkflowDefinition>('faults.workflow', dto.hostelId);
    const prefix = await this.settings.get<string>('faults.refPrefix');
    const priority = dto.urgent ? 'urgent' : category.priority;
    const now = new Date();
    const slaHours = priority === 'urgent' ? Math.min(category.slaHours, 6) : category.slaHours;

    const fault = await this.repo.create({
      refNo: await this.counters.reference(prefix),
      reporterId: user.id,
      hostelId: dto.hostelId,
      roomId: dto.roomId,
      location: dto.location,
      category: dto.category,
      description: dto.description,
      priority,
      status: workflow.initial,
      slaDueAt: new Date(now.getTime() + slaHours * 3_600_000),
      attachmentIds: [],
      workLog: [],
      cost: 0,
      history: [{ to: workflow.initial, by: user.id, at: now }],
      customFields: await this.customFields.validate('fault', dto.customFields, dto.hostelId),
    } as Partial<FaultTicket>);

    if (dto.attachmentIds?.length) {
      try {
        await this.media.attach(user, dto.attachmentIds, 'fault', fault.id);
        await this.repo.update(fault.id, { attachmentIds: dto.attachmentIds });
        fault.attachmentIds = dto.attachmentIds;
      } catch (e) {
        await this.repo.delete(fault.id);
        throw e;
      }
    }
    void this.notifications.notify('fault.received', [user.id], {
      refNo: fault.refNo, category: dto.category, slaDue: fault.slaDueAt?.toISOString().slice(0, 16).replace('T', ' '), faultId: fault.id,
    }, { hostelId: dto.hostelId });
    if (priority === 'urgent') {
      this.logger.warn(`URGENT fault ${fault.refNo} (${dto.category}) reported in hostel ${dto.hostelId}`);
      void this.notifications.notifyStaff('fault.urgent', dto.hostelId, PERMISSIONS.FAULTS_MANAGE, {
        refNo: fault.refNo, category: dto.category, location: dto.location ?? `room ${dto.roomId}`, faultId: fault.id,
      });
    }
    return this.toView(user, fault);
  }

  async list(user: AuthUser, q: FaultQueryDto): Promise<Page<FaultView>> {
    const filter: Record<string, any> = {};
    if (this.readAll(user)) {
      if (q.assigneeId) filter.assigneeId = q.assigneeId;
      if (q.roomId) filter.roomId = q.roomId;
      if (!user.globalScope) {
        filter.hostelId = q.hostelId ? (canAccessHostel(user, q.hostelId) ? q.hostelId : { $in: [] }) : { $in: user.hostelIds ?? [] };
      } else if (q.hostelId) {
        filter.hostelId = q.hostelId;
      }
    } else {
      filter.reporterId = user.id;
      if (q.roomId) filter.roomId = q.roomId;
    }
    if (q.status) filter.status = q.status;
    if (q.category) filter.category = q.category;
    if (q.priority) filter.priority = q.priority;
    if (q.overdue) {
      filter.slaDueAt = { $lt: new Date() };
      filter.status = { $nin: ['completed', 'verified', 'closed', 'rejected'] };
    }
    if (q.search) {
      const rx = new RegExp(escapeRegex(q.search), 'i');
      filter.$or = [{ refNo: rx }, { description: rx }, { location: rx }];
    }
    const page = await this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort) });
    const items = await Promise.all(page.items.map((f) => this.toView(user, f, true)));
    return { ...page, items };
  }

  async get(user: AuthUser, id: string): Promise<FaultView> {
    return this.toView(user, await this.loadAccessible(user, id));
  }

  async transition(user: AuthUser, id: string, dto: FaultTransitionDto): Promise<FaultView> {
    const fault = await this.loadAccessible(user, id);
    const workflow = await this.workflowFor(fault);
    const check = checkTransition(workflow, fault.status, dto.to, {
      permissions: user.permissions,
      isOwner: fault.reporterId === user.id,
    });
    if (!check.ok) throw new BadRequestException((check as any).reason);
    if ((check as any).transition.requireNote && !dto.note?.trim()) throw new BadRequestException('A note is required for this change');
    if (dto.to === 'assigned' && !fault.assigneeId) throw new BadRequestException('Assign a technician first');

    const now = new Date();
    const set: Partial<FaultTicket> = {};
    if (dto.to === 'completed') set.completedAt = now;
    if (isFinalState(workflow, dto.to)) set.closedAt = now;
    const updated = await this.repo.applyTransition(id, { from: fault.status, to: dto.to, by: user.id, note: dto.note, at: now }, set);
    if (fault.reporterId !== user.id) {
      void this.notifications.notify('fault.status', [fault.reporterId], {
        refNo: fault.refNo, statusLabel: workflow.states[dto.to]?.label ?? dto.to, note: dto.note ?? '', faultId: fault.id,
      }, { hostelId: fault.hostelId });
    }
    return this.toView(user, updated);
  }

  /** Assigns a technician and, when the workflow allows it, moves the ticket to "assigned". */
  async assign(user: AuthUser, id: string, dto: AssignFaultDto): Promise<FaultView> {
    const fault = await this.loadAccessible(user, id);
    if (!this.manage(user)) throw new ForbiddenException('Only staff can assign faults');
    const tech = await this.users.getById(dto.assigneeId);
    if (tech.status !== 'active') throw new BadRequestException('Technician account is not active');

    let updated = await this.repo.update(id, { assigneeId: dto.assigneeId });
    const workflow = await this.workflowFor(fault);
    const move = checkTransition(workflow, fault.status, 'assigned', { permissions: user.permissions, isOwner: false });
    if (move.ok) {
      updated = await this.repo.applyTransition(id, { from: fault.status, to: 'assigned', by: user.id, at: new Date() });
    }
    return this.toView(user, updated);
  }

  async addWorkLog(user: AuthUser, id: string, dto: WorkLogDto): Promise<FaultView> {
    const fault = await this.loadAccessible(user, id);
    if (!this.manage(user)) throw new ForbiddenException('Only maintenance staff can add work logs');
    const workflow = await this.workflowFor(fault);
    if (isFinalState(workflow, fault.status)) throw new BadRequestException('This ticket is closed');
    const updated = await this.repo.addWorkLog(id, { by: user.id, ...dto, at: new Date() });
    return this.toView(user, updated);
  }

  // ------------------------------------------------------------ helpers
  private async loadAccessible(user: AuthUser, id: string): Promise<FaultTicket> {
    const fault = await this.repo.findById(id);
    if (!fault) throw new NotFoundException('Fault ticket not found');
    if (fault.reporterId !== user.id && (!this.readAll(user) || !canAccessHostel(user, fault.hostelId))) throw new NotFoundException('Fault ticket not found');
    return fault;
  }

  private workflowFor(f: FaultTicket) {
    return this.settings.get<WorkflowDefinition>('faults.workflow', f.hostelId);
  }

  private async toView(user: AuthUser, f: FaultTicket, light = false): Promise<FaultView> {
    const workflow = await this.workflowFor(f);
    const owner = f.reporterId === user.id;
    const transitions = availableTransitions(workflow, f.status, { permissions: user.permissions, isOwner: owner }).map((t) => ({
      to: t.to, label: workflow.states[t.to]?.label ?? t.to, requireNote: !!t.requireNote,
    }));
    return {
      ...f,
      workLog: light || (!owner && !this.readAll(user)) ? [] : f.workLog,
      statusLabel: workflow.states[f.status]?.label ?? f.status,
      overdue: !!f.slaDueAt && new Date(f.slaDueAt) < new Date() && !['completed', 'verified'].includes(f.status) && !isFinalState(workflow, f.status),
      attachments: light ? [] : await this.media.resolve(f.attachmentIds),
      availableTransitions: transitions,
    };
  }

  /** Alerts the hostel's maintenance managers once when a fault passes its SLA deadline. */
  async processSla(): Promise<number> {
    const open = ['reported', 'triaged', 'assigned', 'in_progress', 'waiting_parts', 'reopened'];
    const breached = await this.repo.findSlaBreached(new Date(), open);
    for (const f of breached) {
      await this.notifications.notifyStaff('sla.breach', f.hostelId, PERMISSIONS.FAULTS_MANAGE, {
        kind: 'fault', refNo: f.refNo, category: f.category, faultId: f.id,
      });
    }
    await this.repo.markBreachNotified(breached.map((f) => f.id));
    return breached.length;
  }
}
