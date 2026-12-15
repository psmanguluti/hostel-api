import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

@Schema({ collection: 'complaints', timestamps: true, autoIndex: false })
export class ComplaintDocument {
  @Prop({ required: true }) refNo: string;
  @Prop({ required: true }) reporterId: string;
  @Prop({ default: false }) anonymous: boolean;
  @Prop({ required: true }) hostelId: string;
  @Prop({ type: String }) roomId?: string;
  @Prop({ required: true }) category: string;
  @Prop({ required: true, trim: true }) subject: string;
  @Prop({ required: true }) description: string;
  @Prop({ enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' }) priority: string;
  @Prop({ required: true }) status: string;
  @Prop({ default: false }) sensitive: boolean;
  @Prop({ type: String }) assigneeId?: string;
  @Prop({ type: Date }) slaDueAt?: Date;
  @Prop({ type: [String], default: [] }) attachmentIds: string[];
  @Prop({ type: [Object], default: [] }) messages: Array<Record<string, any>>;
  @Prop({ type: [Object], default: [] }) history: Array<Record<string, any>>;
  @Prop({ type: Object }) rating?: { stars: number; comment?: string; at: Date };
  @Prop({ type: SchemaTypes.Mixed, default: {} }) customFields?: Record<string, any>;
  @Prop({ type: Date, default: null }) slaBreachNotifiedAt?: Date;
  @Prop({ type: Date }) resolvedAt?: Date;
  @Prop({ type: Date }) closedAt?: Date;
}
export const ComplaintSchema = SchemaFactory.createForClass(ComplaintDocument);
