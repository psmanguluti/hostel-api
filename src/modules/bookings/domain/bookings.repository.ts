import { BaseRepository } from '../../../common/domain/base.repository';
import { Application, ApplicationStatusChange } from './application.entity';
import { Booking, BookingEvent } from './booking.entity';

export abstract class ApplicationRepository extends BaseRepository<Application> {
  abstract applyTransition(id: string, change: ApplicationStatusChange, set?: Partial<Application>, unset?: string[]): Promise<Application | null>;
  abstract findExpiredOffers(now: Date): Promise<Application[]>;
  abstract findWaitlisted(hostelId: string, roomCategory: string, limit: number): Promise<Application[]>;
  abstract waitlistKeys(): Promise<Array<{ hostelId: string; roomCategory: string }>>;
}

export abstract class BookingRepository extends BaseRepository<Booking> {
  /** When `from` is given the change only happens if the booking is still in that status (race guard). */
  abstract applyTransition(id: string, to: string, event: BookingEvent, set?: Partial<Booking>, from?: string | string[]): Promise<Booking | null>;
  abstract findHoldExpired(now: Date): Promise<Booking[]>;
}
