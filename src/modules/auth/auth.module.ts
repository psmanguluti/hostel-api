import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RolesModule } from '../roles/roles.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { AuthService } from './application/auth.service';
import { TokenService } from './application/token.service';
import { RefreshTokenRepository } from './domain/refresh-token.repository';
import { MongoRefreshTokenRepository } from './infrastructure/mongo-refresh-token.repository';
import { RefreshTokenDocument, RefreshTokenSchema } from './infrastructure/refresh-token.schema';
import { AuthController } from './presentation/auth.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: RefreshTokenDocument.name, schema: RefreshTokenSchema }]),
    UsersModule,
    RolesModule,
    SettingsModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, TokenService, { provide: RefreshTokenRepository, useClass: MongoRefreshTokenRepository }],
  exports: [AuthService],
})
export class AuthModule {}
