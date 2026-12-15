import { Injectable } from '@nestjs/common';
import { LedgerEntry, LedgerReason } from '../domain/ledger.entity';
import { LedgerRepository } from '../domain/ledger.repository';

/** The student account: every money movement is one immutable entry. Balance > 0 means the student owes. */
@Injectable()
export class LedgerService {
  constructor(private readonly repo: LedgerRepository) {}

  debit(studentId: string, amount: number, reason: LedgerReason, refs: { invoiceId?: string; paymentId?: string; note?: string; by?: string } = {}) {
    return this.post(studentId, 'debit', amount, reason, refs);
  }
  credit(studentId: string, amount: number, reason: LedgerReason, refs: { invoiceId?: string; paymentId?: string; note?: string; by?: string } = {}) {
    return this.post(studentId, 'credit', amount, reason, refs);
  }
  balanceOf(studentId: string) {
    return this.repo.balanceOf(studentId);
  }
  statement(studentId: string, page = 1, limit = 30) {
    return this.repo.list(studentId, page, limit);
  }

  private post(studentId: string, type: 'debit' | 'credit', amount: number, reason: LedgerReason, refs: any): Promise<LedgerEntry | null> {
    if (!(amount > 0)) return Promise.resolve(null); // zero movements are not recorded
    return this.repo.post({ studentId, type, amount, reason, invoiceId: refs.invoiceId, paymentId: refs.paymentId, note: refs.note, createdBy: refs.by });
  }
}
