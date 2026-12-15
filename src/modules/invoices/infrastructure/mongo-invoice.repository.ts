import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Invoice } from '../domain/invoice.entity';
import { InvoiceRepository } from '../domain/invoice.repository';
import { InvoiceDocument } from './invoice.schema';

@Injectable()
export class MongoInvoiceRepository extends MongoRepository<Invoice> implements InvoiceRepository {
  constructor(@InjectModel(InvoiceDocument.name) model: Model<any>) {
    super(model);
  }

  async saveIfUnchanged(id: string, rev: number, patch: Partial<Invoice>): Promise<Invoice | null> {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model
      .findOneAndUpdate({ _id: id, rev }, { $set: patch, $inc: { rev: 1 } }, { new: true })
      .lean();
    return this.toEntity(doc);
  }
}
