import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { CreateUserDto, SetUserHostelsDto, SetUserRolesDto, SetUserStatusDto, UpdateUserDto, UserQueryDto } from '../application/dto/user.dto';
import { toUserView, UsersService } from '../application/users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.USERS_READ)
  @ApiOperation({ summary: 'Search and filter users (paginated)' })
  list(@Query() q: UserQueryDto) {
    return this.users.list(q);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.USERS_READ)
  async get(@Param('id', ParseObjectIdPipe) id: string) {
    return toUserView(await this.users.getById(id));
  }

  @Post()
  @RequirePermissions(PERMISSIONS.USERS_WRITE)
  @ApiOperation({ summary: 'Create a staff or student account (user must change password at first login)' })
  async create(@Body() dto: CreateUserDto) {
    return toUserView(await this.users.create(dto, { mustChangePassword: true }));
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.USERS_WRITE)
  async update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateUserDto) {
    return toUserView(await this.users.update(id, dto));
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.USERS_WRITE)
  @ApiOperation({ summary: 'Activate, suspend or archive an account' })
  async status(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetUserStatusDto) {
    return toUserView(await this.users.setStatus(id, dto.status));
  }

  @Put(':id/hostels')
  @RequirePermissions(PERMISSIONS.USERS_WRITE)
  @ApiOperation({ summary: 'Assign the hostels a staff member may manage (data scope)' })
  async hostels(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetUserHostelsDto) {
    return toUserView(await this.users.setHostels(id, dto.hostelIds));
  }

  @Put(':id/roles')
  @RequirePermissions(PERMISSIONS.USERS_WRITE, PERMISSIONS.ROLES_WRITE)
  @ApiOperation({ summary: 'Replace the roles of a user' })
  async roles(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetUserRolesDto) {
    return toUserView(await this.users.setRoles(id, dto.roles));
  }
}
