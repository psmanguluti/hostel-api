import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsDateString, IsIn, IsMongoId, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class CreateNoticeDto {
  @ApiProperty({ example: 'Water maintenance on Saturday' }) @IsString() @MinLength(3) @MaxLength(150) title: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(5000) body: string;
  @ApiPropertyOptional({ type: [String], description: 'Leave empty for all hostels (global staff only)' }) @IsOptional() @IsArray() @IsMongoId({ each: true }) hostelIds?: string[];
  @ApiPropertyOptional({ type: [String], example: ['student'], description: 'Leave empty for everybody' }) @IsOptional() @IsArray() @IsString({ each: true }) audienceRoles?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() pinned?: boolean;
  @ApiPropertyOptional({ description: 'Publish automatically at this time' }) @IsOptional() @IsDateString() publishAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expiresAt?: string;
  @ApiPropertyOptional({ default: true, description: 'Also send messages (in-app, e-mail, SMS per template) when published' }) @IsOptional() @IsBoolean() notify?: boolean;
}

export class UpdateNoticeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(3) @MaxLength(150) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(3) @MaxLength(5000) body?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsMongoId({ each: true }) hostelIds?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) audienceRoles?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() pinned?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsDateString() publishAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expiresAt?: string;
}

export class NoticeManageQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['draft', 'scheduled', 'published', 'archived'] }) @IsOptional() @IsIn(['draft', 'scheduled', 'published', 'archived']) status?: string;
}
