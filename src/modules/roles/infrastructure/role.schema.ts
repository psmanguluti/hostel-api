import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'roles', timestamps: true, autoIndex: false })
export class RoleDocument {
  @Prop({ required: true, trim: true, lowercase: true }) name: string;
  @Prop({ required: true, trim: true }) label: string;
  @Prop({ type: String }) description?: string;
  @Prop({ type: [String], default: [] }) permissions: string[];
  @Prop({ default: false }) system: boolean;
}
export const RoleSchema = SchemaFactory.createForClass(RoleDocument);
