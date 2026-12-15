import { Page, PageOptions } from '../../../common/domain/base.repository';
import { AuditLog } from './audit-log.entity';

/** Append-only: there is intentionally no update or delete. */
export abstract class AuditLogRepository {
  abstract append(entry: Omit<AuditLog, 'id'>): Promise<void>;
  abstract paginate(filter: Record<string, any>, options?: PageOptions): Promise<Page<AuditLog>>;
}
