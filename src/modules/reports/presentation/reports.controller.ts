import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { toCsv } from '../../../common/utils/csv';
import { ReportQueryDto } from '../application/dto/report.dto';
import { ReportsService } from '../application/reports.service';
import { ReportTable } from '../domain/report-logic';

@ApiTags('Reports')
@ApiBearerAuth()
@RequirePermissions(PERMISSIONS.REPORTS_READ)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  /** JSON by default; ?format=csv downloads the rows as a spreadsheet-friendly file. */
  private respond(table: ReportTable, q: ReportQueryDto, res: any, filename: string) {
    if (q.format !== 'csv') return table;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}-${new Date().toISOString().slice(0, 10)}.csv"`);
    return toCsv(table.rows, table.columns);
  }

  @Get('occupancy')
  @ApiOperation({ summary: 'Beds by status per hostel and room type, with occupancy percentage' })
  async occupancy(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto, @Res({ passthrough: true }) res: any) {
    return this.respond(await this.reports.occupancy(user, q), q, res, 'occupancy');
  }

  @Get('income')
  @ApiOperation({ summary: 'Billed versus collected, refunds, daily collections by method' })
  async income(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto, @Res({ passthrough: true }) res: any) {
    return this.respond(await this.reports.income(user, q), q, res, 'income');
  }

  @Get('arrears')
  @ApiOperation({ summary: 'Overdue money by age (1-30, 31-60, 61-90, over 90 days); ?detail=true lists every overdue instalment' })
  async arrears(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto, @Res({ passthrough: true }) res: any) {
    return this.respond(await this.reports.arrears(user, q), q, res, 'arrears');
  }

  @Get('complaints')
  @ApiOperation({ summary: 'Complaint volume by category, resolution time, SLA compliance, satisfaction' })
  async complaints(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto, @Res({ passthrough: true }) res: any) {
    return this.respond(await this.reports.complaints(user, q), q, res, 'complaints');
  }

  @Get('faults')
  @ApiOperation({ summary: 'Fault volume by category, time to fix, SLA compliance, repair cost, rooms with repeat faults' })
  async faults(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto, @Res({ passthrough: true }) res: any) {
    return this.respond(await this.reports.faults(user, q), q, res, 'faults');
  }

  @Get('applications')
  @ApiOperation({ summary: 'Application funnel and conversion to confirmed bookings' })
  async applications(@CurrentUser() user: AuthUser, @Query() q: ReportQueryDto, @Res({ passthrough: true }) res: any) {
    return this.respond(await this.reports.applications(user, q), q, res, 'applications');
  }
}
