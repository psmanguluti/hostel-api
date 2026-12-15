import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Setting, SettingScope } from '../domain/setting.entity';
import { SettingRepository } from '../domain/setting.repository';
import { SettingDocument } from './setting.schema';

@Injectable()
export class MongoSettingRepository extends SettingRepository {
  constructor(@InjectModel(SettingDocument.name) private readonly model: Model<any>) {
    super();
  }

  private map(doc: any): Setting | null {
    if (!doc) return null;
    const { _id, __v, ...rest } = doc;
    return { id: String(_id), ...rest };
  }

  async find(key: string, scope: SettingScope, scopeId?: string) {
    return this.map(await this.model.findOne({ key, scope, scopeId: scopeId ?? null }).lean());
  }

  async list(filter: { keys?: string[]; scope?: SettingScope; scopeId?: string }) {
    const q: Record<string, any> = {};
    if (filter.keys) q.key = { $in: filter.keys };
    if (filter.scope) q.scope = filter.scope;
    if (filter.scopeId !== undefined) q.scopeId = filter.scopeId;
    const docs = await this.model.find(q).lean();
    return docs.map((d) => this.map(d));
  }

  async upsert(key: string, scope: SettingScope, scopeId: string | undefined, value: any, updatedBy?: string) {
    const doc = await this.model
      .findOneAndUpdate(
        { key, scope, scopeId: scopeId ?? null },
        { $set: { value, updatedBy } },
        { upsert: true, new: true },
      )
      .lean();
    return this.map(doc);
  }

  async remove(key: string, scope: SettingScope, scopeId?: string) {
    const res = await this.model.deleteOne({ key, scope, scopeId: scopeId ?? null });
    return res.deletedCount > 0;
  }
}
