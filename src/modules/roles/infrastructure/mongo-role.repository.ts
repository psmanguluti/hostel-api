import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MongoRepository } from '../../../common/infrastructure/mongo.repository';
import { Role } from '../domain/role.entity';
import { RoleRepository } from '../domain/role.repository';
import { RoleDocument } from './role.schema';

@Injectable()
export class MongoRoleRepository extends MongoRepository<Role> implements RoleRepository {
  constructor(@InjectModel(RoleDocument.name) model: Model<any>) {
    super(model);
  }
  findByName(name: string) {
    return this.findOne({ name: name.toLowerCase() });
  }
  async findByNames(names: string[]) {
    if (!names.length) return [];
    return this.find({ name: { $in: names } });
  }
}
