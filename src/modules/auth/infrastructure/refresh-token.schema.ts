import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'refresh_tokens', timestamps: true, autoIndex: false })
export class RefreshTokenDocument {
  @Prop({ required: true }) tokenId: string;
  @Prop({ required: true }) userId: string;
  @Prop({ required: true }) family: string;
  @Prop({ required: true }) tokenHash: string;
  @Prop({ type: Date, required: true }) expiresAt: Date;
  @Prop({ type: Date }) revokedAt?: Date;
  @Prop({ type: String }) userAgent?: string;
  @Prop({ type: String }) ip?: string;
}
export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshTokenDocument);
