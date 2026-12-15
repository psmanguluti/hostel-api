import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Complaint, ComplaintMessage, StatusChange } from '../domain/complaint.entity';
import { ComplaintRepository } from '../domain/complaint.repository';
import { ComplaintDocument } from './complaint.schema';

@Injectable()
export class MongoComplaintRepository extends MongoRepository<Complaint> implements ComplaintRepository {
  constructor(@InjectModel(ComplaintDocument.name) model: Model<any>) {
    super(model);
  }

  async addMessage(id: string, message: ComplaintMessage) {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(await this.model.findByIdAndUpdate(id, { $push: { messages: message } }, { new: true }).lean());
  }

  findSlaBreached(now: Date, openStatuses: string[]) {
    return this.find({ slaDueAt: { $lt: now }, slaBreachNotifiedAt: null, status: { $in: openStatuses } });
  }
  async markBreachNotified(ids: string[]) {
    if (ids.length) await this.model.updateMany({ _id: { $in: ids } }, { $set: { slaBreachNotifiedAt: new Date() } });
  }
  findResolved(limit: number) {
    return this.model.find({ status: 'resolved' }).sort({ resolvedAt: 1 }).limit(limit).lean().then((docs) => docs.map((d) => this.toEntity(d)));
  }

  async applyTransition(id: string, change: StatusChange, set: Partial<Complaint> = {}) {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(
      await this.model
        .findByIdAndUpdate(id, { $set: { ...set, status: change.to }, $push: { history: change } }, { new: true })
        .lean(),
    );
  }
}
