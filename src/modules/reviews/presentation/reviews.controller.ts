import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { CreateReviewDto, HideReviewDto, ReviewQueryDto } from '../application/dto/review.dto';
import { ReviewsService } from '../application/reviews.service';

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Public()
  @Get('hostels/:hostelId/reviews')
  @ApiOperation({ summary: 'Resident reviews of a hostel (public)' })
  list(@Param('hostelId', ParseObjectIdPipe) hostelId: string, @Query() q: ReviewQueryDto) {
    return this.reviews.listForHostel(hostelId, q);
  }

  @ApiBearerAuth()
  @Post('reviews')
  @RequirePermissions(PERMISSIONS.REVIEWS_CREATE)
  @ApiOperation({ summary: 'Review a hostel after staying (one per booking)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReviewDto) {
    return this.reviews.create(user, dto);
  }

  @ApiBearerAuth()
  @Post('reviews/:id/hide')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.REVIEWS_MODERATE)
  hide(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: HideReviewDto) {
    return this.reviews.hide(user, id, dto.reason);
  }
}
