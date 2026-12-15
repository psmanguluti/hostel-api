import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsMongoId, IsNumber, IsObject, IsOptional, IsString, Matches, MaxLength,
  Min, MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class CreateFaultDto {
  @ApiProperty({ example: 'plumbing', description: 'Code from setting faults.categories' }) @IsString() category: string;
  @ApiProperty({ example: 'Tap in the bathroom is leaking' }) @IsString() @MinLength(5) @MaxLength(3000) description: string;
  @ApiProperty() @IsMongoId() hostelId: string;
  @ApiPropertyOptional({ description: 'Room with the problem' }) @IsOptional() @IsMongoId() roomId?: string;
  @ApiPropertyOptional({ example: 'Block B corridor', description: 'Use for common areas when there is no room' }) @IsOptional() @IsString() @MaxLength(200) location?: string;
  @ApiPropertyOptional({ default: false, description: 'Mark as an emergency (water, fire, electrical hazard)' }) @IsOptional() @IsBoolean() urgent?: boolean;
  @ApiPropertyOptional({ type: [String], description: 'Picture ids (ownerType "fault") from confirmed uploads' })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsMongoId({ each: true }) attachmentIds?: string[];
  @ApiPropertyOptional({ description: 'Values for admin-defined fields (settings: customFields.fault)' }) @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class FaultTransitionDto {
  @ApiProperty({ example: 'in_progress' }) @IsString() @Matches(/^[a-z_]+$/) to: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class AssignFaultDto {
  @ApiProperty({ description: 'Technician user id' }) @IsMongoId() assigneeId: string;
}

export class WorkLogDto {
  @ApiProperty({ example: 'Replaced washer and tested for leaks' }) @IsString() @MinLength(3) @MaxLength(1500) note: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minutes?: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) materials?: string[];
  @ApiPropertyOptional({ description: 'Cost of this visit in the hostel currency' }) @IsOptional() @IsNumber() @Min(0) cost?: number;
}

export class FaultQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional({ enum: ['low', 'medium', 'high', 'urgent'] }) @IsOptional() @IsIn(['low', 'medium', 'high', 'urgent']) priority?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() roomId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() assigneeId?: string;
  @ApiPropertyOptional({ description: 'Open tickets past their SLA deadline' })
  @IsOptional()
  @Transform(({ obj, key }) => obj[key] === true || obj[key] === 'true')
  @IsBoolean()
  overdue?: boolean;
}
