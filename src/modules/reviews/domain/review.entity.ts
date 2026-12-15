export class Review {
  id: string;
  hostelId: string;
  studentId: string;
  bookingId: string;
  rating: number;
  comment?: string;
  status: 'published' | 'hidden';
  hiddenReason?: string;
  createdAt?: Date;
}
