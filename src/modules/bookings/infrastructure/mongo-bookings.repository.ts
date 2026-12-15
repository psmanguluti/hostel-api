import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Application, ApplicationStatusChange } from '../domain/application.entity';
import { Booking, BookingEvent } from '../domain/booking.entity';
import { ApplicationRepository, BookingRepository } from '../domain/bookings.repository';
import { ApplicationDocument, BookingDocument } from './bookings.schema';

@Injectable()
export class MongoApplicationRepository extends MongoRepository<Application> implements ApplicationRepository {
  constructor(@InjectModel(ApplicationDocument.name) model: Model<any>) {
    super(model);
  }

  async applyTransition(id: string, change: ApplicationStatusChange, set: Partial<Application> = {}, unset: string[] = []) {
    if (!isValidObjectId(id)) return null;
    const update: Record<string, any> = { $set: { ...set, status: change.to }, $push: { history: change } };
    if (unset.length) update.$unset = Object.fromEntries(unset.map((k) => [k, '']));
    // when change.from is given the update only happens if the application is still in that status (race guard)
    const filter: Record<string, any> = { _id: id, ...(change.from ? { status: change.from } : {}) };
    return this.toEntity(await this.model.findOneAndUpdate(filter, update, { new: true }).lean());
  }

  findExpiredOffers(now: Date) {
    return this.find({ status: 'offered', 'offer.expiresAt': { $lt: now } });
  }

  findWaitlisted(hostelId: string, roomCategory: string, limit: number) {
    return this.model
      .find({ status: 'waitlisted', hostelId, roomCategory })
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean()
      .then((docs) => docs.map((d) => this.toEntity(d)));
  }

  async waitlistKeys() {
    const rows = await this.model.aggregate([{ $match: { status: 'waitlisted' } }, { $group: { _id: { hostelId: '$hostelId', roomCategory: '$roomCategory' } } }]);
    return rows.map((r: any) => r._id);
  }
}

@Injectable()
export class MongoBookingRepository extends MongoRepository<Booking> implements BookingRepository {
  constructor(@InjectModel(BookingDocument.name) model: Model<any>) {
    super(model);
  }

  async applyTransition(id: string, to: string, event: BookingEvent, set: Partial<Booking> = {}, from?: string | string[]) {
    if (!isValidObjectId(id)) return null;
    const filter: Record<string, any> = { _id: id };
    if (from) filter.status = Array.isArray(from) ? { $in: from } : from;
    return this.toEntity(
      await this.model.findOneAndUpdate(filter, { $set: { ...set, status: to }, $push: { history: event } }, { new: true }).lean(),
    );
  }

  findHoldExpired(now: Date) {
    return this.find({ status: 'pending_payment', holdExpiresAt: { $lt: now } });
  }
}
