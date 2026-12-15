import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { BlacklistDto, GateCheckInDto, RegisterVisitorDto, VisitorQueryDto } from '../application/dto/visitor.dto';
import { VisitorsService } from '../application/visitors.service';

@ApiTags('Visitors')
@ApiBearerAuth()
@Controller('visitors')
export class VisitorsController {
  constructor(private readonly visitors: VisitorsService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.VISITORS_CREATE)
  @ApiOperation({ summary: 'Pre-register a visitor and get a pass code for the gate' })
  register(@CurrentUser() user: AuthUser, @Body() dto: RegisterVisitorDto) {
    return this.visitors.register(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'My visitors; security and wardens see their hostels' })
  list(@CurrentUser() user: AuthUser, @Query() q: VisitorQueryDto) {
    return this.visitors.list(user, q);
  }

  @Post('check-in')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.VISITORS_MANAGE)
  @ApiOperation({ summary: 'Gate: check a visitor in with their pass code (validates time window, visiting hours and blacklist)' })
  checkIn(@CurrentUser() user: AuthUser, @Body() dto: GateCheckInDto) {
    return this.visitors.checkIn(user, dto);
  }

  @Get('blacklist')
  @RequirePermissions(PERMISSIONS.VISITORS_MANAGE)
  blacklist(@CurrentUser() user: AuthUser) {
    return this.visitors.listBlacklist(user);
  }

  @Post('blacklist')
  @RequirePermissions(PERMISSIONS.VISITORS_MANAGE)
  addBlacklist(@CurrentUser() user: AuthUser, @Body() dto: BlacklistDto) {
    return this.visitors.addToBlacklist(user, dto);
  }

  @Delete('blacklist/:id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.VISITORS_MANAGE)
  async removeBlacklist(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    await this.visitors.removeFromBlacklist(user, id);
  }

  @Post(':id/check-out')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.VISITORS_MANAGE)
  checkOut(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.visitors.checkOut(user, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.visitors.cancel(user, id);
  }
}
