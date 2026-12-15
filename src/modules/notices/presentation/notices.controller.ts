import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { CreateNoticeDto, NoticeManageQueryDto, UpdateNoticeDto } from '../application/dto/notice.dto';
import { NoticesService } from '../application/notices.service';

@ApiTags('Notices')
@ApiBearerAuth()
@Controller('notices')
export class NoticesController {
  constructor(private readonly notices: NoticesService) {}

  @Get()
  @ApiOperation({ summary: 'My noticeboard: current notices for my hostel and role (pinned first)' })
  feed(@CurrentUser() user: AuthUser, @Query() q: PaginationQueryDto) {
    return this.notices.feed(user, q);
  }

  @Get('manage')
  @RequirePermissions(PERMISSIONS.NOTICES_WRITE)
  @ApiOperation({ summary: 'Notices I can manage, in any status' })
  manage(@CurrentUser() user: AuthUser, @Query() q: NoticeManageQueryDto) {
    return this.notices.listManaged(user, q);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.notices.get(user, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.NOTICES_WRITE)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateNoticeDto) {
    return this.notices.create(user, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.NOTICES_WRITE)
  update(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateNoticeDto) {
    return this.notices.update(user, id, dto);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.NOTICES_WRITE)
  @ApiOperation({ summary: 'Publish now (or schedule when publishAt is in the future) and send the messages' })
  publish(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.notices.publish(user, id);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.NOTICES_WRITE)
  archive(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.notices.archive(user, id);
  }
}
