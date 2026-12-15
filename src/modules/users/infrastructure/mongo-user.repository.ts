import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { User } from '../domain/user.entity';
import { UserRepository } from '../domain/user.repository';
import { UserDocument } from './user.schema';

@Injectable()
export class MongoUserRepository extends MongoRepository<User> implements UserRepository {
  constructor(@InjectModel(UserDocument.name) model: Model<any>) {
    super(model);
  }
  findByEmail(email: string) {
    return this.findOne({ email: email.trim().toLowerCase() });
  }
  findByIdentifier(identifier: string) {
    const id = identifier.trim();
    return id.includes('@') ? this.findByEmail(id) : this.findOne({ phone: id });
  }
  findByIds(ids: string[]) {
    const valid = ids.filter((i) => isValidObjectId(i));
    return valid.length ? this.find({ _id: { $in: valid } }) : Promise.resolve([]);
  }
}
