import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

@Schema({ collection: 'users', timestamps: true, autoIndex: false })
export class UserDocument {
  @Prop({ required: true, trim: true, lowercase: true }) email: string;
  @Prop({ type: String, trim: true }) phone?: string;
  @Prop({ required: true, trim: true }) fullName: string;
  @Prop({ required: true }) passwordHash: string;
  @Prop({ type: [String], default: [] }) roles: string[];
  @Prop({ enum: ['active', 'pending', 'suspended', 'archived'], default: 'active' }) status: string;
  @Prop({ type: String }) studentNo?: string;
  @Prop({ type: String, enum: ['male', 'female', 'other'] }) gender?: string;
  @Prop({ type: String }) nationality?: string;
  @Prop({ type: String }) programme?: string;
  @Prop({ type: Number }) level?: number;
  @Prop({ type: String }) profilePhotoId?: string;
  @Prop({ type: SchemaTypes.Mixed, default: {} }) customFields?: Record<string, any>;
  @Prop({ default: 0 }) failedLogins: number;
  @Prop({ type: Date }) lockedUntil?: Date;
  @Prop({ type: Date }) lastLoginAt?: Date;
  @Prop({ default: false }) mustChangePassword: boolean;
  @Prop({ type: [String], default: [] }) hostelIds: string[];
  @Prop({ default: false }) twoFactorEnabled: boolean;
  @Prop({ type: String }) twoFactorSecretEnc?: string;
  @Prop({ type: String }) twoFactorPendingEnc?: string;
  @Prop({ type: Number }) twoFactorLastStep?: number;
  @Prop({ type: [String], default: [] }) recoveryCodeHashes: string[];
  @Prop({ type: Object, default: {} }) notificationPrefs?: Record<string, boolean>;
}
export const UserSchema = SchemaFactory.createForClass(UserDocument);
