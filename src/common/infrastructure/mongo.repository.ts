import { isValidObjectId, Model } from 'mongoose';
import { BaseRepository, Page, PageOptions } from '../domain/base.repository';

/** Generic MongoDB adapter: maps `_id` to `id` and implements the shared repository port. */
export abstract class MongoRepository<T extends { id: string }> implements BaseRepository<T> {
  protected constructor(protected readonly model: Model<any>) {}

  protected toEntity(doc: any): T | null {
    if (!doc) return null;
    const { _id, __v, ...rest } = doc;
    return { id: String(_id), ...rest } as T;
  }

  async findById(id: string): Promise<T | null> {
    if (!isValidObjectId(id)) return null;
    return this.toEntity(await this.model.findById(id).lean());
  }

  async findOne(filter: Record<string, any>): Promise<T | null> {
    return this.toEntity(await this.model.findOne(filter).lean());
  }

  async find(filter: Record<string, any>, sort: Record<string, 1 | -1> = { createdAt: -1 }): Promise<T[]> {
    const docs = await this.model.find(filter).sort(sort).lean();
    return docs.map((d) => this.toEntity(d));
  }

  async create(data: Partial<T>): Promise<T> {
    const doc = await this.model.create(data);
    return this.toEntity(doc.toObject());
  }

  async update(id: string, data: Partial<T>): Promise<T | null> {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model
      .findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true })
      .lean();
    return this.toEntity(doc);
  }

  async delete(id: string): Promise<boolean> {
    if (!isValidObjectId(id)) return false;
    const res = await this.model.deleteOne({ _id: id });
    return res.deletedCount > 0;
  }

  async paginate(filter: Record<string, any>, options: PageOptions = {}): Promise<Page<T>> {
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;
    const [docs, total] = await Promise.all([
      this.model
        .find(filter)
        .sort(options.sort ?? { createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.model.countDocuments(filter),
    ]);
    return { items: docs.map((d) => this.toEntity(d)), total, page, limit };
  }
}
