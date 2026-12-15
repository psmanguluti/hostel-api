import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RolesService } from './application/roles.service';
import { RoleRepository } from './domain/role.repository';
import { MongoRoleRepository } from './infrastructure/mongo-role.repository';
import { RoleDocument, RoleSchema } from './infrastructure/role.schema';
import { RolesController } from './presentation/roles.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: RoleDocument.name, schema: RoleSchema }])],
  controllers: [RolesController],
  providers: [RolesService, { provide: RoleRepository, useClass: MongoRoleRepository }],
  exports: [RolesService],
})
export class RolesModule {}
