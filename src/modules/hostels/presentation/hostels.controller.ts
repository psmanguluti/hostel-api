import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import {
  AttachMediaDto, CreateHostelDto, HostelQueryDto, SetCoverDto, SetHostelStatusDto, UpdateHostelDto,
} from '../application/dto/hostel.dto';
import { HostelsService } from '../application/hostels.service';

@ApiTags('Hostels')
@Controller('hostels')
export class HostelsController {
  constructor(private readonly hostels: HostelsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Browse hostels (published only for the public) with cover picture' })
  list(@CurrentUser() user: AuthUser, @Query() q: HostelQueryDto) {
    return this.hostels.list(user, q);
  }

  @Public()
  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Hostel overview: description, facilities, rules, blocks, cover and photo gallery' })
  view(@CurrentUser() user: AuthUser, @Param('idOrSlug') idOrSlug: string) {
    return this.hostels.view(user, idOrSlug);
  }

  @ApiBearerAuth()
  @Post()
  @RequirePermissions(PERMISSIONS.HOSTELS_WRITE)
  create(@Body() dto: CreateHostelDto) {
    return this.hostels.create(dto);
  }

  @ApiBearerAuth()
  @Patch(':id')
  @RequirePermissions(PERMISSIONS.HOSTELS_WRITE)
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateHostelDto) {
    return this.hostels.update(id, dto);
  }

  @ApiBearerAuth()
  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.HOSTELS_WRITE)
  @ApiOperation({ summary: 'Publish, return to draft or archive a hostel' })
  status(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetHostelStatusDto) {
    return this.hostels.setStatus(id, dto.status);
  }

  @ApiBearerAuth()
  @Post(':id/gallery')
  @RequirePermissions(PERMISSIONS.HOSTELS_WRITE)
  @ApiOperation({ summary: 'Add uploaded pictures to the hostel gallery' })
  addGallery(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: AttachMediaDto) {
    return this.hostels.addGallery(user, id, dto.mediaIds);
  }

  @ApiBearerAuth()
  @Put(':id/cover')
  @RequirePermissions(PERMISSIONS.HOSTELS_WRITE)
  @ApiOperation({ summary: 'Choose the cover picture' })
  setCover(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetCoverDto) {
    return this.hostels.setCover(user, id, dto.mediaId);
  }

  @ApiBearerAuth()
  @Delete(':id/gallery/:mediaId')
  @RequirePermissions(PERMISSIONS.HOSTELS_WRITE)
  removeFromGallery(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('mediaId', ParseObjectIdPipe) mediaId: string,
  ) {
    return this.hostels.removeFromGallery(user, id, mediaId);
  }
}
