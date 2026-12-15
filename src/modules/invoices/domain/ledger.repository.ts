import { Page } from '../../../common/domain/base.repository';
import { LedgerEntry } from './ledger.entity';

export abstract class LedgerRepository {
  /** Atomically moves the student's balance and records the entry with the resulting balance. */
  abstract post(entry: Omit<LedgerEntry, 'id' | 'balanceAfter' | 'createdAt'>): Promise<LedgerEntry>;
  abstract balanceOf(studentId: string): Promise<number>;
  abstract list(studentId: string, page: number, limit: number): Promise<Page<LedgerEntry>>;
}
