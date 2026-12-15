export class ApplicationStatusChange {
  from?: string;
  to: string;
  by: string;
  note?: string;
  at: Date;
}

export class Application {
  id: string;
  refNo: string;
  studentId: string;
  hostelId: string;
  packageId: string;
  packageVersion?: number;
  roomCategory: string;
  billingPeriod: string;
  periods: number;
  startDate: Date;
  endDate?: Date;
  addOns: string[];
  instalmentPlan?: string;
  notes?: string;
  status: string;
  history: ApplicationStatusChange[];
  /** A reserved bed waiting for the student to accept. */
  offer?: { roomId: string; bedNumber: number; label: string; expiresAt: Date; offeredBy: string };
  /** Price shown when applying (indicative; the binding price is calculated at acceptance). */
  quote?: { currency: string; subtotal: number; discountTotal: number; depositTotal: number; total: number };
  bookingId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
