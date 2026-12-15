import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RolesModule } from '../roles/roles.module';
import { SettingsModule } from '../settings/settings.module';
import { PasswordService } from './application/password.service';
import { UsersService } from './application/users.service';
import { UserRepository } from './domain/user.repository';
import { MongoUserRepository } from './infrastructure/mongo-user.repository';
import { UserDocument, UserSchema } from './infrastructure/user.schema';
import { UsersController } from './presentation/users.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: UserDocument.name, schema: UserSchema }]),
    RolesModule,
    SettingsModule,
  ],
  controllers: [UsersController],
  providers: [UsersService, PasswordService, { provide: UserRepository, useClass: MongoUserRepository }],
  exports: [UsersService, PasswordService, UserRepository],
})
export class UsersModule {}
