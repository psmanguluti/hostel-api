import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { Page } from '../../../common/domain/base.repository';
import { Notification } from '../domain/notification.entity';
import { NotificationRepository } from '../domain/notification.repository';
import { NotificationDocument } from './notification.schema';

const map = (d: any): Notification => {
  const { _id, __v, ...rest } = d;
  return { id: String(_id), ...rest };
};

@Injectable()
export class MongoNotificationRepository extends NotificationRepository {
  constructor(@InjectModel(NotificationDocument.name) private readonly model: Model<any>) {
    super();
  }
  async create(data: Partial<Notification>) {
    return map((await this.model.create(data)).toObject());
  }
  async listForUser(userId: string, opts: { unreadOnly?: boolean; page: number; limit: number }): Promise<Page<Notification>> {
    const filter: Record<string, any> = { userId };
    if (opts.unreadOnly) filter.readAt = null;
    const [docs, total] = await Promise.all([
      this.model.find(filter).sort({ createdAt: -1 }).skip((opts.page - 1) * opts.limit).limit(opts.limit).lean(),
      this.model.countDocuments(filter),
    ]);
    return { items: docs.map(map), total, page: opts.page, limit: opts.limit };
  }
  unreadCount(userId: string) {
    return this.model.countDocuments({ userId, readAt: null });
  }
  async markRead(id: string, userId: string) {
    if (!isValidObjectId(id)) return false;
    const res = await this.model.updateOne({ _id: id, userId, readAt: null }, { $set: { readAt: new Date() } });
    return res.matchedCount > 0;
  }
  async markAllRead(userId: string) {
    const res = await this.model.updateMany({ userId, readAt: null }, { $set: { readAt: new Date() } });
    return res.modifiedCount;
  }
}
