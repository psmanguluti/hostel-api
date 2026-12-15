import { BaseRepository } from '../../../common/domain/base.repository';
import { Invoice } from './invoice.entity';

export abstract class InvoiceRepository extends BaseRepository<Invoice> {
  /** Updates only when `rev` still matches (another request has not changed the invoice meanwhile). */
  abstract saveIfUnchanged(id: string, rev: number, patch: Partial<Invoice>): Promise<Invoice | null>;
}
