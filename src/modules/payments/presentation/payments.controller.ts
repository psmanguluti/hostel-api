import { Body, Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import {
  InitiatePaymentDto, MockCompleteDto, PaymentQueryDto, ReasonDto, RecordOfflinePaymentDto, ReconcileDto,
  ReconciliationQueryDto, RefundRequestDto,
} from '../application/dto/payment.dto';
import { PaymentsService } from '../application/payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('methods')
  @ApiOperation({ summary: 'How can I pay? Online provider and the offline methods staff can record' })
  methods() {
    return this.payments.methods();
  }

  @Post('initiate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Pay my invoices online',
    description: 'Returns checkoutUrl: send the payer there. The result arrives by signed webhook; poll GET /payments/by-reference/{reference} to show the outcome.',
  })
  initiate(@CurrentUser() user: AuthUser, @Body() dto: InitiatePaymentDto) {
    return this.payments.initiate(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'My payments; staff with payments:read-all see their hostels' })
  list(@CurrentUser() user: AuthUser, @Query() q: PaymentQueryDto) {
    return this.payments.list(user, q);
  }

  @Get('by-reference/:reference')
  @ApiOperation({ summary: 'Payment status by merchant reference (used on the return page after paying)' })
  byReference(@CurrentUser() user: AuthUser, @Param('reference') reference: string) {
    return this.payments.byReference(user, reference);
  }

  // ---- staff: offline payments
  @Post('offline')
  @RequirePermissions(PERMISSIONS.PAYMENTS_RECORD)
  @ApiOperation({ summary: 'Record a cash, bank deposit or cheque payment (needs approval by a second person by default)' })
  recordOffline(@CurrentUser() user: AuthUser, @Body() dto: RecordOfflinePaymentDto) {
    return this.payments.recordOffline(user, dto);
  }

  // ---- staff: reconciliation
  @Post('reconciliation/run')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PAYMENTS_RECONCILE)
  @ApiOperation({ summary: 'Compare our payments with the gateway settlement report for a day' })
  runReconciliation(@CurrentUser() user: AuthUser, @Body() dto: ReconcileDto) {
    return this.payments.reconcile(new Date(dto.date), user.id);
  }

  @Get('reconciliation')
  @RequirePermissions(PERMISSIONS.PAYMENTS_RECONCILE)
  listReconciliations(@Query() q: ReconciliationQueryDto) {
    return this.payments.listReconciliations(q.page, q.limit);
  }

  // ---- development helper
  @Post('mock/:reference/complete')
  @HttpCode(200)
  @ApiOperation({ summary: 'DEVELOPMENT ONLY (mock provider): simulate the gateway reporting a result' })
  mockComplete(@Param('reference') reference: string, @Body() dto: MockCompleteDto) {
    return this.payments.mockComplete(reference, dto.status);
  }

  // ---- one payment
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.payments.get(user, id);
  }

  @Get(':id/receipt')
  @ApiOperation({ summary: 'Receipt data for a received payment' })
  receipt(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.payments.receipt(user, id);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PAYMENTS_APPROVE)
  @ApiOperation({ summary: 'Approve a recorded offline payment (must be a different person from the recorder)' })
  approve(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.payments.approveOffline(user, id);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PAYMENTS_APPROVE)
  reject(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: ReasonDto) {
    return this.payments.rejectOffline(user, id, dto.reason);
  }

  @Post(':id/refunds')
  @RequirePermissions(PERMISSIONS.PAYMENTS_REFUND)
  @ApiOperation({ summary: 'Request a (partial) refund. A second person approves it by default.' })
  requestRefund(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: RefundRequestDto) {
    return this.payments.requestRefund(user, id, dto);
  }

  @Post(':id/refunds/:refundId/approve')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PAYMENTS_APPROVE)
  approveRefund(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Param('refundId') refundId: string) {
    return this.payments.approveRefund(user, id, refundId);
  }

  @Post(':id/refunds/:refundId/reject')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PAYMENTS_APPROVE)
  rejectRefund(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Param('refundId') refundId: string, @Body() dto: ReasonDto) {
    return this.payments.rejectRefund(user, id, refundId, dto.reason);
  }
}

/** Gateway callbacks. Public (no token) but every request must carry a valid signature over the raw body. */
@ApiTags('Payments')
@SkipThrottle()
@Controller('payments/webhooks')
export class PaymentWebhookController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Post(':provider')
  @HttpCode(200)
  @ApiOperation({ summary: 'Gateway webhook (signature verified, idempotent)' })
  handle(@Param('provider') provider: string, @Req() req: any) {
    return this.payments.handleWebhook(provider, req.headers, req.rawBody);
  }
}
