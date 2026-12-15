import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { AuditLogRepository } from '../domain/audit-log.repository';

export class AuditQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number = 20;
  @ApiPropertyOptional() @IsOptional() @IsString() actorId?: string;
  @ApiPropertyOptional({ description: 'Path prefix, e.g. /api/v1/pricing' }) @IsOptional() @IsString() path?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() method?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
}

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly repo: AuditLogRepository) {}

  @Get()
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  list(@Query() q: AuditQueryDto) {
    const filter: Record<string, any> = {};
    if (q.actorId) filter.actorId = q.actorId;
    if (q.method) filter.method = q.method.toUpperCase();
    if (q.path) filter.path = new RegExp(`^${q.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
    if (q.from || q.to) {
      filter.at = {};
      if (q.from) filter.at.$gte = new Date(q.from);
      if (q.to) filter.at.$lte = new Date(q.to);
    }
    return this.repo.paginate(filter, { page: q.page, limit: q.limit });
  }
}
