import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import {
  AddMessageDto, AssignDto, ComplaintQueryDto, CreateComplaintDto, RateDto, TransitionDto,
} from '../application/dto/complaint.dto';
import { ComplaintsService } from '../application/complaints.service';

@ApiTags('Complaints')
@ApiBearerAuth()
@Controller('complaints')
export class ComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.COMPLAINTS_CREATE)
  @ApiOperation({
    summary: 'Lodge a complaint (optionally anonymous, with pictures)',
    description: 'Upload pictures first (POST /media/upload-url with ownerType "complaint"), confirm them, then pass their ids in attachmentIds.',
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateComplaintDto) {
    return this.complaints.create(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Students see their own complaints; staff with complaints:read-all see everything they are allowed to' })
  list(@CurrentUser() user: AuthUser, @Query() q: ComplaintQueryDto) {
    return this.complaints.list(user, q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Complaint with pictures, conversation, status history and the status changes you may make' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.complaints.get(user, id);
  }

  @Post(':id/messages')
  @ApiOperation({ summary: 'Add a message (staff may mark it internal)' })
  addMessage(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: AddMessageDto) {
    return this.complaints.addMessage(user, id, dto);
  }

  @Post(':id/transition')
  @HttpCode(200)
  @ApiOperation({ summary: 'Change status. Allowed moves and who may make them come from the configurable workflow.' })
  transition(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: TransitionDto) {
    return this.complaints.transition(user, id, dto);
  }

  @Patch(':id/assign')
  @RequirePermissions(PERMISSIONS.COMPLAINTS_MANAGE)
  assign(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: AssignDto) {
    return this.complaints.assign(user, id, dto.assigneeId);
  }

  @Post(':id/rating')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rate how the complaint was handled (reporter only, once resolved)' })
  rate(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: RateDto) {
    return this.complaints.rate(user, id, dto);
  }
}
