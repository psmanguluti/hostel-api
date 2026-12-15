import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsEmail, IsIn, IsInt, IsMongoId, IsNumber, IsObject, IsOptional, IsString,
  Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class LocationDto {
  @ApiProperty({ example: -13.9626 }) @IsNumber() @Min(-90) @Max(90) lat: number;
  @ApiProperty({ example: 33.7741 }) @IsNumber() @Min(-180) @Max(180) lng: number;
}
export class BlockDto {
  @ApiProperty({ example: 'Block A' }) @IsString() @MaxLength(60) name: string;
  @ApiProperty({ example: 4 }) @IsInt() @Min(1) @Max(40) floors: number;
  @ApiPropertyOptional({ enum: ['male', 'female', 'mixed'] }) @IsOptional() @IsIn(['male', 'female', 'mixed']) genderPolicy?: 'male' | 'female' | 'mixed';
}
export class ContactDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
}

export class CreateHostelDto {
  @ApiProperty({ example: 'Lilongwe Campus Hostel' }) @IsString() @MaxLength(120) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) address?: string;
  @ApiPropertyOptional({ type: LocationDto }) @IsOptional() @ValidateNested() @Type(() => LocationDto) location?: LocationDto;
  @ApiPropertyOptional({ enum: ['male', 'female', 'mixed'], default: 'mixed' }) @IsOptional() @IsIn(['male', 'female', 'mixed']) genderPolicy?: 'male' | 'female' | 'mixed';
  @ApiPropertyOptional({ type: [String], example: ['Wi-Fi', 'Laundry', 'Study room', 'Security'] })
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) facilities?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) rules?: string[];
  @ApiPropertyOptional({ type: [BlockDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => BlockDto) blocks?: BlockDto[];
  @ApiPropertyOptional({ type: ContactDto }) @IsOptional() @ValidateNested() @Type(() => ContactDto) contact?: ContactDto;
  @ApiPropertyOptional({ description: 'Values for admin-defined fields (settings: customFields.hostel)' })
  @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class UpdateHostelDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) address?: string;
  @ApiPropertyOptional({ type: LocationDto }) @IsOptional() @ValidateNested() @Type(() => LocationDto) location?: LocationDto;
  @ApiPropertyOptional({ enum: ['male', 'female', 'mixed'] }) @IsOptional() @IsIn(['male', 'female', 'mixed']) genderPolicy?: 'male' | 'female' | 'mixed';
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) facilities?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) rules?: string[];
  @ApiPropertyOptional({ type: [BlockDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => BlockDto) blocks?: BlockDto[];
  @ApiPropertyOptional({ type: ContactDto }) @IsOptional() @ValidateNested() @Type(() => ContactDto) contact?: ContactDto;
  @ApiPropertyOptional() @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class SetHostelStatusDto {
  @ApiProperty({ enum: ['draft', 'published', 'archived'] })
  @IsIn(['draft', 'published', 'archived'])
  status: 'draft' | 'published' | 'archived';
}

export class AttachMediaDto {
  @ApiProperty({ type: [String], description: 'Ids of media assets already uploaded and confirmed' })
  @IsArray() @ArrayMaxSize(30) @IsMongoId({ each: true })
  mediaIds: string[];
}

export class SetCoverDto {
  @ApiProperty() @IsMongoId() mediaId: string;
}

export class HostelQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['male', 'female', 'mixed'] }) @IsOptional() @IsIn(['male', 'female', 'mixed']) genderPolicy?: string;
  @ApiPropertyOptional({ description: 'Only hostels offering this facility, e.g. Wi-Fi' }) @IsOptional() @IsString() facility?: string;
  @ApiPropertyOptional({ enum: ['draft', 'published', 'archived'], description: 'Staff only; public callers always see published hostels' })
  @IsOptional() @IsIn(['draft', 'published', 'archived']) status?: string;
}
