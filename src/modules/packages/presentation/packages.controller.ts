import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { CreatePackageDto, PackageQueryDto, SetPackageStatusDto, UpdatePackageDto } from '../application/dto/package.dto';
import { PackagesService } from '../application/packages.service';

@ApiTags('Packages')
@Controller('packages')
export class PackagesController {
  constructor(private readonly packages: PackagesService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Browse room packages (active ones for the public). Prices come from POST /pricing/preview.' })
  list(@CurrentUser() user: AuthUser, @Query() q: PackageQueryDto) {
    return this.packages.list(user, q);
  }

  @Public()
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.packages.view(user, id);
  }

  @ApiBearerAuth()
  @Post()
  @RequirePermissions(PERMISSIONS.PACKAGES_WRITE)
  create(@Body() dto: CreatePackageDto) {
    return this.packages.create(dto);
  }

  @ApiBearerAuth()
  @Patch(':id')
  @RequirePermissions(PERMISSIONS.PACKAGES_WRITE)
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdatePackageDto) {
    return this.packages.update(id, dto);
  }

  @ApiBearerAuth()
  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.PACKAGES_WRITE)
  @ApiOperation({ summary: 'Activate, return to draft or retire a package (existing residents are not affected)' })
  status(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetPackageStatusDto) {
    return this.packages.setStatus(id, dto.status);
  }
}
