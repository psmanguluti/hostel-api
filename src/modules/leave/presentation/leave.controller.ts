import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { CreateLeaveDto, LeaveQueryDto, LeaveTransitionDto } from '../application/dto/leave.dto';
import { LeaveService } from '../application/leave.service';

@ApiTags('Leave')
@ApiBearerAuth()
@Controller('leave')
export class LeaveController {
  constructor(private readonly leave: LeaveService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.LEAVE_CREATE)
  @ApiOperation({ summary: 'Request leave / exeat (rules: maximum nights, notice period, blackout dates)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLeaveDto) {
    return this.leave.create(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'My leave requests; wardens and security see their hostels (?away=true for students currently away)' })
  list(@CurrentUser() user: AuthUser, @Query() q: LeaveQueryDto) {
    return this.leave.list(user, q);
  }

  @Get('overdue-returns')
  @RequirePermissions(PERMISSIONS.LEAVE_READ_ALL)
  @ApiOperation({ summary: 'Approved leave whose return time has passed (night roll-call)' })
  overdue(@CurrentUser() user: AuthUser) {
    return this.leave.overdueReturns(user);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.leave.get(user, id);
  }

  @Post(':id/transition')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve, reject, cancel or mark returned (configurable workflow)' })
  transition(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: LeaveTransitionDto) {
    return this.leave.transition(user, id, dto);
  }
}
