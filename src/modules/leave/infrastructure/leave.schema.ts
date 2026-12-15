import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'leave_requests', timestamps: true, autoIndex: false })
export class LeaveRequestDocument {
  @Prop({ required: true }) refNo: string;
  @Prop({ required: true }) studentId: string;
  @Prop({ required: true }) hostelId: string;
  @Prop({ required: true, enum: ['overnight', 'weekend', 'extended', 'emergency'] }) type: string;
  @Prop({ type: Date, required: true }) from: Date;
  @Prop({ type: Date, required: true }) to: Date;
  @Prop({ required: true }) destination: string;
  @Prop({ type: String }) contactPhone?: string;
  @Prop({ type: String }) reason?: string;
  @Prop({ required: true }) status: string;
  @Prop({ type: [Object], default: [] }) history: Array<Record<string, any>>;
  @Prop({ type: Date }) returnedAt?: Date;
  @Prop({ type: Boolean }) late?: boolean;
}
export const LeaveRequestSchema = SchemaFactory.createForClass(LeaveRequestDocument);
