import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsIn, IsMongoId, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class RegisterVisitorDto {
  @ApiProperty({ example: 'Mary Phiri' }) @IsString() @MinLength(2) @MaxLength(120) visitorName: string;
  @ApiPropertyOptional({ description: 'National ID or passport; may also be captured at the gate' }) @IsOptional() @IsString() @MaxLength(40) visitorIdNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(25) visitorPhone?: string;
  @ApiProperty({ example: 'Family visit' }) @IsString() @MaxLength(200) purpose: string;
  @ApiProperty({ example: '2026-12-12T14:00:00Z' }) @IsDateString() expectedAt: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expectedUntil?: string;
  @ApiPropertyOptional({ default: false, description: 'Only when the hostel allows overnight guests' }) @IsOptional() @IsBoolean() overnight?: boolean;
}

export class GateCheckInDto {
  @ApiProperty({ example: 'K7M2-Q9XB' }) @IsString() @MaxLength(20) passCode: string;
  @ApiPropertyOptional({ description: 'ID number checked at the gate (required when the pass has none)' }) @IsOptional() @IsString() @MaxLength(40) idNumber?: string;
}

export class VisitorQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['expected', 'checked_in', 'checked_out', 'cancelled', 'denied', 'expired'] })
  @IsOptional() @IsIn(['expected', 'checked_in', 'checked_out', 'cancelled', 'denied', 'expired']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostelId?: string;
}

export class BlacklistDto {
  @ApiPropertyOptional({ description: 'Leave empty to bar the visitor from every hostel' }) @IsOptional() @IsMongoId() hostelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) idNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(25) phone?: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(300) reason: string;
}
