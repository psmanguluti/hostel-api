import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'media_assets', timestamps: true, autoIndex: false })
export class MediaAssetDocument {
  @Prop({ required: true, enum: ['hostel', 'room', 'complaint', 'fault', 'user', 'booking', 'payment'] }) ownerType: string;
  @Prop({ type: String }) ownerId?: string;
  @Prop({ required: true }) storageKey: string;
  @Prop({ required: true }) originalName: string;
  @Prop({ required: true }) mimeType: string;
  @Prop({ required: true }) size: number;
  @Prop({ enum: ['public', 'private'], default: 'private' }) visibility: string;
  @Prop({ enum: ['pending', 'ready'], default: 'pending' }) status: string;
  @Prop({ required: true }) uploadedBy: string;
  @Prop({ type: String }) thumbKey?: string;
  @Prop({ type: Number }) width?: number;
  @Prop({ type: Number }) height?: number;
}
export const MediaAssetSchema = SchemaFactory.createForClass(MediaAssetDocument);
