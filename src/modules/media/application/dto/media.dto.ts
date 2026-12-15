import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { MEDIA_OWNER_TYPES } from '../../domain/media-asset.entity';

export class RequestUploadDto {
  @ApiProperty({ enum: MEDIA_OWNER_TYPES, description: 'What the picture belongs to' })
  @IsIn(MEDIA_OWNER_TYPES)
  ownerType: 'hostel' | 'room' | 'complaint' | 'fault' | 'user' | 'booking' | 'payment';

  @ApiPropertyOptional({ description: 'Id of the hostel/room/etc. when it already exists. For a new complaint or fault leave empty and attach after creating it.' })
  @IsOptional()
  @IsMongoId()
  ownerId?: string;

  @ApiProperty({ example: 'bathroom-leak.jpg' }) @IsString() @MaxLength(200) fileName: string;
  @ApiProperty({ example: 'image/jpeg' }) @IsString() @MaxLength(100) mimeType: string;
  @ApiProperty({ description: 'File size in bytes', example: 245000 }) @IsInt() @Min(1) @Max(50 * 1024 * 1024) size: number;

  @ApiPropertyOptional({ enum: ['public', 'private'], description: 'Public is only honoured for staff uploading hostel or room pictures' })
  @IsOptional()
  @IsIn(['public', 'private'])
  visibility?: 'public' | 'private';
}

export class MediaView {
  id: string;
  url: string;
  /** Small preview for lists and galleries (falls back to url when none exists). */
  thumbUrl: string;
  width?: number;
  height?: number;
  mimeType: string;
  originalName: string;
  visibility: string;
}
