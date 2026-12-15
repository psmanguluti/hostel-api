import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'counters', autoIndex: false })
export class CounterDocument {
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: Number, default: 0 })
  seq: number;
}
export const CounterSchema = SchemaFactory.createForClass(CounterDocument);
