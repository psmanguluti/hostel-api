import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RefreshToken } from '../domain/refresh-token.entity';
import { RefreshTokenRepository } from '../domain/refresh-token.repository';
import { RefreshTokenDocument } from './refresh-token.schema';

@Injectable()
export class MongoRefreshTokenRepository extends RefreshTokenRepository {
  constructor(@InjectModel(RefreshTokenDocument.name) private readonly model: Model<any>) {
    super();
  }
  private map(doc: any): RefreshToken | null {
    if (!doc) return null;
    const { _id, __v, ...rest } = doc;
    return { id: String(_id), ...rest };
  }
  async create(data: Partial<RefreshToken>) {
    const doc = await this.model.create(data);
    return this.map(doc.toObject());
  }
  async findByTokenId(tokenId: string) {
    return this.map(await this.model.findOne({ tokenId }).lean());
  }
  async revoke(tokenId: string) {
    await this.model.updateOne({ tokenId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }
  async revokeFamily(family: string) {
    await this.model.updateMany({ family, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }
  async revokeAllForUser(userId: string) {
    await this.model.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }
}
