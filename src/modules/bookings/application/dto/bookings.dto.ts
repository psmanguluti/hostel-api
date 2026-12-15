import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsMongoId, IsOptional, IsString, Matches, Max, MaxLength, Min,
  MinLength, ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class ApplyDto {
  @ApiProperty() @IsMongoId() hostelId: string;
  @ApiProperty() @IsMongoId() packageId: string;
  @ApiProperty({ example: 'double' }) @IsString() roomCategory: string;
  @ApiProperty({ enum: ['night', 'week', 'month', 'semester', 'year'] }) @IsIn(['night', 'week', 'month', 'semester', 'year']) billingPeriod: string;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @IsInt() @Min(1) @Max(60) periods?: number;
  @ApiProperty({ example: '2027-02-01' }) @IsDateString() startDate: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string;
  @ApiPropertyOptional({ type: [String], example: ['meals'] }) @IsOptional() @IsArray() @IsString({ each: true }) addOns?: string[];
  @ApiPropertyOptional({ example: '50_30_20', description: 'Code from setting billing.instalmentPlans' }) @IsOptional() @IsString() instalmentPlan?: string;
  @ApiPropertyOptional({ description: 'Anything the hostel office should know (roommate preference, access needs...)' }) @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class ApplicationTransitionDto {
  @ApiProperty({ example: 'under_review' }) @IsString() @Matches(/^[a-z_]+$/) to: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class OfferDto {
  @ApiPropertyOptional({ description: 'Choose a specific room. Leave empty to let the system pick the first suitable free bed.' }) @IsOptional() @IsMongoId() roomId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) bedNumber?: number;
}

export class ApplicationQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional({ description: 'Staff only' }) @IsOptional() @IsMongoId() studentId?: string;
}

export class BookingQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['pending_payment', 'confirmed', 'checked_in', 'checked_out', 'cancelled'] })
  @IsOptional() @IsIn(['pending_payment', 'confirmed', 'checked_in', 'checked_out', 'cancelled']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional({ description: 'Staff only' }) @IsOptional() @IsMongoId() studentId?: string;
}

export class CheckInDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @ApiPropertyOptional({ type: [String], example: ['2 beds', 'wardrobe', 'desk', 'window ok'], description: 'Items and condition noted at check-in' })
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) items?: string[];
  @ApiPropertyOptional({ type: [String], description: 'Condition pictures (ownerType "booking")' }) @IsOptional() @IsArray() @ArrayMaxSize(30) @IsMongoId({ each: true }) photoIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) keyNumber?: string;
}

export class DamageDto {
  @ApiProperty({ example: 'Cracked window pane' }) @IsString() @MinLength(3) @MaxLength(200) description: string;
  @ApiProperty({ example: 25000 }) @IsInt() @Min(1) amount: number;
}

export class CheckOutDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @ApiPropertyOptional({ type: [DamageDto], description: 'Damages found at inspection: added to the invoice automatically' })
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => DamageDto) damages?: DamageDto[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @IsMongoId({ each: true }) photoIds?: string[];
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() keysReturned?: boolean;
}

export class TransferDto {
  @ApiProperty() @IsMongoId() roomId: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) bedNumber?: number;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class CancelBookingDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}
