import { Migration } from '../migration.types';

type Idx = { collection: string; spec: Record<string, 1 | -1>; options: Record<string, any> };

/** Indexes for bookings, invoices, payments, visitors, leave, notices, reviews and notifications. */
const INDEXES: Idx[] = [
  { collection: 'users', spec: { hostelIds: 1 }, options: { name: 'users_hostel_ids' } },
  { collection: 'applications', spec: { refNo: 1 }, options: { unique: true, name: 'applications_ref_unique' } },
  { collection: 'applications', spec: { studentId: 1, status: 1 }, options: { name: 'applications_student_status' } },
  { collection: 'applications', spec: { hostelId: 1, status: 1, createdAt: -1 }, options: { name: 'applications_hostel_status' } },
  { collection: 'applications', spec: { status: 1, hostelId: 1, roomCategory: 1, createdAt: 1 }, options: { name: 'applications_waitlist' } },
  { collection: 'applications', spec: { 'offer.expiresAt': 1 }, options: { name: 'applications_offer_expiry', sparse: true } },
  { collection: 'bookings', spec: { refNo: 1 }, options: { unique: true, name: 'bookings_ref_unique' } },
  { collection: 'bookings', spec: { studentId: 1, status: 1 }, options: { name: 'bookings_student_status' } },
  { collection: 'bookings', spec: { hostelId: 1, status: 1, createdAt: -1 }, options: { name: 'bookings_hostel_status' } },
  { collection: 'bookings', spec: { status: 1, holdExpiresAt: 1 }, options: { name: 'bookings_hold_expiry' } },
  { collection: 'bookings', spec: { applicationId: 1 }, options: { name: 'bookings_application' } },
  { collection: 'invoices', spec: { number: 1 }, options: { unique: true, name: 'invoices_number_unique' } },
  { collection: 'invoices', spec: { studentId: 1, createdAt: -1 }, options: { name: 'invoices_student' } },
  { collection: 'invoices', spec: { hostelId: 1, status: 1, createdAt: -1 }, options: { name: 'invoices_hostel_status' } },
  { collection: 'invoices', spec: { bookingId: 1 }, options: { name: 'invoices_booking', sparse: true } },
  { collection: 'invoices', spec: { status: 1, 'instalments.dueDate': 1 }, options: { name: 'invoices_status_due' } },
  { collection: 'payments', spec: { reference: 1 }, options: { unique: true, name: 'payments_reference_unique' } },
  { collection: 'payments', spec: { studentId: 1, createdAt: -1 }, options: { name: 'payments_student' } },
  { collection: 'payments', spec: { hostelId: 1, createdAt: -1 }, options: { name: 'payments_hostel' } },
  { collection: 'payments', spec: { status: 1, createdAt: 1 }, options: { name: 'payments_status_created' } },
  { collection: 'payments', spec: { invoiceIds: 1 }, options: { name: 'payments_invoices' } },
  { collection: 'payments', spec: { providerRef: 1 }, options: { name: 'payments_provider_ref', sparse: true } },
  { collection: 'payments', spec: { paidAt: 1 }, options: { name: 'payments_paid_at', sparse: true } },
  { collection: 'ledger_entries', spec: { studentId: 1, createdAt: -1 }, options: { name: 'ledger_student' } },
  { collection: 'reconciliation_runs', spec: { createdAt: -1 }, options: { name: 'reconciliation_created' } },
  { collection: 'visitor_passes', spec: { passCode: 1 }, options: { unique: true, name: 'visitors_code_unique' } },
  { collection: 'visitor_passes', spec: { residentId: 1, status: 1 }, options: { name: 'visitors_resident_status' } },
  { collection: 'visitor_passes', spec: { hostelId: 1, status: 1, expectedAt: -1 }, options: { name: 'visitors_hostel_status' } },
  { collection: 'visitor_blacklist', spec: { hostelId: 1 }, options: { name: 'blacklist_hostel' } },
  { collection: 'leave_requests', spec: { refNo: 1 }, options: { unique: true, name: 'leave_ref_unique' } },
  { collection: 'leave_requests', spec: { studentId: 1, status: 1 }, options: { name: 'leave_student_status' } },
  { collection: 'leave_requests', spec: { hostelId: 1, status: 1, from: -1 }, options: { name: 'leave_hostel_status' } },
  { collection: 'notices', spec: { status: 1, publishedAt: -1 }, options: { name: 'notices_status_published' } },
  { collection: 'notices', spec: { hostelIds: 1 }, options: { name: 'notices_hostels' } },
  { collection: 'notices', spec: { createdBy: 1 }, options: { name: 'notices_creator' } },
  { collection: 'reviews', spec: { bookingId: 1 }, options: { unique: true, name: 'reviews_booking_unique' } },
  { collection: 'reviews', spec: { hostelId: 1, status: 1, createdAt: -1 }, options: { name: 'reviews_hostel' } },
  { collection: 'notifications', spec: { userId: 1, createdAt: -1 }, options: { name: 'notifications_user' } },
  { collection: 'notifications', spec: { userId: 1, readAt: 1 }, options: { name: 'notifications_unread' } },
  // in-app notifications are kept for 90 days
  { collection: 'notifications', spec: { createdAt: 1 }, options: { name: 'notifications_ttl', expireAfterSeconds: 90 * 86400 } },
  // stale job locks clean themselves up
  { collection: 'job_locks', spec: { expiresAt: 1 }, options: { name: 'job_locks_ttl', expireAfterSeconds: 0 } },
];

const migration: Migration = {
  async up({ db, logger }) {
    for (const i of INDEXES) await db.collection(i.collection).createIndex(i.spec, i.options);
    logger.log(`Created ${INDEXES.length} phase 2 indexes`);
  },
  async down({ db }) {
    for (const i of INDEXES) {
      try { await db.collection(i.collection).dropIndex(i.options.name); } catch { /* nothing to drop */ }
    }
  },
};

export default migration;
