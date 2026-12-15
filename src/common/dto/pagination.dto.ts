import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class PaginationQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ description: 'Field to sort by; prefix with - for descending, e.g. -createdAt' })
  @IsOptional()
  @IsString()
  sort?: string;

  @ApiPropertyOptional({ description: 'Free text search' })
  @IsOptional()
  @IsString()
  search?: string;
}

/** Converts "-createdAt" or "name" into a Mongo sort object (only safe characters allowed). */
export function toSort(sort?: string, fallback: Record<string, 1 | -1> = { createdAt: -1 }) {
  if (!sort || !/^-?[a-zA-Z0-9_.]+$/.test(sort)) return fallback;
  return sort.startsWith('-') ? { [sort.slice(1)]: -1 as const } : { [sort]: 1 as const };
}

/** Escapes user input before it is used inside a RegExp. */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class PageMeta {
  @ApiPropertyOptional() total: number;
  @ApiPropertyOptional() page: number;
  @ApiPropertyOptional() limit: number;
  @ApiPropertyOptional() pages: number;
}
