import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { canAccessHostel, hostelScopeFilter } from '../../../common/auth/scope';
import { UsersService } from '../../users/application/users.service';
import { AGEING_BUCKETS, ageingBucket, pct, ReportTable, resolvePeriod, round1 } from '../domain/report-logic';
import { ReportsRepository } from '../infrastructure/reports.repository';
import { ReportQueryDto } from './dto/report.dto';

const count = (rows: any[] | undefined, key: string) => Object.fromEntries((rows ?? []).map((r) => [String(r._id ?? 'none'), r.n]));

@Injectable()
export class ReportsService {
  constructor(
    private readonly repo: ReportsRepository,
    private readonly users: UsersService,
  ) {}

  /** The hostel filter for this caller and request. */
  private scope(user: AuthUser, q: ReportQueryDto): Record<string, any> {
    if (q.hostelId) {
      if (!canAccessHostel(user, q.hostelId)) throw new ForbiddenException('You do not manage this hostel');
      return { hostelId: q.hostelId };
    }
    return hostelScopeFilter(user);
  }

  private table(title: string, columns: string[], rows: any[], summary: ReportTable['summary'], period?: { from: Date; to: Date }): ReportTable {
    return {
      title, generatedAt: new Date().toISOString(), summary, columns, rows,
      period: period && { from: period.from.toISOString(), to: period.to.toISOString() },
    };
  }

  // ------------------------------------------------------------ occupancy
  async occupancy(user: AuthUser, q: ReportQueryDto): Promise<ReportTable> {
    const raw = await this.repo.occupancy(this.scope(user, q));
    const names = await this.repo.hostelNames(Array.from(new Set(raw.map((r: any) => r._id.hostelId))));
    const groups = new Map<string, any>();
    for (const r of raw as any[]) {
      const key = `${r._id.hostelId}|${r._id.category}`;
      const g = groups.get(key) ?? { hostel: names.get(r._id.hostelId) ?? r._id.hostelId, category: r._id.category, beds: 0, available: 0, reserved: 0, occupied: 0, blocked: 0 };
      g.beds += r.n;
      g[r._id.status] = (g[r._id.status] ?? 0) + r.n;
      groups.set(key, g);
    }
    const rows = Array.from(groups.values()).map((g) => ({ ...g, occupancyPercent: pct(g.occupied + g.reserved, g.beds) }));
    rows.sort((a, b) => a.hostel.localeCompare(b.hostel) || a.category.localeCompare(b.category));
    const total = rows.reduce((s, r) => s + r.beds, 0);
    const used = rows.reduce((s, r) => s + r.occupied + r.reserved, 0);
    return this.table('Occupancy by hostel and room type', ['hostel', 'category', 'beds', 'available', 'reserved', 'occupied', 'blocked', 'occupancyPercent'], rows, {
      totalBeds: total, occupiedOrReserved: used, occupancyPercent: pct(used, total),
    });
  }

  // ------------------------------------------------------------ income
  async income(user: AuthUser, q: ReportQueryDto): Promise<ReportTable> {
    const period = resolvePeriod(q.from, q.to);
    const scope = this.scope(user, q);
    const [daily, billed, refunded] = await Promise.all([
      this.repo.incomeDaily(scope, period.from, period.to), this.repo.billed(scope, period.from, period.to), this.repo.refunded(scope, period.from, period.to),
    ]);
    const rows = (daily as any[]).map((d) => ({ day: d._id.day, provider: d._id.provider, method: d._id.method, payments: d.payments, collected: d.collected }));
    const collected = rows.reduce((s, r) => s + r.collected, 0);
    return this.table('Income: billed versus collected', ['day', 'provider', 'method', 'payments', 'collected'], rows, {
      billed, collected, refunded, netCollected: collected - refunded, collectionRatePercent: pct(collected, billed),
    }, period);
  }

  // ------------------------------------------------------------ arrears
  async arrears(user: AuthUser, q: ReportQueryDto): Promise<ReportTable> {
    const now = new Date();
    const raw = (await this.repo.unpaidOverdueInstalments(this.scope(user, q), now)) as any[];
    const names = await this.repo.hostelNames(Array.from(new Set(raw.map((r) => r.hostelId))));
    const withAge = raw.map((r) => {
      const days = Math.max(1, Math.floor((now.getTime() - new Date(r.dueDate).getTime()) / 86_400_000));
      return { ...r, days, bucket: ageingBucket(days) };
    });
    const total = withAge.reduce((s, r) => s + r.unpaid, 0);

    if (q.detail) {
      const students = await this.users.getMany(Array.from(new Set(withAge.map((r) => r.studentId))));
      const byId = new Map(students.map((u) => [u.id, u]));
      const rows = withAge.sort((a, b) => b.days - a.days).map((r) => ({
        hostel: names.get(r.hostelId) ?? r.hostelId, student: byId.get(r.studentId)?.fullName ?? r.studentId, studentNo: byId.get(r.studentId)?.studentNo ?? '',
        invoice: r.number, dueDate: new Date(r.dueDate).toISOString().slice(0, 10), daysOverdue: r.days, bucket: r.bucket, unpaid: r.unpaid,
      }));
      return this.table('Arrears: overdue instalments', ['hostel', 'student', 'studentNo', 'invoice', 'dueDate', 'daysOverdue', 'bucket', 'unpaid'], rows, { totalOverdue: total, instalments: rows.length });
    }
    const groups = new Map<string, any>();
    for (const r of withAge) {
      const hostel = names.get(r.hostelId) ?? r.hostelId;
      const g = groups.get(hostel) ?? { hostel, ...Object.fromEntries(AGEING_BUCKETS.map((b) => [b, 0])), total: 0 };
      g[r.bucket] += r.unpaid;
      g.total += r.unpaid;
      groups.set(hostel, g);
    }
    return this.table('Arrears ageing by hostel', ['hostel', ...AGEING_BUCKETS, 'total'], Array.from(groups.values()), { totalOverdue: total });
  }

  // ------------------------------------------------------------ complaints and faults
  async complaints(user: AuthUser, q: ReportQueryDto): Promise<ReportTable> {
    const period = resolvePeriod(q.from, q.to);
    const s = await this.repo.complaintStats(this.scope(user, q), period.from, period.to, new Date());
    return this.caseTable('Complaints', s, period);
  }

  async faults(user: AuthUser, q: ReportQueryDto): Promise<ReportTable> {
    const period = resolvePeriod(q.from, q.to);
    const s = await this.repo.faultStats(this.scope(user, q), period.from, period.to, new Date());
    const t = this.caseTable('Fault reports', s, period);
    t.summary.totalRepairCost = s.cost?.[0]?.total ?? 0;
    t.summary.roomsWithRepeatFaults = (s.repeatRooms ?? []).length;
    return t;
  }

  private caseTable(title: string, s: any, period: { from: Date; to: Date }): ReportTable {
    const total = s.total?.[0]?.n ?? 0;
    const done = s.done?.[0];
    const byCategory = count(s.byCategory, '_id');
    const byStatus = count(s.byStatus, '_id');
    const byPriority = count(s.byPriority, '_id');
    const rows = Object.entries(byCategory).map(([category, n]) => ({ category, count: n as number, sharePercent: pct(n as number, total) })).sort((a, b) => b.count - a.count);
    return this.table(`${title}: volume, speed and satisfaction`, ['category', 'count', 'sharePercent'], rows, {
      total,
      resolved: done?.n ?? 0,
      avgResolutionHours: round1(done?.avgHours),
      slaCompliancePercent: pct(done?.onTime ?? 0, done?.n ?? 0),
      openPastDeadline: s.overdueOpen?.[0]?.n ?? 0,
      avgRating: round1(s.rating?.[0]?.avg),
      ratings: s.rating?.[0]?.n ?? 0,
      byStatus: JSON.stringify(byStatus),
      byPriority: JSON.stringify(byPriority),
    }, period);
  }

  // ------------------------------------------------------------ applications funnel
  async applications(user: AuthUser, q: ReportQueryDto): Promise<ReportTable> {
    const period = resolvePeriod(q.from, q.to);
    const by = count(await this.repo.applicationFunnel(this.scope(user, q), period.from, period.to), '_id');
    const total = Object.values(by).reduce((s: number, n) => s + (n as number), 0);
    const order = ['submitted', 'under_review', 'waitlisted', 'offered', 'accepted', 'confirmed', 'declined', 'expired', 'rejected', 'cancelled'];
    const rows = order.filter((st) => by[st]).map((status) => ({ status, count: by[status], sharePercent: pct(by[status], total) }));
    return this.table('Applications funnel', ['status', 'count', 'sharePercent'], rows, {
      total, confirmed: by.confirmed ?? 0, conversionPercent: pct(by.confirmed ?? 0, total),
    }, period);
  }
}
