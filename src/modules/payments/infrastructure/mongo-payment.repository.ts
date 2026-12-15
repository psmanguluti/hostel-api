import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { Page } from '../../../common/domain/base.repository';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Payment, PaymentEventRecord, ReconciliationRun } from '../domain/payment.entity';
import { PaymentRepository, ReconciliationRepository } from '../domain/payment.repository';
import { PaymentStatus } from '../domain/payment-logic';
import { PaymentDocument, ReconciliationRunDocument } from './payment.schema';

@Injectable()
export class MongoPaymentRepository extends MongoRepository<Payment> implements PaymentRepository {
  constructor(@InjectModel(PaymentDocument.name) model: Model<any>) {
    super(model);
  }

  findByReference(reference: string) {
    return this.findOne({ reference });
  }

  async recordEvent(id: string, event: PaymentEventRecord): Promise<boolean> {
    if (!isValidObjectId(id)) return false;
    const res = await this.model.updateOne({ _id: id, 'events.eventId': { $ne: event.eventId } }, { $push: { events: event } });
    return res.modifiedCount > 0;
  }

  async transition(id: string, from: PaymentStatus[], to: PaymentStatus, set: Partial<Payment> = {}, note?: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model
      .findOneAndUpdate(
        { _id: id, status: { $in: from } },
        { $set: { ...set, status: to }, $push: { statusHistory: { status: to, at: new Date(), note } } },
        { new: true },
      )
      .lean();
    return this.toEntity(doc);
  }

  findPendingOlderThan(date: Date) {
    return this.find({ status: 'pending', provider: { $ne: 'offline' }, createdAt: { $lt: date } }, { createdAt: 1 });
  }

  findForReconciliation(provider: string, start: Date, end: Date) {
    return this.find({ provider, createdAt: { $gte: start, $lt: end } }, { createdAt: 1 });
  }
}

@Injectable()
export class MongoReconciliationRepository extends ReconciliationRepository {
  constructor(@InjectModel(ReconciliationRunDocument.name) private readonly model: Model<any>) {
    super();
  }
  private map(d: any): ReconciliationRun {
    const { _id, __v, ...rest } = d;
    return { id: String(_id), ...rest };
  }
  async save(run: Omit<ReconciliationRun, 'id' | 'createdAt'>) {
    return this.map((await this.model.create(run)).toObject());
  }
  async list(page: number, limit: number): Promise<Page<ReconciliationRun>> {
    const [docs, total] = await Promise.all([
      this.model.find({}).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.model.countDocuments({}),
    ]);
    return { items: docs.map((d) => this.map(d)), total, page, limit };
  }
}
