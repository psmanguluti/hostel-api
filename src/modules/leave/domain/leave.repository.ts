import { BaseRepository } from '../../../common/domain/base.repository';
import { LeaveRequest, LeaveStatusChange } from './leave.entity';

export abstract class LeaveRepository extends BaseRepository<LeaveRequest> {
  abstract applyTransition(id: string, change: LeaveStatusChange, set?: Partial<LeaveRequest>): Promise<LeaveRequest | null>;
}
