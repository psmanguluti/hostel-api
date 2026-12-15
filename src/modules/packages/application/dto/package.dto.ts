import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsDateString, IsIn, IsInt, IsMongoId, IsObject, IsOptional, IsString, Matches, MaxLength, Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

const OPERATORS = ['eq', 'ne', 'in', 'nin', 'gt', 'gte', 'lt', 'lte', 'between', 'includes', 'exists'];
const PERIODS = ['night', 'week', 'month', 'semester', 'year'];

export class ConditionDto {
  @ApiProperty({ example: 'student.gender', description: 'Dot path into the pricing context' })
  @IsString() @Matches(/^[a-zA-Z][a-zA-Z0-9_.]*$/) field: string;
  @ApiProperty({ enum: OPERATORS }) @IsIn(OPERATORS) op: string;
  @ApiPropertyOptional({ example: 'female' }) @IsOptional() value?: any;
}
export class InclusionDto {
  @ApiProperty({ example: 'wifi' }) @IsString() @Matches(/^[a-z0-9_]+$/) code: string;
  @ApiProperty({ example: 'Wi-Fi included' }) @IsString() @MaxLength(100) label: string;
}
export class AddOnDto {
  @ApiProperty({ example: 'meals' }) @IsString() @Matches(/^[a-z0-9_]+$/) code: string;
  @ApiProperty({ example: 'Full-board meal plan' }) @IsString() @MaxLength(100) label: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) description?: string;
}
export class BillingOptionDto {
  @ApiProperty({ enum: PERIODS }) @IsIn(PERIODS) period: string;
  @ApiProperty({ example: 'Per semester' }) @IsString() @MaxLength(60) label: string;
}

export class CreatePackageDto {
  @ApiProperty({ example: 'standard-double', description: 'Unique lowercase code' })
  @IsString() @Matches(/^[a-z0-9][a-z0-9_-]{1,40}$/) code: string;
  @ApiProperty({ example: 'Standard Double' }) @IsString() @MaxLength(120) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @ApiProperty({ type: [String], description: 'Hostels where the package is offered' }) @IsArray() @IsMongoId({ each: true }) hostelIds: string[];
  @ApiProperty({ type: [String], example: ['double'] }) @IsArray() @IsString({ each: true }) roomCategories: string[];
  @ApiPropertyOptional({ type: [InclusionDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => InclusionDto) inclusions?: InclusionDto[];
  @ApiPropertyOptional({ type: [AddOnDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AddOnDto) addOns?: AddOnDto[];
  @ApiProperty({ type: [BillingOptionDto] }) @IsArray() @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => BillingOptionDto) billingOptions: BillingOptionDto[];
  @ApiPropertyOptional({ type: [ConditionDto], description: 'Who may choose this package' })
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ConditionDto) eligibility?: ConditionDto[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) quota?: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() availableFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() availableTo?: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class UpdatePackageDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsMongoId({ each: true }) hostelIds?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) roomCategories?: string[];
  @ApiPropertyOptional({ type: [InclusionDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => InclusionDto) inclusions?: InclusionDto[];
  @ApiPropertyOptional({ type: [AddOnDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AddOnDto) addOns?: AddOnDto[];
  @ApiPropertyOptional({ type: [BillingOptionDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => BillingOptionDto) billingOptions?: BillingOptionDto[];
  @ApiPropertyOptional({ type: [ConditionDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ConditionDto) eligibility?: ConditionDto[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) quota?: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() availableFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() availableTo?: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class SetPackageStatusDto {
  @ApiProperty({ enum: ['draft', 'active', 'retired'] }) @IsIn(['draft', 'active', 'retired']) status: 'draft' | 'active' | 'retired';
}

export class PackageQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() roomCategory?: string;
  @ApiPropertyOptional({ enum: ['draft', 'active', 'retired'], description: 'Staff only; the public always sees active packages' })
  @IsOptional() @IsIn(['draft', 'active', 'retired']) status?: string;
}
