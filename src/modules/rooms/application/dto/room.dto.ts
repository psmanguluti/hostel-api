import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, Max, MaxLength, Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class CreateRoomDto {
  @ApiProperty({ example: 'Block A' }) @IsString() @MaxLength(60) block: string;
  @ApiProperty({ example: 1 }) @IsInt() @Min(0) @Max(60) floor: number;
  @ApiProperty({ example: '101' }) @IsString() @MaxLength(20) number: string;
  @ApiProperty({ example: 'double', description: 'Code from setting rooms.categories' }) @IsString() category: string;
  @ApiPropertyOptional({ description: 'Defaults to the category capacity' }) @IsOptional() @IsInt() @Min(1) @Max(40) capacity?: number;
  @ApiPropertyOptional({ type: [String], example: ['Private bathroom', 'Desk', 'Wardrobe'] })
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) amenities?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) sizeSqm?: number;
  @ApiPropertyOptional({ description: 'Values for admin-defined fields (settings: customFields.room)' })
  @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class BulkCreateRoomsDto {
  @ApiProperty({ example: 'Block A' }) @IsString() @MaxLength(60) block: string;
  @ApiProperty({ example: 1 }) @IsInt() @Min(0) @Max(60) floorFrom: number;
  @ApiProperty({ example: 4 }) @IsInt() @Min(0) @Max(60) floorTo: number;
  @ApiProperty({ example: 20, description: 'Rooms on each floor. Numbers become 101..120, 201..220 and so on.' })
  @IsInt() @Min(1) @Max(200) roomsPerFloor: number;
  @ApiProperty({ example: 'double' }) @IsString() category: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(40) capacity?: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) amenities?: string[];
}

export class UpdateRoomDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) block?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) amenities?: string[];
  @ApiPropertyOptional({ enum: ['available', 'maintenance', 'blocked', 'out_of_service'] })
  @IsOptional() @IsIn(['available', 'maintenance', 'blocked', 'out_of_service']) status?: 'available' | 'maintenance' | 'blocked' | 'out_of_service';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) sizeSqm?: number;
  @ApiPropertyOptional() @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class SetBedStatusDto {
  @ApiProperty({ enum: ['available', 'reserved', 'occupied', 'blocked'] })
  @IsIn(['available', 'reserved', 'occupied', 'blocked'])
  status: 'available' | 'reserved' | 'occupied' | 'blocked';
}

export class RoomQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() block?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() floor?: number;
  @ApiPropertyOptional({ enum: ['available', 'maintenance', 'blocked', 'out_of_service'] })
  @IsOptional() @IsIn(['available', 'maintenance', 'blocked', 'out_of_service']) status?: string;
  @ApiPropertyOptional({ description: 'Only rooms that still have a free bed' })
  @IsOptional()
  @Transform(({ obj, key }) => obj[key] === true || obj[key] === 'true')
  @IsBoolean()
  availableOnly?: boolean;
}
