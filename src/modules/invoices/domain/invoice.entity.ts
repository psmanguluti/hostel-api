import { ApiProperty } from '@nestjs/swagger';
import { PriceLine } from '../../pricing/domain/pricing-engine';
import { InstalmentRow, InvoiceStatus } from './invoice-logic';


export class Invoice {
  id: string;
  /** Human readable number, e.g. INV-2026-000042. */
  number: string;
  studentId: string;
  hostelId: string;
  bookingId?: string;
  kind: 'accommodation' | 'manual';
  currency: string;
  lines: PriceLine[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  /** Refundable deposits included in the total. */
  depositTotal: number;
  penaltyTotal: number;
  total: number;
  instalments: InstalmentRow[];
  paidTotal: number;
  status: InvoiceStatus;
  /** Which version of every pricing rule produced the lines, so the invoice can be explained later. */
  @ApiProperty({
    type: 'array',
    items: { type: 'object', properties: { ruleId: { type: 'string' }, version: { type: 'number' } } },
  })
  ruleVersions: Array<{ ruleId: string; version: number }>;
  packageId?: string;
  packageVersion?: number;
  notes?: string;
  /** Optimistic concurrency counter: incremented on every change. */
  rev: number;
  remindersSent: string[];
  issuedAt: Date;
  voidedAt?: Date;
  voidReason?: string;
  createdAt?: Date;
  updatedAt?: Date;
}