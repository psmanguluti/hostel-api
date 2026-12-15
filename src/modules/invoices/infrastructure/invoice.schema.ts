import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'invoices', timestamps: true, autoIndex: false })
export class InvoiceDocument {
  @Prop({ required: true }) number: string;
  @Prop({ required: true }) studentId: string;
  @Prop({ required: true }) hostelId: string;
  @Prop({ type: String }) bookingId?: string;
  @Prop({ enum: ['accommodation', 'manual'], default: 'accommodation' }) kind: string;
  @Prop({ required: true }) currency: string;
  @Prop({ type: [Object], default: [] }) lines: Array<Record<string, any>>;
  @Prop({ default: 0 }) subtotal: number;
  @Prop({ default: 0 }) discountTotal: number;
  @Prop({ default: 0 }) taxTotal: number;
  @Prop({ default: 0 }) depositTotal: number;
  @Prop({ default: 0 }) penaltyTotal: number;
  @Prop({ required: true }) total: number;
  @Prop({ type: [Object], default: [] }) instalments: Array<Record<string, any>>;
  @Prop({ default: 0 }) paidTotal: number;
  @Prop({ enum: ['issued', 'partially_paid', 'paid', 'overdue', 'void'], default: 'issued' }) status: string;
  @Prop({ type: [Object], default: [] }) ruleVersions: Array<Record<string, any>>;
  @Prop({ type: String }) packageId?: string;
  @Prop({ type: Number }) packageVersion?: number;
  @Prop({ type: String }) notes?: string;
  @Prop({ default: 0 }) rev: number;
  @Prop({ type: [String], default: [] }) remindersSent: string[];
  @Prop({ type: Date, default: () => new Date() }) issuedAt: Date;
  @Prop({ type: Date }) voidedAt?: Date;
  @Prop({ type: String }) voidReason?: string;
}
export const InvoiceSchema = SchemaFactory.createForClass(InvoiceDocument);
