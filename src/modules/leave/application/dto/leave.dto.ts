import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsMongoId, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class CreateLeaveDto {
  @ApiProperty({ enum: ['overnight', 'weekend', 'extended', 'emergency'] }) @IsIn(['overnight', 'weekend', 'extended', 'emergency']) type: 'overnight' | 'weekend' | 'extended' | 'emergency';
  @ApiProperty({ example: '2026-12-18T15:00:00Z' }) @IsDateString() from: string;
  @ApiProperty({ example: '2026-12-20T18:00:00Z', description: 'When you will be back' }) @IsDateString() to: string;
  @ApiProperty({ example: 'Home, Mzuzu' }) @IsString() @MinLength(2) @MaxLength(200) destination: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(25) contactPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class LeaveTransitionDto {
  @ApiProperty({ example: 'approved' }) @IsString() @Matches(/^[a-z_]+$/) to: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class LeaveQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional({ description: 'Only students currently away' }) @IsOptional() @IsString() away?: string;
}
