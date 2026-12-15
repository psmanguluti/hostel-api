import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'visitor_passes', timestamps: true, autoIndex: false })
export class VisitorPassDocument {
  @Prop({ required: true }) residentId: string;
  @Prop({ required: true }) hostelId: string;
  @Prop({ required: true, trim: true }) visitorName: string;
  @Prop({ type: String }) visitorIdNumber?: string;
  @Prop({ type: String }) visitorPhone?: string;
  @Prop({ required: true }) purpose: string;
  @Prop({ type: Date, required: true }) expectedAt: Date;
  @Prop({ type: Date }) expectedUntil?: Date;
  @Prop({ default: false }) overnight: boolean;
  @Prop({ required: true }) passCode: string;
  @Prop({ required: true, default: 'expected' }) status: string;
  @Prop({ type: Date }) checkedInAt?: Date;
  @Prop({ type: String }) checkedInBy?: string;
  @Prop({ type: Date }) checkedOutAt?: Date;
  @Prop({ type: String }) checkedOutBy?: string;
  @Prop({ type: String }) denialReason?: string;
}
export const VisitorPassSchema = SchemaFactory.createForClass(VisitorPassDocument);

@Schema({ collection: 'visitor_blacklist', timestamps: { createdAt: true, updatedAt: false }, autoIndex: false })
export class BlacklistDocument {
  @Prop({ type: String, default: null }) hostelId?: string;
  @Prop({ type: String }) name?: string;
  @Prop({ type: String }) idNumber?: string;
  @Prop({ type: String }) phone?: string;
  @Prop({ required: true }) reason: string;
  @Prop({ required: true }) addedBy: string;
}
export const BlacklistSchema = SchemaFactory.createForClass(BlacklistDocument);
