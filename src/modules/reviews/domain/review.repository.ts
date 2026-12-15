import { BaseRepository } from '../../../common/domain/base.repository';
import { Review } from './review.entity';

export abstract class ReviewRepository extends BaseRepository<Review> {
  abstract ratingsFor(hostelId: string): Promise<number[]>;
}
