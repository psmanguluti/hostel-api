import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Page, PageOptions } from '../../../common/domain/base.repository';
import { AuditLog } from '../domain/audit-log.entity';
import { AuditLogRepository } from '../domain/audit-log.repository';
import { AuditLogDocument } from './audit-log.schema';

@Injectable()
export class MongoAuditLogRepository extends AuditLogRepository {
  constructor(@InjectModel(AuditLogDocument.name) private readonly model: Model<any>) {
    super();
  }

  async append(entry: Omit<AuditLog, 'id'>): Promise<void> {
    await this.model.create(entry);
  }

  async paginate(filter: Record<string, any>, options: PageOptions = {}): Promise<Page<AuditLog>> {
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;
    const [docs, total] = await Promise.all([
      this.model.find(filter).sort({ at: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.model.countDocuments(filter),
    ]);
    const items = docs.map((d: any) => {
      const { _id, ...rest } = d;
      return { id: String(_id), ...rest } as AuditLog;
    });
    return { items, total, page, limit };
  }
}
