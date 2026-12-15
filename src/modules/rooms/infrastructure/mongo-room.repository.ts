import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Room } from '../domain/room.entity';
import { CategorySummary, RoomRepository } from '../domain/room.repository';
import { RoomDocument } from './room.schema';

@Injectable()
export class MongoRoomRepository extends MongoRepository<Room> implements RoomRepository {
  constructor(@InjectModel(RoomDocument.name) model: Model<any>) {
    super(model);
  }

  async createMany(rooms: Partial<Room>[]) {
    if (!rooms.length) return 0;
    const res = await this.model.insertMany(rooms, { ordered: false });
    return res.length;
  }

  async existingNumbers(hostelId: string, block: string, numbers: string[]) {
    const docs = await this.model.find({ hostelId, block, number: { $in: numbers } }, { number: 1 }).lean();
    return docs.map((d: any) => d.number);
  }

  async addImages(id: string, mediaIds: string[]) {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(
      await this.model.findByIdAndUpdate(id, { $addToSet: { imageIds: { $each: mediaIds } } }, { new: true }).lean(),
    );
  }

  async removeImage(id: string, mediaId: string) {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(await this.model.findByIdAndUpdate(id, { $pull: { imageIds: mediaId } }, { new: true }).lean());
  }

  async setBedStatus(id: string, bedNumber: number, status: string) {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(
      await this.model
        .findOneAndUpdate({ _id: id, 'beds.number': bedNumber }, { $set: { 'beds.$.status': status } }, { new: true })
        .lean(),
    );
  }

  async transitionBed(roomId: string, bedNumber: number, from: string[], to: string) {
    if (!isValidObjectId(roomId)) return false;
    const res = await this.model.updateOne(
      { _id: roomId, beds: { $elemMatch: { number: bedNumber, status: { $in: from } } } },
      { $set: { 'beds.$.status': to } },
    );
    return res.modifiedCount > 0;
  }

  findCandidates(hostelId: string, category: string, limit: number) {
    return this.model
      .find({ hostelId, category, status: 'available', beds: { $elemMatch: { status: 'available' } } })
      .sort({ block: 1, floor: 1, number: 1 })
      .limit(limit)
      .lean()
      .then((docs) => docs.map((d) => this.toEntity(d)));
  }

  async categorySummary(hostelId: string): Promise<CategorySummary[]> {
    const rows = await this.model.aggregate([
      { $match: { hostelId, status: { $ne: 'out_of_service' } } },
      {
        $group: {
          _id: '$category',
          rooms: { $sum: 1 },
          capacity: { $sum: '$capacity' },
          availableBeds: {
            $sum: { $size: { $filter: { input: '$beds', as: 'b', cond: { $eq: ['$$b.status', 'available'] } } } },
          },
          sample: { $first: { id: '$_id', imageIds: '$imageIds' } },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    return rows.map((r: any) => ({
      category: r._id,
      rooms: r.rooms,
      capacity: r.capacity,
      availableBeds: r.availableBeds,
      sampleRoomId: String(r.sample.id),
      sampleImageIds: r.sample.imageIds ?? [],
    }));
  }
}
