import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { ApplicationsService } from '../application/applications.service';
import { BookingsService } from '../application/bookings.service';
import {
  ApplicationQueryDto, ApplicationTransitionDto, ApplyDto, BookingQueryDto, CancelBookingDto, CheckInDto, CheckOutDto,
  OfferDto, TransferDto,
} from '../application/dto/bookings.dto';

@ApiTags('Applications')
@ApiBearerAuth()
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.BOOKINGS_CREATE)
  @ApiOperation({
    summary: 'Apply for accommodation with a package',
    description: 'Prices the choice from your stored profile. With no free bed you join the waiting list automatically (configurable).',
  })
  apply(@CurrentUser() user: AuthUser, @Body() dto: ApplyDto) {
    return this.applications.apply(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'My applications; staff with bookings:read-all see their hostels' })
  list(@CurrentUser() user: AuthUser, @Query() q: ApplicationQueryDto) {
    return this.applications.list(user, q);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.applications.get(user, id);
  }

  @Post(':id/transition')
  @HttpCode(200)
  @ApiOperation({ summary: 'Review, waitlist, reject or cancel (configurable workflow; offer and accept have their own actions)' })
  transition(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: ApplicationTransitionDto) {
    return this.applications.transition(user, id, dto);
  }

  @Post(':id/offer')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.BOOKINGS_MANAGE)
  @ApiOperation({ summary: 'Offer (and reserve) a bed: a chosen one, or the first suitable free bed' })
  offer(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: OfferDto) {
    return this.applications.offer(user, id, dto);
  }

  @Post(':id/accept')
  @HttpCode(200)
  @ApiOperation({ summary: 'Accept the offered bed: creates your booking and invoice' })
  accept(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.applications.accept(user, id);
  }

  @Post(':id/decline')
  @HttpCode(200)
  decline(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.applications.decline(user, id);
  }
}

@ApiTags('Bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  @ApiOperation({ summary: 'My bookings; staff with bookings:read-all see their hostels' })
  list(@CurrentUser() user: AuthUser, @Query() q: BookingQueryDto) {
    return this.bookings.list(user, q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Booking with its invoice summary, check-in and check-out records' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.bookings.view(user, id);
  }

  @Post(':id/check-in')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.BOOKINGS_MANAGE)
  @ApiOperation({ summary: 'Check the student in: condition notes and photos, key number. Needs the configured minimum paid.' })
  checkIn(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: CheckInDto) {
    return this.bookings.checkIn(user, id, dto);
  }

  @Post(':id/check-out')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.BOOKINGS_MANAGE)
  @ApiOperation({ summary: 'Check out: damages are billed, the deposit is settled, the bed is freed' })
  checkOut(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: CheckOutDto) {
    return this.bookings.checkOut(user, id, dto);
  }

  @Post(':id/transfer')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.BOOKINGS_MANAGE)
  @ApiOperation({ summary: 'Move the student to another room or bed' })
  transfer(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: TransferDto) {
    return this.bookings.transfer(user, id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancel before the stay starts. Late cancellations keep a configurable percentage of what was paid.' })
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: CancelBookingDto) {
    return this.bookings.cancel(user, id, dto);
  }
}
