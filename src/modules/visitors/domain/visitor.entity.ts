export type VisitorStatus = 'expected' | 'checked_in' | 'checked_out' | 'cancelled' | 'denied' | 'expired';

export class VisitorPass {
  id: string;
  residentId: string;
  hostelId: string;
  visitorName: string;
  visitorIdNumber?: string;
  visitorPhone?: string;
  purpose: string;
  expectedAt: Date;
  expectedUntil?: Date;
  overnight: boolean;
  /** Shown at the gate as text or QR, e.g. K7M2-Q9XB. */
  passCode: string;
  status: VisitorStatus;
  checkedInAt?: Date;
  checkedInBy?: string;
  checkedOutAt?: Date;
  checkedOutBy?: string;
  denialReason?: string;
  createdAt?: Date;
}

export class BlacklistEntry {
  id: string;
  /** Empty = barred from every hostel. */
  hostelId?: string | null;
  name?: string;
  idNumber?: string;
  phone?: string;
  reason: string;
  addedBy: string;
  createdAt?: Date;
}
