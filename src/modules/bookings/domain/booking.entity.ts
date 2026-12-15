import { ApiProperty } from '@nestjs/swagger';
export type BookingStatus = 'pending_payment' | 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled';

export class BookingEvent {
  status: string;
  by: string;
  note?: string;
  at: Date;
}

export class Damage {
  description: string;
  amount: number;
}

export class Booking {
  id: string;
  refNo: string;
  applicationId: string;
  studentId: string;
  hostelId: string;
  roomId: string;
  bedNumber: number;
  roomLabel: string;
  packageId: string;
  packageVersion?: number;
  roomCategory: string;
  startDate: Date;
  endDate?: Date;
  status: BookingStatus;
  invoiceId?: string;
  /** An unpaid booking is cancelled automatically at this time and the bed is released. */
  holdExpiresAt?: Date;
  history: BookingEvent[];
  checkIn?: { at: Date; by: string; notes?: string; items: string[]; photoIds: string[]; keyNumber?: string };
  checkOut?: {
    at: Date; by: string; notes?: string; damages: Damage[]; photoIds: string[]; keysReturned: boolean;
    settlement: { depositPaid: number; damagesTotal: number; outstandingAfterDamages: number; refundDue: number; stillOwed: number };
  };
  cancellation?: { at: Date; by: string; reason: string; paid: number; fee: number; refundable: number };
  @ApiProperty({
    type: 'array',
    items: {
      type: 'object',
      properties: {
        fromRoomId: { type: 'string' }, fromBed: { type: 'number' },
        toRoomId: { type: 'string' }, toBed: { type: 'number' },
        by: { type: 'string' }, reason: { type: 'string' }, at: { type: 'string', format: 'date-time' },
      },
    },
  })
  transfers: Array<{ fromRoomId: string; fromBed: number; toRoomId: string; toBed: number; by: string; reason: string; at: Date }>;
  createdAt?: Date;
  updatedAt?: Date;
}