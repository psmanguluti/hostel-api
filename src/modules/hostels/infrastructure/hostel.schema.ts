import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

@Schema({ collection: 'hostels', timestamps: true, autoIndex: false })
export class HostelDocument {
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ required: true, lowercase: true }) slug: string;
  @Prop({ type: String }) description?: string;
  @Prop({ type: String }) address?: string;
  @Prop({ type: Object }) location?: { lat: number; lng: number };
  @Prop({ enum: ['male', 'female', 'mixed'], default: 'mixed' }) genderPolicy: string;
  @Prop({ type: [String], default: [] }) facilities: string[];
  @Prop({ type: [String], default: [] }) rules: string[];
  @Prop({ type: [Object], default: [] }) blocks: Array<{ name: string; floors: number; genderPolicy?: string }>;
  @Prop({ type: Object }) contact?: { phone?: string; email?: string };
  @Prop({ type: String }) coverImageId?: string;
  @Prop({ type: [String], default: [] }) galleryIds: string[];
  @Prop({ enum: ['draft', 'published', 'archived'], default: 'draft' }) status: string;
  @Prop({ type: SchemaTypes.Mixed, default: {} }) customFields?: Record<string, any>;
  @Prop({ default: 0 }) ratingAvg: number;
  @Prop({ default: 0 }) ratingCount: number;
}
export const HostelSchema = SchemaFactory.createForClass(HostelDocument);
