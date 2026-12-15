import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'Chikondi Banda' }) @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @ApiProperty({ example: 'chikondi@example.com' }) @IsEmail() email: string;
  @ApiPropertyOptional({ example: '+265999000111' }) @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiProperty() @IsString() @MaxLength(128) password: string;
  @ApiPropertyOptional() @IsOptional() @IsString() studentNo?: string;
  @ApiPropertyOptional({ enum: ['male', 'female', 'other'] }) @IsOptional() @IsIn(['male', 'female', 'other']) gender?: string;
}

export class LoginDto {
  @ApiProperty({ description: 'Email address or phone number', example: 'admin@hostel.local' })
  @IsString() @MaxLength(120)
  identifier: string;

  @ApiProperty({ example: 'ChangeMe123!' }) @IsString() @MaxLength(128) password: string;
  @ApiPropertyOptional({ description: '6-digit authenticator code or a recovery code, required when two-factor is enabled' })
  @IsOptional() @IsString() @MaxLength(20) otp?: string;
}

export class RefreshDto {
  @ApiProperty() @IsString() @MaxLength(200) refreshToken: string;
}

export class ChangePasswordDto {
  @ApiProperty() @IsString() @MaxLength(128) currentPassword: string;
  @ApiProperty() @IsString() @MaxLength(128) newPassword: string;
}

export class TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export class TwoFactorCodeDto {
  @ApiProperty({ example: '123456', description: '6-digit code from the authenticator app' }) @IsString() @MaxLength(20) code: string;
}

export class DisableTwoFactorDto extends TwoFactorCodeDto {
  @ApiProperty() @IsString() @MaxLength(128) password: string;
}
