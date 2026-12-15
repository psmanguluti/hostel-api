import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

@Schema({ collection: 'packages', timestamps: true, autoIndex: false })
export class PackageDocument {
  @Prop({ required: true, trim: true, lowercase: true }) code: string;
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ type: String }) description?: string;
  @Prop({ type: [String], default: [] }) hostelIds: string[];
  @Prop({ type: [String], default: [] }) roomCategories: string[];
  @Prop({ type: [Object], default: [] }) inclusions: Array<{ code: string; label: string }>;
  @Prop({ type: [Object], default: [] }) addOns: Array<{ code: string; label: string; description?: string }>;
  @Prop({ type: [Object], default: [] }) billingOptions: Array<{ period: string; label: string }>;
  @Prop({ type: [Object], default: [] }) eligibility: Array<Record<string, any>>;
  @Prop({ type: Number }) quota?: number;
  @Prop({ type: Date }) availableFrom?: Date;
  @Prop({ type: Date }) availableTo?: Date;
  @Prop({ enum: ['draft', 'active', 'retired'], default: 'draft' }) status: string;
  @Prop({ type: [String], default: [] }) imageIds: string[];
  @Prop({ default: 1 }) version: number;
  @Prop({ type: SchemaTypes.Mixed, default: {} }) customFields?: Record<string, any>;
}
export const PackageSchema = SchemaFactory.createForClass(PackageDocument);
