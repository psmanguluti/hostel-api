import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

@Schema({ collection: 'fault_tickets', timestamps: true, autoIndex: false })
export class FaultDocument {
  @Prop({ required: true }) refNo: string;
  @Prop({ required: true }) reporterId: string;
  @Prop({ required: true }) hostelId: string;
  @Prop({ type: String }) roomId?: string;
  @Prop({ type: String }) location?: string;
  @Prop({ required: true }) category: string;
  @Prop({ required: true }) description: string;
  @Prop({ enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' }) priority: string;
  @Prop({ required: true }) status: string;
  @Prop({ type: String }) assigneeId?: string;
  @Prop({ type: Date }) slaDueAt?: Date;
  @Prop({ type: [String], default: [] }) attachmentIds: string[];
  @Prop({ type: [Object], default: [] }) workLog: Array<Record<string, any>>;
  @Prop({ type: [Object], default: [] }) history: Array<Record<string, any>>;
  @Prop({ default: 0 }) cost: number;
  @Prop({ type: SchemaTypes.Mixed, default: {} }) customFields?: Record<string, any>;
  @Prop({ type: Date, default: null }) slaBreachNotifiedAt?: Date;
  @Prop({ type: Date }) completedAt?: Date;
  @Prop({ type: Date }) closedAt?: Date;
}
export const FaultSchema = SchemaFactory.createForClass(FaultDocument);
