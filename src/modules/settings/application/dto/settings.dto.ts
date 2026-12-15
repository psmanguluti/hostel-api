import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDefined, IsIn, IsMongoId, IsOptional } from 'class-validator';

export class UpdateSettingDto {
  @ApiProperty({ description: 'New value. Its shape depends on the setting (see GET /settings/definitions).', example: true })
  @IsDefined()
  value: any;

  @ApiPropertyOptional({ enum: ['global', 'hostel'], default: 'global' })
  @IsOptional()
  @IsIn(['global', 'hostel'])
  scope?: 'global' | 'hostel';

  @ApiPropertyOptional({ description: 'Hostel id, required when scope is "hostel"' })
  @IsOptional()
  @IsMongoId()
  scopeId?: string;
}

export class SettingScopeQueryDto {
  @ApiPropertyOptional({ enum: ['global', 'hostel'], default: 'global' })
  @IsOptional()
  @IsIn(['global', 'hostel'])
  scope?: 'global' | 'hostel';

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  scopeId?: string;
}

export class SettingsListQueryDto {
  @ApiPropertyOptional({ description: 'Filter by group, e.g. complaints, pricing, features' })
  @IsOptional()
  group?: string;

  @ApiPropertyOptional({ description: 'Resolve with this hostel\'s overrides applied' })
  @IsOptional()
  @IsMongoId()
  hostelId?: string;
}
