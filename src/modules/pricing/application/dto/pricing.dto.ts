import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsMongoId, IsObject, IsOptional, IsString, Matches,
  Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';
import { ConditionDto } from '../../../packages/application/dto/package.dto';

const KINDS = ['charge', 'fee', 'deposit', 'penalty', 'discount', 'tax'];

export class CreatePricingRuleDto {
  @ApiProperty({ example: 'base_rent_double_semester' }) @IsString() @Matches(/^[a-z0-9][a-z0-9_:-]{1,60}$/) code: string;
  @ApiProperty({ example: 'Rent: double room, per semester' }) @IsString() @MaxLength(120) label: string;
  @ApiProperty({ enum: KINDS }) @IsIn(KINDS) kind: string;
  @ApiPropertyOptional({ example: 'base_rent', description: 'Groups lines; percent rules can refer to it' }) @IsOptional() @IsString() @MaxLength(60) component?: string;
  @ApiPropertyOptional({ type: [ConditionDto], description: 'ALL conditions must match' })
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ConditionDto) conditions?: ConditionDto[];
  @ApiProperty({
    description: 'One of: { type: "fixed", amount } | { type: "percent", percent, of? } | { type: "perUnit", unitField, amount }',
    example: { type: 'fixed', amount: 450000 },
  })
  @IsObject() effect: Record<string, any>;
  @ApiPropertyOptional({ default: 100, description: 'Lower runs first' }) @IsOptional() @IsInt() @Min(0) @Max(10000) priority?: number;
  @ApiPropertyOptional({ description: 'Multiply by number of billing periods and proration' }) @IsOptional() @IsBoolean() recurring?: boolean;
  @ApiPropertyOptional({ description: 'Discounts: false means only the largest non-stackable discount applies' }) @IsOptional() @IsBoolean() stackable?: boolean;
  @ApiPropertyOptional({ description: 'Discounts: only the largest in this group applies' }) @IsOptional() @IsString() @MaxLength(60) exclusiveGroup?: string;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() active?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsDateString() effectiveFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() effectiveTo?: string;
  @ApiPropertyOptional({ description: 'Limit to one package' }) @IsOptional() @IsMongoId() packageId?: string;
  @ApiPropertyOptional({ description: 'Limit to one hostel' }) @IsOptional() @IsMongoId() hostelId?: string;
}

export class UpdatePricingRuleDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) label?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) component?: string;
  @ApiPropertyOptional({ type: [ConditionDto] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ConditionDto) conditions?: ConditionDto[];
  @ApiPropertyOptional() @IsOptional() @IsObject() effect?: Record<string, any>;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10000) priority?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() recurring?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() stackable?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) exclusiveGroup?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsDateString() effectiveFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() effectiveTo?: string;
}

export class PricingRuleQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() packageId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional({ enum: KINDS }) @IsOptional() @IsIn(KINDS) kind?: string;
}

export class PreviewDto {
  @ApiProperty() @IsMongoId() packageId: string;
  @ApiProperty() @IsMongoId() hostelId: string;
  @ApiProperty({ example: 'double' }) @IsString() roomCategory: string;
  @ApiProperty({ enum: ['night', 'week', 'month', 'semester', 'year'] }) @IsIn(['night', 'week', 'month', 'semester', 'year']) billingPeriod: string;
  @ApiPropertyOptional({ default: 1, description: 'Number of billing periods, e.g. 2 semesters' }) @IsOptional() @IsInt() @Min(1) @Max(60) periods?: number;
  @ApiPropertyOptional({ description: 'Start of stay; used for early-booking rules' }) @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional({ type: [String], example: ['meals'] }) @IsOptional() @IsArray() @IsString({ each: true }) addOns?: string[];
  @ApiPropertyOptional({ description: 'Student facts used by rules (gender, nationality, sponsored...). Logged-in profile values take precedence.' })
  @IsOptional() @IsObject() student?: Record<string, any>;
  @ApiPropertyOptional({ description: 'Units for per-unit rules, e.g. { "kwh": 40 }' }) @IsOptional() @IsObject() units?: Record<string, number>;
  @ApiPropertyOptional({ example: '50_30_20', description: 'Code from setting billing.instalmentPlans' }) @IsOptional() @IsString() instalmentPlan?: string;
  @ApiPropertyOptional({ description: 'Pro-rata: first and last day of the billing period' }) @IsOptional() @IsDateString() periodStart?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() periodEnd?: string;
  @ApiPropertyOptional({ description: 'Pro-rata: first and last day the student will stay' }) @IsOptional() @IsDateString() stayStart?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() stayEnd?: string;
}

export class SimulateDto {
  @ApiProperty({ type: PreviewDto }) @ValidateNested() @Type(() => PreviewDto) context: PreviewDto;
  @ApiPropertyOptional({ type: [CreatePricingRuleDto], description: 'Draft rules to test without saving them' })
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => CreatePricingRuleDto) draftRules?: CreatePricingRuleDto[];
  @ApiPropertyOptional({ enum: ['add', 'replace'], default: 'add', description: 'add = draft rules on top of saved rules; replace = ignore saved rules' })
  @IsOptional() @IsIn(['add', 'replace']) mode?: 'add' | 'replace';
}
