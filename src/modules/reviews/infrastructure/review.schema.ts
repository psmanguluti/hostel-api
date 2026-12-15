import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'reviews', timestamps: true, autoIndex: false })
export class ReviewDocument {
  @Prop({ required: true }) hostelId: string;
  @Prop({ required: true }) studentId: string;
  @Prop({ required: true }) bookingId: string;
  @Prop({ required: true, min: 1, max: 5 }) rating: number;
  @Prop({ type: String }) comment?: string;
  @Prop({ enum: ['published', 'hidden'], default: 'published' }) status: string;
  @Prop({ type: String }) hiddenReason?: string;
}
export const ReviewSchema = SchemaFactory.createForClass(ReviewDocument);
