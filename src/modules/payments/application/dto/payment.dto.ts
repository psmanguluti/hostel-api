import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class InitiatePaymentDto {
  @ApiProperty({ type: [String], description: 'Invoices to pay (your own)' })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @IsMongoId({ each: true }) invoiceIds: string[];
  @ApiPropertyOptional({ description: 'Defaults to everything still owed on the chosen invoices; may be a part payment' })
  @IsOptional() @IsInt() @Min(1) amount?: number;
  @ApiPropertyOptional({ description: 'Payment method label chosen by the payer (informational)' })
  @IsOptional() @IsString() @MaxLength(40) method?: string;
}

export class RecordOfflinePaymentDto {
  @ApiProperty() @IsMongoId() studentId: string;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @IsMongoId({ each: true }) invoiceIds: string[];
  @ApiProperty({ example: 150000 }) @IsInt() @Min(1) amount: number;
  @ApiProperty({ example: 'bank_deposit', description: 'Code from setting payments.offlineMethods' }) @IsString() method: string;
  @ApiPropertyOptional({ description: 'Slip or receipt number, depositor name...' }) @IsOptional() @IsString() @MaxLength(300) note?: string;
  @ApiPropertyOptional({ description: 'Picture of the slip (ownerType "user", confirmed)' }) @IsOptional() @IsMongoId() proofMediaId?: string;
}

export class ReasonDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class RefundRequestDto extends ReasonDto {
  @ApiProperty({ example: 50000 }) @IsInt() @Min(1) amount: number;
}

export class PaymentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional({ description: 'Staff only' }) @IsOptional() @IsMongoId() studentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() invoiceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
}

export class ReconcileDto {
  @ApiProperty({ example: '2026-12-09' }) @IsDateString() date: string;
}

export class ReconciliationQueryDto {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @ApiPropertyOptional({ default: 20 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number = 20;
}

export class MockCompleteDto {
  @ApiProperty({ enum: ['successful', 'failed', 'cancelled'] }) @IsIn(['successful', 'failed', 'cancelled']) status: 'successful' | 'failed' | 'cancelled';
}
