import { ApiProperty } from '@nestjs/swagger';
import { Allocation, PaymentStatus } from './payment-logic';

export class PaymentRefund {
  id: string;
  amount: number;
  reason: string;
  status: 'requested' | 'processing' | 'completed' | 'failed' | 'rejected';
  requestedBy: string;
  approvedBy?: string;
  providerRef?: string;
  error?: string;
  at: Date;
  completedAt?: Date;
}

export class PaymentEventRecord {
  eventId: string;
  status: string;
  source: 'webhook' | 'poll' | 'mock' | 'reconciliation';
  receivedAt: Date;
}

export class Payment {
  id: string;
  /** Our unique merchant reference sent to the gateway (idempotency key), e.g. PAY-2026-000123. */
  reference: string;
  studentId: string;
  hostelId: string;
  /** Who initiated it (the student, or the staff member who recorded an offline payment). */
  payerId: string;
  invoiceIds: string[];
  allocations: Allocation[];
  amount: number;
  currency: string;
  provider: 'khusa' | 'mock' | 'offline';
  /** Offline method code (cash, bank_deposit...) or an online method label. */
  method?: string;
  providerRef?: string;
  checkoutUrl?: string;
  status: PaymentStatus;
  @ApiProperty({
    type: 'array',
    items: {
      type: 'object',
      properties: { status: { type: 'string' }, at: { type: 'string', format: 'date-time' }, note: { type: 'string' } },
    },
  })
  statusHistory: Array<{ status: string; at: Date; note?: string }>;
  events: PaymentEventRecord[];
  failureReason?: string;
  paidAt?: Date;
  receiptNo?: string;
  /** Money received that could not be applied to an invoice (e.g. invoice paid or voided meanwhile). Stays as student credit. */
  unappliedAmount?: number;
  anomalies: string[];
  refunds: PaymentRefund[];
  expiresAt?: Date;
  offline?: { note?: string; proofMediaId?: string; recordedBy: string; approvedBy?: string; rejectedReason?: string };
  createdAt?: Date;
  updatedAt?: Date;
}

export class ReconciliationRun {
  id: string;
  provider: string;
  date: string;
  checked: number;
  matched: number;
  healed: number;
  @ApiProperty({
    type: 'array',
    items: {
      type: 'object',
      properties: { type: { type: 'string' }, reference: { type: 'string' }, detail: { type: 'string' } },
    },
  })
  exceptions: Array<{ type: string; reference: string; detail: string }>;
  ranBy?: string;
  createdAt?: Date;
}