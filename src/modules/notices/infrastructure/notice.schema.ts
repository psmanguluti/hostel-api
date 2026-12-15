import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'notices', timestamps: true, autoIndex: false })
export class NoticeDocument {
  @Prop({ required: true, trim: true }) title: string;
  @Prop({ required: true }) body: string;
  @Prop({ type: [String], default: [] }) hostelIds: string[];
  @Prop({ type: [String], default: [] }) audienceRoles: string[];
  @Prop({ required: true, enum: ['draft', 'scheduled', 'published', 'archived'], default: 'draft' }) status: string;
  @Prop({ default: false }) pinned: boolean;
  @Prop({ type: Date }) publishAt?: Date;
  @Prop({ type: Date, default: null }) expiresAt?: Date;
  @Prop({ type: Date }) publishedAt?: Date;
  @Prop({ default: true }) notify: boolean;
  @Prop({ required: true }) createdBy: string;
}
export const NoticeSchema = SchemaFactory.createForClass(NoticeDocument);
