import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min,
  MinLength, ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class InvoiceQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['issued', 'partially_paid', 'paid', 'overdue', 'void'] })
  @IsOptional() @IsIn(['issued', 'partially_paid', 'paid', 'overdue', 'void']) status?: string;
  @ApiPropertyOptional({ description: 'Staff only' }) @IsOptional() @IsMongoId() studentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() bookingId?: string;
  @ApiPropertyOptional({ description: 'Only invoices with money still owed' })
  @IsOptional()
  @Transform(({ obj, key }) => obj[key] === true || obj[key] === 'true')
  @IsBoolean()
  unpaidOnly?: boolean;
}

export class AdjustmentDto {
  @ApiProperty({ example: 'Broken window pane' }) @IsString() @MinLength(3) @MaxLength(120) label: string;
  @ApiProperty({ example: 25000, description: 'Positive = extra charge, negative = credit (cannot exceed what is still owed)' })
  @IsInt() amount: number;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class VoidInvoiceDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class ManualLineDto {
  @ApiProperty() @IsString() @MaxLength(120) label: string;
  @ApiProperty() @IsInt() @Min(1) amount: number;
}

export class ManualInvoiceDto {
  @ApiProperty() @IsMongoId() studentId: string;
  @ApiProperty() @IsMongoId() hostelId: string;
  @ApiProperty({ type: [ManualLineDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ManualLineDto) lines: ManualLineDto[];
  @ApiPropertyOptional({ default: 14 }) @IsOptional() @IsInt() @Min(0) @Max(365) dueInDays?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class LedgerQueryDto {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @ApiPropertyOptional({ default: 30 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number = 30;
}
