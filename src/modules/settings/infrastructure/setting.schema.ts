import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

@Schema({ collection: 'settings', timestamps: true, autoIndex: false })
export class SettingDocument {
  @Prop({ required: true, trim: true }) key: string;
  @Prop({ required: true, enum: ['global', 'hostel'], default: 'global' }) scope: string;
  @Prop({ type: String }) scopeId?: string;
  @Prop({ type: SchemaTypes.Mixed }) value: any;
  @Prop({ type: String }) updatedBy?: string;
}
export const SettingSchema = SchemaFactory.createForClass(SettingDocument);
