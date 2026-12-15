import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import {
  AssignFaultDto, CreateFaultDto, FaultQueryDto, FaultTransitionDto, WorkLogDto,
} from '../application/dto/fault.dto';
import { FaultsService } from '../application/faults.service';

@ApiTags('Faults')
@ApiBearerAuth()
@Controller('faults')
export class FaultsController {
  constructor(private readonly faults: FaultsService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.FAULTS_CREATE)
  @ApiOperation({
    summary: 'Report a fault (broken item, leak, power, Wi-Fi...) with pictures',
    description: 'Upload pictures first (POST /media/upload-url with ownerType "fault"), confirm them, then pass their ids in attachmentIds.',
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateFaultDto) {
    return this.faults.create(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Students see faults they reported; maintenance and managers see all' })
  list(@CurrentUser() user: AuthUser, @Query() q: FaultQueryDto) {
    return this.faults.list(user, q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Fault with pictures, status history, work log and the status changes you may make' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.faults.get(user, id);
  }

  @Post(':id/transition')
  @HttpCode(200)
  @ApiOperation({ summary: 'Change status using the configurable fault workflow (reporter may verify or reopen)' })
  transition(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: FaultTransitionDto) {
    return this.faults.transition(user, id, dto);
  }

  @Patch(':id/assign')
  @RequirePermissions(PERMISSIONS.FAULTS_MANAGE)
  assign(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: AssignFaultDto) {
    return this.faults.assign(user, id, dto);
  }

  @Post(':id/work-log')
  @RequirePermissions(PERMISSIONS.FAULTS_MANAGE)
  @ApiOperation({ summary: 'Technician note: what was done, time, materials and cost' })
  workLog(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: WorkLogDto) {
    return this.faults.addWorkLog(user, id, dto);
  }
}
