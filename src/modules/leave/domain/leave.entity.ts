export type LeaveType = 'overnight' | 'weekend' | 'extended' | 'emergency';

export class LeaveStatusChange {
  from?: string;
  to: string;
  by: string;
  note?: string;
  at: Date;
}

export class LeaveRequest {
  id: string;
  refNo: string;
  studentId: string;
  hostelId: string;
  type: LeaveType;
  from: Date;
  to: Date;
  destination: string;
  contactPhone?: string;
  reason?: string;
  status: string;
  history: LeaveStatusChange[];
  returnedAt?: Date;
  /** Returned after the approved return date. */
  late?: boolean;
  createdAt?: Date;
}
