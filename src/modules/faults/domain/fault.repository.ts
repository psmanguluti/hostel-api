import { BaseRepository } from '../../../common/domain/base.repository';
import { FaultStatusChange, FaultTicket, WorkLogEntry } from './fault.entity';

export abstract class FaultRepository extends BaseRepository<FaultTicket> {
  abstract addWorkLog(id: string, entry: WorkLogEntry): Promise<FaultTicket | null>;
  abstract findSlaBreached(now: Date, openStatuses: string[]): Promise<FaultTicket[]>;
  abstract markBreachNotified(ids: string[]): Promise<void>;
  abstract applyTransition(id: string, change: FaultStatusChange, set?: Partial<FaultTicket>): Promise<FaultTicket | null>;
}
