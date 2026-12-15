import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import {
  CreatePricingRuleDto, PreviewDto, PricingRuleQueryDto, SimulateDto, UpdatePricingRuleDto,
} from '../application/dto/pricing.dto';
import { PricingService } from '../application/pricing.service';

@ApiTags('Pricing')
@Controller('pricing')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Public()
  @Post('preview')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Live price for a package selection',
    description: 'Returns every charge line, discounts, tax, deposits, the total and (optionally) an instalment schedule.',
  })
  preview(@CurrentUser() user: AuthUser, @Body() dto: PreviewDto) {
    return this.pricing.preview(user, dto);
  }

  @ApiBearerAuth()
  @Post('simulate')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PRICING_SIMULATE)
  @ApiOperation({ summary: 'What-if: test draft pricing rules on a scenario without saving them' })
  simulate(@CurrentUser() user: AuthUser, @Body() dto: SimulateDto) {
    return this.pricing.simulate(user, dto);
  }

  @ApiBearerAuth()
  @Get('rules')
  @RequirePermissions(PERMISSIONS.PRICING_SIMULATE)
  list(@Query() q: PricingRuleQueryDto) {
    return this.pricing.listRules(q);
  }

  @ApiBearerAuth()
  @Get('rules/:id')
  @RequirePermissions(PERMISSIONS.PRICING_SIMULATE)
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.pricing.getRule(id);
  }

  @ApiBearerAuth()
  @Post('rules')
  @RequirePermissions(PERMISSIONS.PRICING_WRITE)
  @ApiOperation({ summary: 'Create a pricing rule (rent, add-on, fee, deposit, penalty, discount or tax)' })
  create(@Body() dto: CreatePricingRuleDto) {
    return this.pricing.createRule(dto);
  }

  @ApiBearerAuth()
  @Patch('rules/:id')
  @RequirePermissions(PERMISSIONS.PRICING_WRITE)
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdatePricingRuleDto) {
    return this.pricing.updateRule(id, dto);
  }

  @ApiBearerAuth()
  @Delete('rules/:id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.PRICING_WRITE)
  async remove(@Param('id', ParseObjectIdPipe) id: string) {
    await this.pricing.deleteRule(id);
  }
}
