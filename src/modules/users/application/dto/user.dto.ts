import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray, IsEmail, IsIn, IsInt, IsMongoId, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class CreateUserDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiPropertyOptional({ example: '+265999000111' }) @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiProperty() @IsString() @MaxLength(128) password: string;
  @ApiProperty({ type: [String], example: ['warden'] }) @IsArray() @IsString({ each: true }) roles: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() studentNo?: string;
  @ApiPropertyOptional({ enum: ['male', 'female', 'other'] }) @IsOptional() @IsIn(['male', 'female', 'other']) gender?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nationality?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() programme?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(12) level?: number;
  @ApiPropertyOptional({ description: 'Values for admin-defined fields (settings: customFields.user)' })
  @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class UpdateUserDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() studentNo?: string;
  @ApiPropertyOptional({ enum: ['male', 'female', 'other'] }) @IsOptional() @IsIn(['male', 'female', 'other']) gender?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nationality?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() programme?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(12) level?: number;
  @ApiPropertyOptional() @IsOptional() @IsObject() customFields?: Record<string, any>;
}

export class SetUserStatusDto {
  @ApiProperty({ enum: ['active', 'pending', 'suspended', 'archived'] })
  @IsIn(['active', 'pending', 'suspended', 'archived'])
  status: 'active' | 'pending' | 'suspended' | 'archived';
}

export class SetUserHostelsDto {
  @ApiProperty({ type: [String], description: 'Hostels this staff member may manage (ignored for global roles)' })
  @IsArray() @IsMongoId({ each: true }) hostelIds: string[];
}

export class SetUserRolesDto {
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) roles: string[];
}

export class UserQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() role?: string;
  @ApiPropertyOptional({ enum: ['active', 'pending', 'suspended', 'archived'] })
  @IsOptional() @IsIn(['active', 'pending', 'suspended', 'archived']) status?: string;
}

/** Response shape: never contains the password hash. */
export class UserView {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  roles: string[];
  status: string;
  studentNo?: string;
  gender?: string;
  nationality?: string;
  programme?: string;
  level?: number;
  profilePhotoId?: string;
  customFields?: Record<string, any>;
  mustChangePassword?: boolean;
  hostelIds?: string[];
  twoFactorEnabled?: boolean;
  lastLoginAt?: Date;
  createdAt?: Date;
}
