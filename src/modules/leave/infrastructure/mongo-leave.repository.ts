import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { LeaveRequest, LeaveStatusChange } from '../domain/leave.entity';
import { LeaveRepository } from '../domain/leave.repository';
import { LeaveRequestDocument } from './leave.schema';

@Injectable()
export class MongoLeaveRepository extends MongoRepository<LeaveRequest> implements LeaveRepository {
  constructor(@InjectModel(LeaveRequestDocument.name) model: Model<any>) {
    super(model);
  }
  async applyTransition(id: string, change: LeaveStatusChange, set: Partial<LeaveRequest> = {}) {
    if (!isValidObjectId(id)) return null;
    const filter: Record<string, any> = { _id: id, ...(change.from ? { status: change.from } : {}) };
    return this.toEntity(
      await this.model.findOneAndUpdate(filter, { $set: { ...set, status: change.to }, $push: { history: change } }, { new: true }).lean(),
    );
  }
}
