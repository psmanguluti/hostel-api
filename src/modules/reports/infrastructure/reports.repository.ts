import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';

/**
 * Read model for reports: aggregation pipelines straight on the collections. Reporting never writes, and keeping
 * the queries here means the other modules stay free of reporting concerns.
 * `scope` is the hostel filter for the caller, e.g. {} (global) or { hostelId: { $in: [...] } }.
 */
@Injectable()
export class ReportsRepository {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  private col(name: string) {
    return this.connection.db.collection(name);
  }

  async hostelNames(ids: string[]): Promise<Map<string, string>> {
    const valid = ids.filter((i) => Types.ObjectId.isValid(i));
    if (!valid.length) return new Map();
    const docs = await this.col('hostels').find({ _id: { $in: valid.map((i) => new Types.ObjectId(i)) } }, { projection: { name: 1 } }).toArray();
    return new Map(docs.map((d: any) => [String(d._id), d.name]));
  }

  occupancy(scope: Record<string, any>) {
    return this.col('rooms')
      .aggregate([
        { $match: scope },
        { $unwind: '$beds' },
        { $group: { _id: { hostelId: '$hostelId', category: '$category', status: '$beds.status' }, n: { $sum: 1 } } },
      ])
      .toArray();
  }

  incomeDaily(scope: Record<string, any>, from: Date, to: Date) {
    return this.col('payments')
      .aggregate([
        { $match: { ...scope, status: { $in: ['successful', 'refunded', 'partially_refunded'] }, paidAt: { $gte: from, $lt: to } } },
        {
          $group: {
            _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } }, provider: '$provider', method: { $ifNull: ['$method', '$provider'] } },
            collected: { $sum: '$amount' }, payments: { $sum: 1 },
          },
        },
        { $sort: { '_id.day': 1 } },
      ])
      .toArray();
  }

  async billed(scope: Record<string, any>, from: Date, to: Date): Promise<number> {
    const r = await this.col('invoices')
      .aggregate([{ $match: { ...scope, status: { $ne: 'void' }, issuedAt: { $gte: from, $lt: to } } }, { $group: { _id: null, total: { $sum: '$total' } } }])
      .toArray();
    return (r[0] as any)?.total ?? 0;
  }

  async refunded(scope: Record<string, any>, from: Date, to: Date): Promise<number> {
    const r = await this.col('payments')
      .aggregate([
        { $match: scope },
        { $unwind: '$refunds' },
        { $match: { 'refunds.status': 'completed', 'refunds.completedAt': { $gte: from, $lt: to } } },
        { $group: { _id: null, total: { $sum: '$refunds.amount' } } },
      ])
      .toArray();
    return (r[0] as any)?.total ?? 0;
  }

  /** Every unpaid instalment that is past due. */
  unpaidOverdueInstalments(scope: Record<string, any>, now: Date) {
    return this.col('invoices')
      .aggregate([
        { $match: { ...scope, status: { $in: ['issued', 'partially_paid', 'overdue'] } } },
        { $unwind: '$instalments' },
        { $match: { 'instalments.dueDate': { $lt: now }, $expr: { $gt: ['$instalments.amount', '$instalments.paidAmount'] } } },
        {
          $project: {
            hostelId: 1, studentId: 1, number: 1, currency: 1, dueDate: '$instalments.dueDate',
            unpaid: { $subtract: ['$instalments.amount', '$instalments.paidAmount'] },
          },
        },
        { $limit: 50000 },
      ])
      .toArray();
  }

  complaintStats(scope: Record<string, any>, from: Date, to: Date, now: Date) {
    return this.caseStats('complaints', 'resolvedAt', scope, from, to, now, ['resolved', 'closed', 'rejected']);
  }

  faultStats(scope: Record<string, any>, from: Date, to: Date, now: Date) {
    return this.caseStats('fault_tickets', 'completedAt', scope, from, to, now, ['completed', 'verified', 'closed', 'rejected']);
  }

  private async caseStats(collection: string, doneField: string, scope: Record<string, any>, from: Date, to: Date, now: Date, finalStatuses: string[]) {
    const hours = { $divide: [{ $subtract: [`$${doneField}`, '$createdAt'] }, 3_600_000] };
    const [r] = await this.col(collection)
      .aggregate([
        { $match: { ...scope, createdAt: { $gte: from, $lt: to } } },
        {
          $facet: {
            total: [{ $count: 'n' }],
            byStatus: [{ $group: { _id: '$status', n: { $sum: 1 } } }],
            byCategory: [{ $group: { _id: '$category', n: { $sum: 1 } } }],
            byPriority: [{ $group: { _id: '$priority', n: { $sum: 1 } } }],
            done: [
              { $match: { [doneField]: { $ne: null } } },
              { $group: { _id: null, n: { $sum: 1 }, avgHours: { $avg: hours }, onTime: { $sum: { $cond: [{ $lte: [`$${doneField}`, '$slaDueAt'] }, 1, 0] } } } },
            ],
            rating: [{ $match: { 'rating.stars': { $exists: true } } }, { $group: { _id: null, avg: { $avg: '$rating.stars' }, n: { $sum: 1 } } }],
            overdueOpen: [{ $match: { slaDueAt: { $lt: now }, status: { $nin: finalStatuses } } }, { $count: 'n' }],
            cost: [{ $group: { _id: null, total: { $sum: { $ifNull: ['$cost', 0] } } } }],
            repeatRooms: [{ $match: { roomId: { $ne: null } } }, { $group: { _id: '$roomId', n: { $sum: 1 } } }, { $match: { n: { $gte: 3 } } }, { $sort: { n: -1 } }, { $limit: 20 }],
          },
        },
      ])
      .toArray();
    return r as any;
  }

  applicationFunnel(scope: Record<string, any>, from: Date, to: Date) {
    return this.col('applications')
      .aggregate([{ $match: { ...scope, createdAt: { $gte: from, $lt: to } } }, { $group: { _id: '$status', n: { $sum: 1 } } }])
      .toArray();
  }
}
