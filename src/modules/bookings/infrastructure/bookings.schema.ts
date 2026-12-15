import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'applications', timestamps: true, autoIndex: false })
export class ApplicationDocument {
  @Prop({ required: true }) refNo: string;
  @Prop({ required: true }) studentId: string;
  @Prop({ required: true }) hostelId: string;
  @Prop({ required: true }) packageId: string;
  @Prop({ type: Number }) packageVersion?: number;
  @Prop({ required: true }) roomCategory: string;
  @Prop({ required: true }) billingPeriod: string;
  @Prop({ default: 1 }) periods: number;
  @Prop({ type: Date, required: true }) startDate: Date;
  @Prop({ type: Date }) endDate?: Date;
  @Prop({ type: [String], default: [] }) addOns: string[];
  @Prop({ type: String }) instalmentPlan?: string;
  @Prop({ type: String }) notes?: string;
  @Prop({ required: true }) status: string;
  @Prop({ type: [Object], default: [] }) history: Array<Record<string, any>>;
  @Prop({ type: Object }) offer?: Record<string, any>;
  @Prop({ type: Object }) quote?: Record<string, any>;
  @Prop({ type: String }) bookingId?: string;
}
export const ApplicationSchema = SchemaFactory.createForClass(ApplicationDocument);

@Schema({ collection: 'bookings', timestamps: true, autoIndex: false })
export class BookingDocument {
  @Prop({ required: true }) refNo: string;
  @Prop({ required: true }) applicationId: string;
  @Prop({ required: true }) studentId: string;
  @Prop({ required: true }) hostelId: string;
  @Prop({ required: true }) roomId: string;
  @Prop({ required: true }) bedNumber: number;
  @Prop({ required: true }) roomLabel: string;
  @Prop({ required: true }) packageId: string;
  @Prop({ type: Number }) packageVersion?: number;
  @Prop({ required: true }) roomCategory: string;
  @Prop({ type: Date, required: true }) startDate: Date;
  @Prop({ type: Date }) endDate?: Date;
  @Prop({ required: true, enum: ['pending_payment', 'confirmed', 'checked_in', 'checked_out', 'cancelled'] }) status: string;
  @Prop({ type: String }) invoiceId?: string;
  @Prop({ type: Date }) holdExpiresAt?: Date;
  @Prop({ type: [Object], default: [] }) history: Array<Record<string, any>>;
  @Prop({ type: Object }) checkIn?: Record<string, any>;
  @Prop({ type: Object }) checkOut?: Record<string, any>;
  @Prop({ type: Object }) cancellation?: Record<string, any>;
  @Prop({ type: [Object], default: [] }) transfers: Array<Record<string, any>>;
}
export const BookingSchema = SchemaFactory.createForClass(BookingDocument);
