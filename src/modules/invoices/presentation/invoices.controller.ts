import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { AdjustmentDto, InvoiceQueryDto, LedgerQueryDto, ManualInvoiceDto, VoidInvoiceDto } from '../application/dto/invoice.dto';
import { InvoicesService } from '../application/invoices.service';

@ApiTags('Invoices')
@ApiBearerAuth()
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  @ApiOperation({ summary: 'My invoices; staff with invoices:read-all see their hostels' })
  list(@CurrentUser() user: AuthUser, @Query() q: InvoiceQueryDto) {
    return this.invoices.list(user, q);
  }

  @Get('ledger/me')
  @ApiOperation({ summary: 'My account statement and balance (positive = I owe, negative = credit)' })
  async myLedger(@CurrentUser() user: AuthUser, @Query() q: LedgerQueryDto) {
    return { balance: await this.invoices.balance(user.id), statement: await this.invoices.statement(user.id, q.page, q.limit) };
  }

  @Get('ledger/student/:studentId')
  @RequirePermissions(PERMISSIONS.INVOICES_READ_ALL)
  async studentLedger(@Param('studentId', ParseObjectIdPipe) studentId: string, @Query() q: LedgerQueryDto) {
    return { balance: await this.invoices.balance(studentId), statement: await this.invoices.statement(studentId, q.page, q.limit) };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Invoice with every line, instalment, payment status and rule versions used' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.invoices.get(user, id);
  }

  @Post('manual')
  @RequirePermissions(PERMISSIONS.INVOICES_WRITE)
  @ApiOperation({ summary: 'Issue a one-off invoice (fine, lost key...)' })
  manual(@CurrentUser() user: AuthUser, @Body() dto: ManualInvoiceDto) {
    return this.invoices.createManual(user, dto);
  }

  @Post(':id/adjustments')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.INVOICES_WRITE)
  @ApiOperation({ summary: 'Add a charge (positive) or a credit (negative, up to what is still owed)' })
  adjust(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: AdjustmentDto) {
    return this.invoices.adjust(user, id, dto);
  }

  @Post(':id/void')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.INVOICES_WRITE)
  @ApiOperation({ summary: 'Cancel an invoice with no payments on it' })
  void(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: VoidInvoiceDto) {
    return this.invoices.void(user, id, dto.reason);
  }
}
