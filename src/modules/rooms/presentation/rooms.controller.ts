import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { AttachMediaDto } from '../../hostels/application/dto/hostel.dto';
import {
  BulkCreateRoomsDto, CreateRoomDto, RoomQueryDto, SetBedStatusDto, UpdateRoomDto,
} from '../application/dto/room.dto';
import { RoomsService } from '../application/rooms.service';

@ApiTags('Rooms')
@Controller()
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Public()
  @Get('hostels/:hostelId/room-types')
  @ApiOperation({ summary: 'Room types of a hostel with free beds and showcase pictures' })
  roomTypes(@CurrentUser() user: AuthUser, @Param('hostelId', ParseObjectIdPipe) hostelId: string) {
    return this.rooms.roomTypes(user, hostelId);
  }

  @Public()
  @Get('hostels/:hostelId/rooms')
  @ApiOperation({ summary: 'Rooms of a hostel with pictures (filter by category, block, floor, availability)' })
  list(@CurrentUser() user: AuthUser, @Param('hostelId', ParseObjectIdPipe) hostelId: string, @Query() q: RoomQueryDto) {
    return this.rooms.list(user, hostelId, q);
  }

  @ApiBearerAuth()
  @Post('hostels/:hostelId/rooms')
  @RequirePermissions(PERMISSIONS.ROOMS_WRITE)
  create(@Param('hostelId', ParseObjectIdPipe) hostelId: string, @Body() dto: CreateRoomDto) {
    return this.rooms.create(hostelId, dto);
  }

  @ApiBearerAuth()
  @Post('hostels/:hostelId/rooms/bulk')
  @RequirePermissions(PERMISSIONS.ROOMS_WRITE)
  @ApiOperation({ summary: 'Create many rooms at once, e.g. Block A, floors 1 to 4, 20 rooms per floor' })
  bulk(@Param('hostelId', ParseObjectIdPipe) hostelId: string, @Body() dto: BulkCreateRoomsDto) {
    return this.rooms.bulkCreate(hostelId, dto);
  }

  @Public()
  @Get('rooms/:id')
  @ApiOperation({ summary: 'Room details with picture gallery and bed availability' })
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.rooms.view(id);
  }

  @ApiBearerAuth()
  @Patch('rooms/:id')
  @RequirePermissions(PERMISSIONS.ROOMS_WRITE)
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateRoomDto) {
    return this.rooms.update(id, dto);
  }

  @ApiBearerAuth()
  @Delete('rooms/:id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.ROOMS_WRITE)
  async remove(@Param('id', ParseObjectIdPipe) id: string) {
    await this.rooms.remove(id);
  }

  @ApiBearerAuth()
  @Post('rooms/:id/images')
  @RequirePermissions(PERMISSIONS.ROOMS_WRITE)
  @ApiOperation({ summary: 'Add uploaded pictures to a room' })
  addImages(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: AttachMediaDto) {
    return this.rooms.addImages(user, id, dto.mediaIds);
  }

  @ApiBearerAuth()
  @Delete('rooms/:id/images/:mediaId')
  @RequirePermissions(PERMISSIONS.ROOMS_WRITE)
  removeImage(@Param('id', ParseObjectIdPipe) id: string, @Param('mediaId', ParseObjectIdPipe) mediaId: string) {
    return this.rooms.removeImage(id, mediaId);
  }

  @ApiBearerAuth()
  @Patch('rooms/:id/beds/:bedNumber/status')
  @RequirePermissions(PERMISSIONS.ROOMS_WRITE)
  @ApiOperation({ summary: 'Set a bed to available, reserved, occupied or blocked' })
  bedStatus(
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('bedNumber', ParseIntPipe) bedNumber: number,
    @Body() dto: SetBedStatusDto,
  ) {
    return this.rooms.setBedStatus(id, bedNumber, dto.status);
  }
}
