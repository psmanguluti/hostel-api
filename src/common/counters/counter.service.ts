import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CounterDocument } from './counter.schema';

/** Atomic, gap-free-enough sequence generator used for reference numbers (CMP-2026-000123). */
@Injectable()
export class CounterService {
  constructor(@InjectModel(CounterDocument.name) private readonly model: Model<any>) {}

  async next(key: string): Promise<number> {
    const doc = await this.model
      .findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { upsert: true, new: true })
      .lean();
    return (doc as any).seq;
  }

  async reference(prefix: string): Promise<string> {
    const year = new Date().getFullYear();
    const n = await this.next(`${prefix}-${year}`);
    return `${prefix}-${year}-${String(n).padStart(6, '0')}`;
  }
}
