import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

@Schema({ collection: 'rooms', timestamps: true, autoIndex: false })
export class RoomDocument {
  @Prop({ type: String, required: true }) hostelId: string;
  @Prop({ required: true, trim: true }) block: string;
  @Prop({ required: true }) floor: number;
  @Prop({ required: true, trim: true }) number: string;
  @Prop({ required: true }) category: string;
  @Prop({ required: true, min: 1 }) capacity: number;
  @Prop({ type: [String], default: [] }) amenities: string[];
  @Prop({ type: [Object], default: [] }) beds: Array<{ number: number; status: string }>;
  @Prop({ enum: ['available', 'maintenance', 'blocked', 'out_of_service'], default: 'available' }) status: string;
  @Prop({ type: String }) description?: string;
  @Prop({ type: Number }) sizeSqm?: number;
  @Prop({ type: [String], default: [] }) imageIds: string[];
  @Prop({ type: SchemaTypes.Mixed, default: {} }) customFields?: Record<string, any>;
}
export const RoomSchema = SchemaFactory.createForClass(RoomDocument);
