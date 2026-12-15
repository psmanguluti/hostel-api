import { BaseRepository } from '../../../common/domain/base.repository';
import { Complaint, ComplaintMessage, StatusChange } from './complaint.entity';

export abstract class ComplaintRepository extends BaseRepository<Complaint> {
  abstract addMessage(id: string, message: ComplaintMessage): Promise<Complaint | null>;
  abstract findSlaBreached(now: Date, openStatuses: string[]): Promise<Complaint[]>;
  abstract markBreachNotified(ids: string[]): Promise<void>;
  abstract findResolved(limit: number): Promise<Complaint[]>;
  /** Atomically changes status, appends history and applies extra field changes. */
  abstract applyTransition(id: string, change: StatusChange, set?: Partial<Complaint>): Promise<Complaint | null>;
}
