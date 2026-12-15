import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsMongoId, IsOptional } from 'class-validator';

export class ReportQueryDto {
  @ApiPropertyOptional({ description: 'Start of the period (default: 30 days before "to")' }) @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional({ description: 'End of the period (default: tomorrow)' }) @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional({ description: 'Limit to one hostel (must be one you manage)' }) @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional({ enum: ['json', 'csv'], default: 'json', description: 'csv downloads the table rows as a spreadsheet file' }) @IsOptional() @IsIn(['json', 'csv']) format?: 'json' | 'csv';
  @ApiPropertyOptional({ description: 'Arrears: list every overdue instalment instead of the ageing summary' })
  @IsOptional()
  @Transform(({ obj, key }) => obj[key] === true || obj[key] === 'true')
  @IsBoolean()
  detail?: boolean;
}
