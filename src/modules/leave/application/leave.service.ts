import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { canAccessHostel, hostelScopeFilter } from '../../../common/auth/scope';
import { CounterService } from '../../../common/counters/counter.service';
import { Page } from '../../../common/domain/base.repository';
import { toSort } from '../../../common/dto/pagination.dto';
import { availableTransitions, checkTransition, isFinalState, WorkflowDefinition } from '../../../common/workflow/workflow';
import { BookingsService } from '../../bookings/application/bookings.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { SettingsService } from '../../settings/application/settings.service';
import { LeaveRequest } from '../domain/leave.entity';
import { LeaveRepository } from '../domain/leave.repository';
import { evaluateLeave, LeaveRules, overlaps } from '../domain/leave-logic';
import { CreateLeaveDto, LeaveQueryDto, LeaveTransitionDto } from './dto/leave.dto';

@Injectable()
export class LeaveService {
  constructor(
    private readonly repo: LeaveRepository,
    private readonly bookings: BookingsService,
    private readonly settings: SettingsService,
    private readonly counters: CounterService,
    private readonly notifications: NotificationsService,
  ) {}

  private readAll = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.LEAVE_READ_ALL);
  private wf = (hostelId: string) => this.settings.get<WorkflowDefinition>('leave.workflow', hostelId);

  async create(user: AuthUser, dto: CreateLeaveDto) {
    const booking = await this.bookings.currentFor(user.id);
    if (!booking) throw new ForbiddenException('Only residents with a confirmed booking can request leave');
    const hostelId = booking.hostelId;
    if (!(await this.settings.isEnabled('leave', hostelId))) throw new ForbiddenException('Leave requests are not enabled for this hostel');

    const from = new Date(dto.from), to = new Date(dto.to);
    const problems = evaluateLeave(await this.settings.get<LeaveRules>('leave.rules', hostelId), { from, to, type: dto.type }, new Date());
    if (problems.length) throw new BadRequestException(problems);

    const mine = await this.repo.find({ studentId: user.id, status: { $in: ['pending', 'approved'] } });
    if (mine.some((r) => overlaps({ from, to }, { from: new Date(r.from), to: new Date(r.to) }))) {
      throw new ConflictException('You already have a leave request for these dates');
    }
    const workflow = await this.wf(hostelId);
    const leave = await this.repo.create({
      refNo: await this.counters.reference(await this.settings.get<string>('leave.refPrefix')),
      studentId: user.id, hostelId, type: dto.type, from, to, destination: dto.destination, contactPhone: dto.contactPhone, reason: dto.reason,
      status: workflow.initial, history: [{ to: workflow.initial, by: user.id, at: new Date() }],
    } as Partial<LeaveRequest>);
    return this.view(user, leave);
  }

  async list(user: AuthUser, q: LeaveQueryDto): Promise<Page<LeaveRequest>> {
    const filter: Record<string, any> = {};
    if (this.readAll(user)) {
      Object.assign(filter, hostelScopeFilter(user));
      if (q.hostelId) {
        if (!canAccessHostel(user, q.hostelId)) return { items: [], total: 0, page: q.page, limit: q.limit };
        filter.hostelId = q.hostelId;
      }
    } else {
      filter.studentId = user.id;
    }
    if (q.status) filter.status = q.status;
    if (q.away === 'true') {
      const now = new Date();
      Object.assign(filter, { status: 'approved', from: { $lte: now }, to: { $gte: now } });
    }
    return this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort, { from: -1 }) });
  }

  async get(user: AuthUser, id: string) {
    return this.view(user, await this.loadAccessible(user, id));
  }

  /** approve / reject / cancel / returned, according to the configurable workflow. */
  async transition(user: AuthUser, id: string, dto: LeaveTransitionDto) {
    const leave = await this.loadAccessible(user, id);
    const workflow = await this.wf(leave.hostelId);
    const check = checkTransition(workflow, leave.status, dto.to, { permissions: user.permissions, isOwner: leave.studentId === user.id });
    if (!check.ok) throw new BadRequestException((check as any).reason);
    if ((check as any).transition.requireNote && !dto.note?.trim()) throw new BadRequestException('A note is required for this change');

    const set: Partial<LeaveRequest> = {};
    if (dto.to === 'returned') {
      set.returnedAt = new Date();
      set.late = new Date() > new Date(leave.to);
    }
    const moved = await this.repo.applyTransition(id, { from: leave.status, to: dto.to, by: user.id, note: dto.note, at: new Date() }, set);
    if (!moved) throw new ConflictException('The request changed in the meantime');
    if (leave.studentId !== user.id) {
      void this.notifications.notify('leave.status', [leave.studentId], { refNo: leave.refNo, statusLabel: workflow.states[dto.to]?.label ?? dto.to, note: dto.note ?? '', leaveId: leave.id }, { hostelId: leave.hostelId });
    }
    return this.view(user, moved);
  }

  /** Students who should be back already (approved leave past its return time). Used for night roll-call. */
  async overdueReturns(user: AuthUser) {
    const filter = { ...hostelScopeFilter(user), status: 'approved', to: { $lt: new Date() } };
    return this.repo.find(filter, { to: 1 });
  }

  private async loadAccessible(user: AuthUser, id: string): Promise<LeaveRequest> {
    const leave = await this.repo.findById(id);
    if (!leave) throw new NotFoundException('Leave request not found');
    if (leave.studentId === user.id) return leave;
    if (this.readAll(user) && canAccessHostel(user, leave.hostelId)) return leave;
    throw new NotFoundException('Leave request not found');
  }

  private async view(user: AuthUser, leave: LeaveRequest) {
    const workflow = await this.wf(leave.hostelId);
    return {
      ...leave,
      statusLabel: workflow.states[leave.status]?.label ?? leave.status,
      final: isFinalState(workflow, leave.status),
      availableTransitions: availableTransitions(workflow, leave.status, { permissions: user.permissions, isOwner: leave.studentId === user.id })
        .map((t) => ({ to: t.to, label: workflow.states[t.to]?.label ?? t.to, requireNote: !!t.requireNote })),
    };
  }
}
