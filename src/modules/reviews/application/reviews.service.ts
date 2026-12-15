import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { canAccessHostel } from '../../../common/auth/scope';
import { BookingsService } from '../../bookings/application/bookings.service';
import { HostelsService } from '../../hostels/application/hostels.service';
import { SettingsService } from '../../settings/application/settings.service';
import { UsersService } from '../../users/application/users.service';
import { publicName, summarise } from '../domain/rating';
import { Review } from '../domain/review.entity';
import { ReviewRepository } from '../domain/review.repository';
import { CreateReviewDto, ReviewQueryDto } from './dto/review.dto';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly repo: ReviewRepository,
    private readonly bookings: BookingsService,
    private readonly hostels: HostelsService,
    private readonly users: UsersService,
    private readonly settings: SettingsService,
  ) {}

  async create(user: AuthUser, dto: CreateReviewDto): Promise<Review> {
    const booking = await this.bookings.findByIdInternal(dto.bookingId);
    if (!booking || booking.studentId !== user.id) throw new NotFoundException('Booking not found');
    if (!(await this.settings.isEnabled('reviews', booking.hostelId))) throw new ForbiddenException('Reviews are not enabled for this hostel');
    if ((await this.settings.get<boolean>('reviews.requireStay')) && !['checked_in', 'checked_out'].includes(booking.status)) {
      throw new BadRequestException('You can review a hostel once you have checked in');
    }
    if (await this.repo.findOne({ bookingId: booking.id })) throw new ConflictException('You have already reviewed this stay');
    const review = await this.repo.create({
      hostelId: booking.hostelId, studentId: user.id, bookingId: booking.id, rating: dto.rating, comment: dto.comment, status: 'published',
    } as Partial<Review>);
    await this.refreshRating(booking.hostelId);
    return review;
  }

  /** Public reviews of a hostel with shortened author names. */
  async listForHostel(hostelId: string, q: ReviewQueryDto) {
    const page = await this.repo.paginate({ hostelId, status: 'published' }, { page: q.page, limit: q.limit, sort: { createdAt: -1 } });
    const authors = await this.users.getMany(Array.from(new Set(page.items.map((r) => r.studentId))));
    const name = new Map(authors.map((u) => [u.id, publicName(u.fullName)]));
    return {
      ...page,
      items: page.items.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, author: name.get(r.studentId) ?? 'Resident', createdAt: r.createdAt })),
    };
  }

  async hide(user: AuthUser, id: string, reason: string): Promise<Review> {
    const review = await this.repo.findById(id);
    if (!review || !canAccessHostel(user, review.hostelId)) throw new NotFoundException('Review not found');
    const updated = await this.repo.update(id, { status: 'hidden', hiddenReason: reason });
    await this.refreshRating(review.hostelId);
    return updated;
  }

  private async refreshRating(hostelId: string) {
    const { avg, count } = summarise(await this.repo.ratingsFor(hostelId));
    await this.hostels.setRating(hostelId, avg, count);
  }
}
