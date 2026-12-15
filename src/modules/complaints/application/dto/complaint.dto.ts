import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsMongoId, IsObject, IsOptional, IsString, Matches, Max, MaxLength,
  Min, MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class CreateComplaintDto {
  @ApiProperty({ example: 'noise', description: 'Code from setting complaints.categories' }) @IsString() category: string;
  @ApiProperty({ example: 'Loud music after midnight' }) @IsString() @MinLength(3) @MaxLength(150) subject: string;
  @ApiProperty() @IsString() @MinLength(10) @MaxLength(4000) description: string;
  @ApiProperty({ description: 'Hostel the complaint is about' }) @IsMongoId() hostelId: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() roomId?: string;
  @ApiPropertyOptional({ default: false, description: 'Hide your identity from staff (if enabled in settings)' }) @IsOptional() @IsBoolean() anonymous?: boolean;
  @ApiPropertyOptional({ type: [String], description: 'Picture ids from POST /media/upload-url (ownerType "complaint") after confirming each upload' })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsMongoId({ each: true }) attachmentIds?: string[];
  @ApiPropertyOptional({ description: 'Values for admin-defined fields (settings: customFields.complaint)' }) @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class AddMessageDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(4000) body: string;
  @ApiPropertyOptional({ default: false, description: 'Staff only: internal note hidden from the reporter' }) @IsOptional() @IsBoolean() internal?: boolean;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsMongoId({ each: true }) attachmentIds?: string[];
}

export class TransitionDto {
  @ApiProperty({ example: 'investigating', description: 'Target status (see availableTransitions on the complaint)' })
  @IsString() @Matches(/^[a-z_]+$/) to: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class AssignDto {
  @ApiProperty() @IsMongoId() assigneeId: string;
}

export class RateDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) stars: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}

export class ComplaintQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional({ enum: ['low', 'medium', 'high', 'urgent'] }) @IsOptional() @IsIn(['low', 'medium', 'high', 'urgent']) priority?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() assigneeId?: string;
  @ApiPropertyOptional({ description: 'Only complaints past their SLA deadline that are still open' })
  @IsOptional()
  @Transform(({ obj, key }) => obj[key] === true || obj[key] === 'true')
  @IsBoolean()
  overdue?: boolean;
}
