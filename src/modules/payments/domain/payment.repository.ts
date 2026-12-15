import { BaseRepository, Page } from '../../../common/domain/base.repository';
import { Payment, PaymentEventRecord, ReconciliationRun } from './payment.entity';
import { PaymentStatus } from './payment-logic';

export abstract class PaymentRepository extends BaseRepository<Payment> {
  abstract findByReference(reference: string): Promise<Payment | null>;
  /** Stores a provider event; returns false when this eventId was already recorded (duplicate delivery). */
  abstract recordEvent(id: string, event: PaymentEventRecord): Promise<boolean>;
  /**
   * Atomically moves the payment to `to` ONLY if it is currently one of `from`. Returns the updated
   * payment for the single caller that won the race, null for everybody else (exactly-once guard).
   */
  abstract transition(id: string, from: PaymentStatus[], to: PaymentStatus, set?: Partial<Payment>, note?: string): Promise<Payment | null>;
  abstract findPendingOlderThan(date: Date): Promise<Payment[]>;
  abstract findForReconciliation(provider: string, start: Date, end: Date): Promise<Payment[]>;
}

export abstract class ReconciliationRepository {
  abstract save(run: Omit<ReconciliationRun, 'id' | 'createdAt'>): Promise<ReconciliationRun>;
  abstract list(page: number, limit: number): Promise<Page<ReconciliationRun>>;
}
