import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'pricing_rules', timestamps: true, autoIndex: false })
export class PricingRuleDocument {
  @Prop({ required: true, trim: true }) code: string;
  @Prop({ required: true, trim: true }) label: string;
  @Prop({ required: true, enum: ['charge', 'fee', 'deposit', 'penalty', 'discount', 'tax'] }) kind: string;
  @Prop({ type: String }) component?: string;
  @Prop({ type: [Object], default: [] }) conditions: Array<Record<string, any>>;
  @Prop({ type: Object, required: true }) effect: Record<string, any>;
  @Prop({ default: 100 }) priority: number;
  @Prop({ default: false }) recurring: boolean;
  @Prop({ type: Boolean }) stackable?: boolean;
  @Prop({ type: String }) exclusiveGroup?: string;
  @Prop({ default: true }) active: boolean;
  @Prop({ type: Date }) effectiveFrom?: Date;
  @Prop({ type: Date }) effectiveTo?: Date;
  @Prop({ type: String, default: null }) packageId?: string;
  @Prop({ type: String, default: null }) hostelId?: string;
  @Prop({ default: 1 }) version: number;
}
export const PricingRuleSchema = SchemaFactory.createForClass(PricingRuleDocument);
