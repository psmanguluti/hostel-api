import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Page } from '../../../common/domain/base.repository';
import { LedgerEntry } from '../domain/ledger.entity';
import { LedgerRepository } from '../domain/ledger.repository';
import { LedgerEntryDocument, StudentAccountDocument } from './ledger.schema';

const map = (d: any): LedgerEntry => {
  const { _id, __v, ...rest } = d;
  return { id: String(_id), ...rest };
};

@Injectable()
export class MongoLedgerRepository extends LedgerRepository {
  constructor(
    @InjectModel(LedgerEntryDocument.name) private readonly entries: Model<any>,
    @InjectModel(StudentAccountDocument.name) private readonly accounts: Model<any>,
  ) {
    super();
  }

  async post(entry: Omit<LedgerEntry, 'id' | 'balanceAfter' | 'createdAt'>): Promise<LedgerEntry> {
    const delta = entry.type === 'debit' ? entry.amount : -entry.amount;
    // $inc is atomic, so concurrent postings never lose an update and every entry sees a consistent balance
    const account = await this.accounts
      .findOneAndUpdate({ _id: entry.studentId }, { $inc: { balance: delta } }, { upsert: true, new: true })
      .lean();
    const doc = await this.entries.create({ ...entry, balanceAfter: (account as any).balance });
    return map(doc.toObject());
  }

  async balanceOf(studentId: string): Promise<number> {
    const account: any = await this.accounts.findById(studentId).lean();
    return account?.balance ?? 0;
  }

  async list(studentId: string, page: number, limit: number): Promise<Page<LedgerEntry>> {
    const [docs, total] = await Promise.all([
      this.entries.find({ studentId }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.entries.countDocuments({ studentId }),
    ]);
    return { items: docs.map(map), total, page, limit };
  }
}
