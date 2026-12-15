import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { CreateRoleDto, UpdateRoleDto } from '../application/dto/role.dto';
import { RolesService } from '../application/roles.service';

@ApiTags('Roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get('permissions')
  @RequirePermissions(PERMISSIONS.ROLES_READ)
  @ApiOperation({ summary: 'Catalogue of permissions that can be given to a role' })
  catalog() {
    return this.roles.catalog();
  }

  @Get()
  @RequirePermissions(PERMISSIONS.ROLES_READ)
  list() {
    return this.roles.list();
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ROLES_READ)
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.roles.get(id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ROLES_WRITE)
  @ApiOperation({ summary: 'Create a custom role' })
  create(@Body() dto: CreateRoleDto) {
    return this.roles.create(dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.ROLES_WRITE)
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateRoleDto) {
    return this.roles.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.ROLES_WRITE)
  async remove(@Param('id', ParseObjectIdPipe) id: string) {
    await this.roles.remove(id);
  }
}
