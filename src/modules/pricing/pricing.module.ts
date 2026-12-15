import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PackagesModule } from '../packages/packages.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { PricingService } from './application/pricing.service';
import { PricingRuleRepository } from './domain/pricing-rule.repository';
import { MongoPricingRuleRepository } from './infrastructure/mongo-pricing-rule.repository';
import { PricingRuleDocument, PricingRuleSchema } from './infrastructure/pricing-rule.schema';
import { PricingController } from './presentation/pricing.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: PricingRuleDocument.name, schema: PricingRuleSchema }]),
    PackagesModule,
    SettingsModule,
    UsersModule,
  ],
  controllers: [PricingController],
  providers: [PricingService, { provide: PricingRuleRepository, useClass: MongoPricingRuleRepository }],
  exports: [PricingService],
})
export class PricingModule {}
