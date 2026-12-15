import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'ledger_entries', timestamps: { createdAt: true, updatedAt: false }, autoIndex: false })
export class LedgerEntryDocument {
  @Prop({ required: true }) studentId: string;
  @Prop({ required: true, enum: ['debit', 'credit'] }) type: string;
  @Prop({ required: true, min: 0 }) amount: number;
  @Prop({ required: true }) reason: string;
  @Prop({ required: true }) balanceAfter: number;
  @Prop({ type: String }) invoiceId?: string;
  @Prop({ type: String }) paymentId?: string;
  @Prop({ type: String }) note?: string;
  @Prop({ type: String }) createdBy?: string;
}
export const LedgerEntrySchema = SchemaFactory.createForClass(LedgerEntryDocument);

@Schema({ collection: 'student_accounts', timestamps: true, autoIndex: false })
export class StudentAccountDocument {
  @Prop({ type: String, required: true }) _id: string;
  @Prop({ default: 0 }) balance: number;
}
export const StudentAccountSchema = SchemaFactory.createForClass(StudentAccountDocument);
