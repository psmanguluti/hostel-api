import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

@Schema({ collection: 'notifications', timestamps: { createdAt: true, updatedAt: false }, autoIndex: false })
export class NotificationDocument {
  @Prop({ required: true }) userId: string;
  @Prop({ required: true }) event: string;
  @Prop({ required: true }) title: string;
  @Prop({ required: true }) body: string;
  @Prop({ type: SchemaTypes.Mixed }) data?: Record<string, any>;
  @Prop({ type: [Object], default: [] }) deliveries: Array<Record<string, any>>;
  @Prop({ type: Date }) readAt?: Date;
}
export const NotificationSchema = SchemaFactory.createForClass(NotificationDocument);
