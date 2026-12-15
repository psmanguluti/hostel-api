import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { FaultStatusChange, FaultTicket, WorkLogEntry } from '../domain/fault.entity';
import { FaultRepository } from '../domain/fault.repository';
import { FaultDocument } from './fault.schema';

@Injectable()
export class MongoFaultRepository extends MongoRepository<FaultTicket> implements FaultRepository {
  constructor(@InjectModel(FaultDocument.name) model: Model<any>) {
    super(model);
  }

  async addWorkLog(id: string, entry: WorkLogEntry) {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(
      await this.model
        .findByIdAndUpdate(id, { $push: { workLog: entry }, $inc: { cost: entry.cost ?? 0 } }, { new: true })
        .lean(),
    );
  }

  findSlaBreached(now: Date, openStatuses: string[]) {
    return this.find({ slaDueAt: { $lt: now }, slaBreachNotifiedAt: null, status: { $in: openStatuses } });
  }
  async markBreachNotified(ids: string[]) {
    if (ids.length) await this.model.updateMany({ _id: { $in: ids } }, { $set: { slaBreachNotifiedAt: new Date() } });
  }

  async applyTransition(id: string, change: FaultStatusChange, set: Partial<FaultTicket> = {}) {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(
      await this.model
        .findByIdAndUpdate(id, { $set: { ...set, status: change.to }, $push: { history: change } }, { new: true })
        .lean(),
    );
  }
}
