import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

@Schema({ collection: 'audit_logs', autoIndex: false, versionKey: false })
export class AuditLogDocument {
  @Prop({ type: String }) actorId?: string;
  @Prop({ type: String }) actorEmail?: string;
  @Prop({ required: true }) method: string;
  @Prop({ required: true }) path: string;
  @Prop({ required: true }) statusCode: number;
  @Prop({ type: String }) ip?: string;
  @Prop({ type: String }) userAgent?: string;
  @Prop({ type: String }) requestId?: string;
  @Prop({ type: SchemaTypes.Mixed }) body?: any;
  @Prop({ default: 0 }) durationMs: number;
  @Prop({ type: Date, default: () => new Date() }) at: Date;
}
export const AuditLogSchema = SchemaFactory.createForClass(AuditLogDocument);
