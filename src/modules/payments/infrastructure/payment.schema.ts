import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'payments', timestamps: true, autoIndex: false })
export class PaymentDocument {
  @Prop({ required: true }) reference: string;
  @Prop({ required: true }) studentId: string;
  @Prop({ required: true }) hostelId: string;
  @Prop({ required: true }) payerId: string;
  @Prop({ type: [String], default: [] }) invoiceIds: string[];
  @Prop({ type: [Object], default: [] }) allocations: Array<Record<string, any>>;
  @Prop({ required: true, min: 1 }) amount: number;
  @Prop({ required: true }) currency: string;
  @Prop({ required: true, enum: ['khusa', 'mock', 'offline'] }) provider: string;
  @Prop({ type: String }) method?: string;
  @Prop({ type: String }) providerRef?: string;
  @Prop({ type: String }) checkoutUrl?: string;
  @Prop({ required: true }) status: string;
  @Prop({ type: [Object], default: [] }) statusHistory: Array<Record<string, any>>;
  @Prop({ type: [Object], default: [] }) events: Array<Record<string, any>>;
  @Prop({ type: String }) failureReason?: string;
  @Prop({ type: Date }) paidAt?: Date;
  @Prop({ type: String }) receiptNo?: string;
  @Prop({ type: Number }) unappliedAmount?: number;
  @Prop({ type: [String], default: [] }) anomalies: string[];
  @Prop({ type: [Object], default: [] }) refunds: Array<Record<string, any>>;
  @Prop({ type: Date }) expiresAt?: Date;
  @Prop({ type: Object }) offline?: Record<string, any>;
}
export const PaymentSchema = SchemaFactory.createForClass(PaymentDocument);

@Schema({ collection: 'reconciliation_runs', timestamps: { createdAt: true, updatedAt: false }, autoIndex: false })
export class ReconciliationRunDocument {
  @Prop({ required: true }) provider: string;
  @Prop({ required: true }) date: string;
  @Prop({ default: 0 }) checked: number;
  @Prop({ default: 0 }) matched: number;
  @Prop({ default: 0 }) healed: number;
  @Prop({ type: [Object], default: [] }) exceptions: Array<Record<string, any>>;
  @Prop({ type: String }) ranBy?: string;
}
export const ReconciliationRunSchema = SchemaFactory.createForClass(ReconciliationRunDocument);
