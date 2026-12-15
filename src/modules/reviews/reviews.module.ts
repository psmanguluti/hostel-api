import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BookingsModule } from '../bookings/bookings.module';
import { HostelsModule } from '../hostels/hostels.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { ReviewsService } from './application/reviews.service';
import { ReviewRepository } from './domain/review.repository';
import { MongoReviewRepository } from './infrastructure/mongo-review.repository';
import { ReviewDocument, ReviewSchema } from './infrastructure/review.schema';
import { ReviewsController } from './presentation/reviews.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: ReviewDocument.name, schema: ReviewSchema }]), BookingsModule, HostelsModule, SettingsModule, UsersModule],
  controllers: [ReviewsController],
  providers: [ReviewsService, { provide: ReviewRepository, useClass: MongoReviewRepository }],
  exports: [ReviewsService],
})
export class ReviewsModule {}
