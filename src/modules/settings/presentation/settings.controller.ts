import { Body, Controller, Delete, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { SettingsService } from '../application/settings.service';
import { SettingScopeQueryDto, SettingsListQueryDto, UpdateSettingDto } from '../application/dto/settings.dto';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('definitions')
  @RequirePermissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: 'List every configurable setting with type, scope and default value' })
  definitions() {
    return this.settings.definitions();
  }

  @Get()
  @RequirePermissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: 'Effective values (default, global or hostel override) with their source' })
  list(@Query() q: SettingsListQueryDto) {
    return this.settings.listEffective(q.group, q.hostelId);
  }

  @Get(':key')
  @RequirePermissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: 'Effective value of one setting' })
  async get(@Param('key') key: string, @Query() q: SettingsListQueryDto) {
    const r = await this.settings.resolve(key, q.hostelId);
    return { key, ...r };
  }

  @Put(':key')
  @RequirePermissions(PERMISSIONS.SETTINGS_WRITE)
  @ApiOperation({ summary: 'Create or change a setting (validated against its definition)' })
  async set(@Param('key') key: string, @Body() dto: UpdateSettingDto, @CurrentUser() user: AuthUser) {
    const saved = await this.settings.set(key, dto.value, dto.scope ?? 'global', dto.scopeId, user.id);
    return { key, scope: saved.scope, scopeId: saved.scopeId, value: saved.value };
  }

  @Delete(':key')
  @RequirePermissions(PERMISSIONS.SETTINGS_WRITE)
  @ApiOperation({ summary: 'Remove an override so the setting falls back to the next level' })
  async reset(@Param('key') key: string, @Query() q: SettingScopeQueryDto) {
    await this.settings.reset(key, q.scope ?? 'global', q.scopeId);
    return { key, reset: true };
  }
}
