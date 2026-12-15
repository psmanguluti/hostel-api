export type LedgerReason =
  | 'invoice' | 'payment' | 'refund' | 'late_fee' | 'adjustment' | 'void' | 'deposit_refund' | 'cancellation';

/**
 * One line of a student's account. Balance convention: POSITIVE = the student owes money,
 * NEGATIVE = the student has credit. Debits increase the balance, credits decrease it.
 */
export class LedgerEntry {
  id: string;
  studentId: string;
  type: 'debit' | 'credit';
  amount: number;
  reason: LedgerReason;
  balanceAfter: number;
  invoiceId?: string;
  paymentId?: string;
  note?: string;
  createdBy?: string;
  createdAt: Date;
}
