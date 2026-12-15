import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { UserRepository } from '../../users/domain/user.repository';
import { NotificationPrefsDto, NotificationQueryDto } from '../application/dto/notification.dto';
import { NotificationsService } from '../application/notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly users: UserRepository,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My in-app notifications (newest first)' })
  list(@CurrentUser() user: AuthUser, @Query() q: NotificationQueryDto) {
    return this.notifications.list(user.id, q);
  }

  @Get('unread-count')
  async unread(@CurrentUser() user: AuthUser) {
    return { count: await this.notifications.unreadCount(user.id) };
  }

  @Post('read-all')
  @HttpCode(200)
  async readAll(@CurrentUser() user: AuthUser) {
    return { marked: await this.notifications.markAllRead(user.id) };
  }

  @Post(':id/read')
  @HttpCode(200)
  async read(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return { marked: await this.notifications.markRead(id, user.id) };
  }

  @Put('preferences')
  @ApiOperation({ summary: 'Choose which channels you want (email, sms, inapp)' })
  async preferences(@CurrentUser() user: AuthUser, @Body() dto: NotificationPrefsDto) {
    const current = (await this.users.findById(user.id)).notificationPrefs ?? {};
    const updated = await this.users.update(user.id, { notificationPrefs: { ...current, ...dto } });
    return updated.notificationPrefs;
  }
}
