import { validateWorkflow } from '../../../common/workflow/workflow';

export type SettingType = 'boolean' | 'number' | 'string' | 'json';

export interface SettingDefinition {
  key: string;
  group: string;
  description: string;
  type: SettingType;
  default: any;
  /** Which scopes may override the value. */
  scopes: Array<'global' | 'hostel'>;
  /** Optional extra validation; return an error message or null. */
  validate?: (value: any) => string | null;
}

const arrayOfObjectsWithCode = (value: any): string | null => {
  if (!Array.isArray(value)) return 'Must be an array';
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item.code !== 'string' || typeof item.label !== 'string') {
      return 'Every item needs a string "code" and "label"';
    }
    if (seen.has(item.code)) return `Duplicate code "${item.code}"`;
    seen.add(item.code);
  }
  return null;
};

const customFieldDefs = (value: any): string | null => {
  if (!Array.isArray(value)) return 'Must be an array';
  for (const f of value) {
    if (!f || typeof f.key !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(f.key)) {
      return 'Each field needs a "key" (letters, numbers, underscore)';
    }
    if (!['text', 'number', 'boolean', 'select', 'date'].includes(f.type)) {
      return `Field "${f.key}" has an invalid type`;
    }
    if (f.type === 'select' && !Array.isArray(f.options)) return `Field "${f.key}" needs options`;
  }
  return null;
};

const caseWorkflow = (value: any) => validateWorkflow(value);

const COMPLAINT_CATEGORIES = [
  { code: 'noise', label: 'Noise', priority: 'low', slaHours: 72, sensitive: false },
  { code: 'roommate', label: 'Roommate conflict', priority: 'medium', slaHours: 48, sensitive: false },
  { code: 'cleanliness', label: 'Cleanliness', priority: 'medium', slaHours: 48, sensitive: false },
  { code: 'security', label: 'Security concern', priority: 'high', slaHours: 12, sensitive: false },
  { code: 'food', label: 'Food and meals', priority: 'low', slaHours: 72, sensitive: false },
  { code: 'billing', label: 'Billing and payments', priority: 'medium', slaHours: 48, sensitive: false },
  { code: 'facilities', label: 'Facilities', priority: 'medium', slaHours: 72, sensitive: false },
  { code: 'staff_conduct', label: 'Staff conduct', priority: 'high', slaHours: 24, sensitive: true },
  { code: 'harassment', label: 'Harassment or abuse', priority: 'urgent', slaHours: 4, sensitive: true },
  { code: 'other', label: 'Other', priority: 'low', slaHours: 96, sensitive: false },
];

const FAULT_CATEGORIES = [
  { code: 'plumbing', label: 'Plumbing', priority: 'high', slaHours: 24 },
  { code: 'electrical', label: 'Electrical', priority: 'high', slaHours: 24 },
  { code: 'water_supply', label: 'No water', priority: 'urgent', slaHours: 6 },
  { code: 'fire_safety', label: 'Fire safety', priority: 'urgent', slaHours: 4 },
  { code: 'doors_locks', label: 'Doors and locks', priority: 'high', slaHours: 24 },
  { code: 'furniture', label: 'Furniture', priority: 'medium', slaHours: 72 },
  { code: 'wifi', label: 'Wi-Fi and internet', priority: 'medium', slaHours: 48 },
  { code: 'appliances', label: 'Appliances', priority: 'medium', slaHours: 72 },
  { code: 'pests', label: 'Pests', priority: 'medium', slaHours: 48 },
  { code: 'structural', label: 'Structural damage', priority: 'high', slaHours: 24 },
  { code: 'other', label: 'Other', priority: 'low', slaHours: 96 },
];

export const COMPLAINT_WORKFLOW = {
  initial: 'new',
  defaultPermission: 'complaints:manage',
  states: {
    new: { label: 'New', transitions: [{ to: 'acknowledged' }, { to: 'rejected', requireNote: true }] },
    acknowledged: { label: 'Acknowledged', transitions: [{ to: 'investigating' }, { to: 'rejected', requireNote: true }] },
    investigating: {
      label: 'Under investigation',
      transitions: [{ to: 'info_requested' }, { to: 'escalated' }, { to: 'resolved', requireNote: true }],
    },
    info_requested: { label: 'Waiting for information', transitions: [{ to: 'investigating' }] },
    escalated: { label: 'Escalated', transitions: [{ to: 'investigating' }, { to: 'resolved', requireNote: true }] },
    resolved: {
      label: 'Resolved',
      transitions: [{ to: 'closed', allowOwner: true }, { to: 'reopened', allowOwner: true, requireNote: true }],
    },
    reopened: { label: 'Reopened', transitions: [{ to: 'investigating' }] },
    closed: { label: 'Closed', final: true, transitions: [] },
    rejected: { label: 'Rejected', final: true, transitions: [] },
  },
};

export const FAULT_WORKFLOW = {
  initial: 'reported',
  defaultPermission: 'faults:manage',
  states: {
    reported: { label: 'Reported', transitions: [{ to: 'triaged' }, { to: 'rejected', requireNote: true }] },
    triaged: { label: 'Triaged', transitions: [{ to: 'assigned' }, { to: 'rejected', requireNote: true }] },
    assigned: { label: 'Assigned', transitions: [{ to: 'in_progress' }] },
    in_progress: { label: 'In progress', transitions: [{ to: 'waiting_parts' }, { to: 'completed' }] },
    waiting_parts: { label: 'Waiting for parts', transitions: [{ to: 'in_progress' }] },
    completed: {
      label: 'Completed',
      transitions: [{ to: 'verified', allowOwner: true }, { to: 'reopened', allowOwner: true, requireNote: true }],
    },
    reopened: { label: 'Reopened', transitions: [{ to: 'assigned' }] },
    verified: { label: 'Verified', transitions: [{ to: 'closed' }] },
    closed: { label: 'Closed', final: true, transitions: [] },
    rejected: { label: 'Rejected', final: true, transitions: [] },
  },
};


export const APPLICATION_WORKFLOW = {
  initial: 'submitted',
  defaultPermission: 'bookings:manage',
  states: {
    submitted: { label: 'Submitted', transitions: [{ to: 'under_review' }, { to: 'waitlisted' }, { to: 'rejected', requireNote: true }, { to: 'cancelled', allowOwner: true }] },
    under_review: { label: 'Under review', transitions: [{ to: 'offered' }, { to: 'waitlisted' }, { to: 'rejected', requireNote: true }, { to: 'cancelled', allowOwner: true }] },
    waitlisted: { label: 'On the waiting list', transitions: [{ to: 'under_review' }, { to: 'offered' }, { to: 'rejected', requireNote: true }, { to: 'cancelled', allowOwner: true }] },
    offered: { label: 'Bed offered', transitions: [{ to: 'accepted', allowOwner: true }, { to: 'declined', allowOwner: true }, { to: 'expired' }, { to: 'cancelled' }] },
    accepted: { label: 'Accepted, awaiting payment', transitions: [{ to: 'confirmed' }, { to: 'expired' }, { to: 'cancelled', allowOwner: true }] },
    confirmed: { label: 'Confirmed', final: true, transitions: [] },
    declined: { label: 'Declined', final: true, transitions: [] },
    expired: { label: 'Expired', final: true, transitions: [] },
    rejected: { label: 'Rejected', final: true, transitions: [] },
    cancelled: { label: 'Cancelled', final: true, transitions: [] },
  },
};

export const LEAVE_WORKFLOW = {
  initial: 'pending',
  defaultPermission: 'leave:manage',
  states: {
    pending: { label: 'Waiting for approval', transitions: [{ to: 'approved' }, { to: 'rejected', requireNote: true }, { to: 'cancelled', allowOwner: true }] },
    approved: { label: 'Approved', transitions: [{ to: 'returned' }, { to: 'cancelled', allowOwner: true }] },
    returned: { label: 'Returned to hostel', final: true, transitions: [] },
    rejected: { label: 'Rejected', final: true, transitions: [] },
    cancelled: { label: 'Cancelled', final: true, transitions: [] },
  },
};

const stringArray = (v: any) => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? null : 'Must be an array of text values');

const T = (subject: string, body: string, channels: string[]) => ({ subject, body, channels });
export const NOTIFICATION_TEMPLATES = {
  'complaint.received': T('Complaint {{refNo}} received', 'Hello {{name}}, we received your complaint "{{subject}}" ({{refNo}}). We will respond by {{slaDue}}.', ['inapp', 'email']),
  'complaint.status': T('Complaint {{refNo}}: {{statusLabel}}', 'Hello {{name}}, your complaint {{refNo}} is now "{{statusLabel}}". {{note}}', ['inapp', 'email']),
  'fault.received': T('Fault {{refNo}} reported', 'Hello {{name}}, your fault report {{refNo}} ({{category}}) was received. Target fix time: {{slaDue}}.', ['inapp', 'sms']),
  'fault.status': T('Fault {{refNo}}: {{statusLabel}}', 'Hello {{name}}, your fault {{refNo}} is now "{{statusLabel}}". {{note}}', ['inapp', 'sms']),
  'fault.urgent': T('URGENT fault {{refNo}}', 'Urgent {{category}} fault {{refNo}} reported at {{location}}. Please attend immediately.', ['inapp', 'sms', 'email']),
  'sla.breach': T('Overdue: {{kind}} {{refNo}}', 'The {{kind}} {{refNo}} ({{category}}) passed its target time and is still open.', ['inapp', 'email']),
  'application.submitted': T('Application {{refNo}} received', 'Hello {{name}}, your accommodation application {{refNo}} was received. Status: {{statusLabel}}.', ['inapp', 'email']),
  'application.offered': T('A bed is reserved for you', 'Hello {{name}}, we reserved {{room}} for you. Please accept before {{offerExpiresAt}} or the offer lapses.', ['inapp', 'sms', 'email']),
  'application.status': T('Application {{refNo}}: {{statusLabel}}', 'Hello {{name}}, your application {{refNo}} is now "{{statusLabel}}". {{note}}', ['inapp', 'email']),
  'booking.confirmed': T('Booking {{refNo}} confirmed', 'Hello {{name}}, your booking {{refNo}} is confirmed. Welcome to {{hostel}}.', ['inapp', 'sms', 'email']),
  'invoice.issued': T('Invoice {{number}}', 'Hello {{name}}, invoice {{number}} for {{currency}} {{total}} is ready. First payment of {{currency}} {{firstDue}} is due {{firstDueDate}}.', ['inapp', 'email']),
  'invoice.reminder': T('Payment reminder: {{number}}', 'Hello {{name}}, {{currency}} {{amount}} on invoice {{number}} is due {{dueDate}}.', ['inapp', 'sms']),
  'invoice.overdue': T('Overdue: {{number}}', 'Hello {{name}}, {{currency}} {{amount}} on invoice {{number}} was due {{dueDate}}. A late fee may apply.', ['inapp', 'sms', 'email']),
  'payment.received': T('Payment received {{receiptNo}}', 'Hello {{name}}, we received {{currency}} {{amount}}. Receipt {{receiptNo}}. Thank you.', ['inapp', 'sms', 'email']),
  'payment.failed': T('Payment failed', 'Hello {{name}}, your payment of {{currency}} {{amount}} did not go through. Please try again.', ['inapp', 'sms']),
  'refund.completed': T('Refund processed', 'Hello {{name}}, a refund of {{currency}} {{amount}} was processed for you.', ['inapp', 'sms', 'email']),
  'visitor.arrived': T('Your visitor has arrived', 'Hello {{name}}, {{visitor}} checked in at the gate.', ['inapp', 'sms']),
  'leave.status': T('Leave request {{refNo}}: {{statusLabel}}', 'Hello {{name}}, your leave request {{refNo}} is now "{{statusLabel}}". {{note}}', ['inapp', 'sms']),
  'notice.published': T('{{title}}', '{{body}}', ['inapp', 'email']),
};

/**
 * Every configurable behaviour of the platform is declared here with a safe default.
 * The first migration copies these defaults into the database; administrators then change them
 * through PUT /settings/{key} (globally or per hostel) without redeploying.
 */
export const SETTING_DEFINITIONS: SettingDefinition[] = [
  // ----- features -----
  ...['complaints', 'faults', 'visitors', 'leave', 'reviews'].map<SettingDefinition>((f) => ({
    key: `features.${f}`, group: 'features', type: 'boolean', default: true, scopes: ['global', 'hostel'],
    description: `Enable the ${f} module`,
  })),
  ...['meals', 'laundry', 'utilities'].map<SettingDefinition>((f) => ({
    key: `features.${f}`, group: 'features', type: 'boolean', default: false, scopes: ['global', 'hostel'],
    description: `Enable the ${f} module`,
  })),
  // ----- auth -----
  { key: 'auth.selfRegistration', group: 'auth', type: 'boolean', default: true, scopes: ['global'], description: 'Allow students to register themselves' },
  { key: 'auth.requireApproval', group: 'auth', type: 'boolean', default: false, scopes: ['global'], description: 'New self-registered accounts stay pending until approved' },
  {
    key: 'auth.passwordPolicy', group: 'auth', type: 'json', scopes: ['global'], description: 'Password rules',
    default: { minLength: 8, requireUppercase: true, requireNumber: true, requireSymbol: false },
    validate: (v) => (v && typeof v.minLength === 'number' && v.minLength >= 6 ? null : 'minLength must be a number >= 6'),
  },
  {
    key: 'auth.lockout', group: 'auth', type: 'json', scopes: ['global'], description: 'Account lockout after failed logins',
    default: { maxAttempts: 5, lockMinutes: 15 },
    validate: (v) => (v && v.maxAttempts > 0 && v.lockMinutes > 0 ? null : 'maxAttempts and lockMinutes must be positive'),
  },
  // ----- pricing / billing -----
  { key: 'pricing.currency', group: 'pricing', type: 'string', default: 'MWK', scopes: ['global', 'hostel'], description: 'Currency code shown on prices and invoices' },
  {
    key: 'pricing.rounding', group: 'pricing', type: 'json', scopes: ['global', 'hostel'], description: 'Rounding applied to every price line',
    default: { mode: 'nearest', unit: 1 },
    validate: (v) => (v && ['nearest', 'up', 'down'].includes(v.mode) && v.unit > 0 ? null : 'mode must be nearest|up|down and unit > 0'),
  },
  { key: 'pricing.prorationMethod', group: 'pricing', type: 'string', default: 'daily', scopes: ['global', 'hostel'], description: 'daily | weekly | half_month', validate: (v) => (['daily', 'weekly', 'half_month'].includes(v) ? null : 'Must be daily, weekly or half_month') },
  {
    key: 'billing.instalmentPlans', group: 'pricing', type: 'json', scopes: ['global', 'hostel'], description: 'Named instalment plans (percentages must total 100)',
    default: [
      { code: 'full', label: 'Pay in full', parts: [{ percent: 100, dueInDays: 0 }] },
      { code: '50_30_20', label: '50% / 30% / 20%', parts: [{ percent: 50, dueInDays: 0 }, { percent: 30, dueInDays: 42 }, { percent: 20, dueInDays: 84 }] },
    ],
    validate: (v) => {
      if (!Array.isArray(v)) return 'Must be an array';
      for (const p of v) {
        const sum = (p.parts ?? []).reduce((s: number, x: any) => s + x.percent, 0);
        if (Math.round(sum) !== 100) return `Plan "${p.code}" must total 100%`;
      }
      return null;
    },
  },
  // ----- media -----
  {
    key: 'media.limits', group: 'media', type: 'json', scopes: ['global'], description: 'Upload limits',
    default: {
      maxFileMb: 5,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
      maxPerOwner: { complaint: 5, fault: 5, room: 20, hostel: 30, user: 1, booking: 30, payment: 3 },
    },
    validate: (v) => (v && v.maxFileMb > 0 && Array.isArray(v.allowedMimeTypes) ? null : 'maxFileMb and allowedMimeTypes are required'),
  },
  {
    key: 'media.processing', group: 'media', type: 'json', scopes: ['global'], description: 'Picture processing after upload (EXIF removal, resize, thumbnails)',
    default: { enabled: true, maxDimension: 2000, thumbWidth: 400, quality: 82 },
    validate: (v) => (v && v.maxDimension >= 400 && v.thumbWidth >= 100 && v.quality >= 40 && v.quality <= 100 ? null : 'maxDimension >= 400, thumbWidth >= 100, quality 40-100'),
  },
  // ----- rooms -----
  {
    key: 'rooms.categories', group: 'rooms', type: 'json', scopes: ['global', 'hostel'], description: 'Room categories',
    default: [
      { code: 'single', label: 'Single room', capacity: 1 },
      { code: 'double', label: 'Double room', capacity: 2 },
      { code: 'triple', label: 'Triple room', capacity: 3 },
      { code: 'dormitory', label: 'Dormitory', capacity: 8 },
    ],
    validate: arrayOfObjectsWithCode,
  },
  // ----- custom fields -----
  ...['hostel', 'room', 'complaint', 'fault', 'user', 'package'].map<SettingDefinition>((e) => ({
    key: `customFields.${e}`, group: 'customFields', type: 'json', default: [], scopes: ['global', 'hostel'],
    description: `Extra fields captured on a ${e}: [{ key, label, type: text|number|boolean|select|date, required, options }]`,
    validate: customFieldDefs,
  })),
  // ----- complaints -----
  { key: 'complaints.categories', group: 'complaints', type: 'json', default: COMPLAINT_CATEGORIES, scopes: ['global', 'hostel'], description: 'Complaint categories with default priority, SLA hours and sensitivity', validate: arrayOfObjectsWithCode },
  { key: 'complaints.workflow', group: 'complaints', type: 'json', default: COMPLAINT_WORKFLOW, scopes: ['global', 'hostel'], description: 'Complaint status workflow', validate: caseWorkflow },
  { key: 'complaints.refPrefix', group: 'complaints', type: 'string', default: 'CMP', scopes: ['global'], description: 'Reference number prefix' },
  { key: 'complaints.allowAnonymous', group: 'complaints', type: 'boolean', default: true, scopes: ['global', 'hostel'], description: 'Allow anonymous complaints' },
  // ----- faults -----
  { key: 'faults.categories', group: 'faults', type: 'json', default: FAULT_CATEGORIES, scopes: ['global', 'hostel'], description: 'Fault categories with default priority and SLA hours', validate: arrayOfObjectsWithCode },
  { key: 'faults.workflow', group: 'faults', type: 'json', default: FAULT_WORKFLOW, scopes: ['global', 'hostel'], description: 'Fault ticket status workflow', validate: caseWorkflow },
  { key: 'faults.refPrefix', group: 'faults', type: 'string', default: 'FLT', scopes: ['global'], description: 'Reference number prefix' },

  // ----- access and security -----
  { key: 'access.globalRoles', group: 'access', type: 'json', default: ['super_admin', 'finance_officer'], scopes: ['global'], description: 'Roles that may act on EVERY hostel. Other staff are limited to the hostels assigned to them.', validate: stringArray },
  { key: 'auth.twoFactorRequiredRoles', group: 'auth', type: 'json', default: ['super_admin', 'finance_officer'], scopes: ['global'], description: 'Roles that must enable two-factor authentication (login reports mustSetupTwoFactor)', validate: stringArray },
  { key: 'app.timezone', group: 'app', type: 'string', default: 'Africa/Blantyre', scopes: ['global'], description: 'IANA time zone used for visiting hours, curfews and daily jobs', validate: (v) => { try { new Intl.DateTimeFormat('en', { timeZone: v }); return null; } catch { return 'Unknown time zone'; } } },
  // ----- applications and bookings -----
  { key: 'applications.workflow', group: 'applications', type: 'json', default: APPLICATION_WORKFLOW, scopes: ['global', 'hostel'], description: 'Application status workflow', validate: caseWorkflow },
  { key: 'applications.refPrefix', group: 'applications', type: 'string', default: 'APP', scopes: ['global'], description: 'Application reference prefix' },
  { key: 'applications.offerHours', group: 'applications', type: 'number', default: 48, scopes: ['global', 'hostel'], description: 'Hours a student has to accept an offered bed before it is released', validate: (v) => (v > 0 ? null : 'Must be positive') },
  { key: 'applications.autoWaitlist', group: 'applications', type: 'boolean', default: true, scopes: ['global', 'hostel'], description: 'Put applicants on the waiting list automatically when no bed is free' },
  { key: 'bookings.refPrefix', group: 'bookings', type: 'string', default: 'BKG', scopes: ['global'], description: 'Booking reference prefix' },
  { key: 'bookings.holdHours', group: 'bookings', type: 'number', default: 72, scopes: ['global', 'hostel'], description: 'Hours an accepted booking may stay unpaid before it is cancelled and the bed released', validate: (v) => (v > 0 ? null : 'Must be positive') },
  { key: 'bookings.minPaidPercentToConfirm', group: 'bookings', type: 'number', default: 50, scopes: ['global', 'hostel'], description: 'Percent of the invoice total that must be paid to confirm a booking', validate: (v) => (v >= 0 && v <= 100 ? null : 'Must be 0 to 100') },
  { key: 'bookings.minPaidPercentToCheckIn', group: 'bookings', type: 'number', default: 50, scopes: ['global', 'hostel'], description: 'Percent of the invoice total that must be paid before check-in', validate: (v) => (v >= 0 && v <= 100 ? null : 'Must be 0 to 100') },
  { key: 'bookings.freeCancellationDays', group: 'bookings', type: 'number', default: 14, scopes: ['global', 'hostel'], description: 'Cancelling at least this many days before the start date is free' },
  { key: 'bookings.cancellationFeePercent', group: 'bookings', type: 'number', default: 10, scopes: ['global', 'hostel'], description: 'Percent of the amount paid that is kept when cancelling late', validate: (v) => (v >= 0 && v <= 100 ? null : 'Must be 0 to 100') },
  // ----- billing and payments -----
  { key: 'billing.invoicePrefix', group: 'billing', type: 'string', default: 'INV', scopes: ['global'], description: 'Invoice number prefix' },
  {
    key: 'billing.lateFee', group: 'billing', type: 'json', scopes: ['global', 'hostel'], description: 'Late fee on overdue instalments',
    default: { enabled: true, graceDays: 7, type: 'percent', amount: 5, maxTimes: 1 },
    validate: (v) => (v && typeof v.graceDays === 'number' && ['percent', 'fixed'].includes(v.type) && v.amount >= 0 && v.maxTimes >= 1 ? null : 'Needs graceDays, type (percent|fixed), amount and maxTimes >= 1'),
  },
  {
    key: 'billing.reminders', group: 'billing', type: 'json', scopes: ['global', 'hostel'], description: 'Days before / after the due date when reminders are sent',
    default: { daysBefore: [3], daysAfter: [1, 7, 14] },
    validate: (v) => (v && Array.isArray(v.daysBefore) && Array.isArray(v.daysAfter) ? null : 'Needs daysBefore and daysAfter arrays'),
  },
  { key: 'payments.refPrefix', group: 'payments', type: 'string', default: 'PAY', scopes: ['global'], description: 'Payment reference prefix' },
  { key: 'payments.receiptPrefix', group: 'payments', type: 'string', default: 'RCT', scopes: ['global'], description: 'Receipt number prefix' },
  { key: 'payments.expiryMinutes', group: 'payments', type: 'number', default: 60, scopes: ['global'], description: 'Minutes before an unpaid online payment attempt expires', validate: (v) => (v >= 5 ? null : 'At least 5 minutes') },
  { key: 'payments.minAmount', group: 'payments', type: 'number', default: 1, scopes: ['global'], description: 'Smallest online payment accepted' },
  { key: 'payments.refundApprovalRequired', group: 'payments', type: 'boolean', default: true, scopes: ['global'], description: 'Refunds need a second person to approve (four-eyes)' },
  { key: 'payments.offlineApprovalRequired', group: 'payments', type: 'boolean', default: true, scopes: ['global'], description: 'Cash and bank payments recorded by one person need approval by another' },
  { key: 'payments.offlineMethods', group: 'payments', type: 'json', default: [{ code: 'cash', label: 'Cash' }, { code: 'bank_deposit', label: 'Bank deposit' }, { code: 'cheque', label: 'Cheque' }], scopes: ['global'], description: 'Offline payment methods staff can record', validate: arrayOfObjectsWithCode },
  // ----- visitors, leave -----
  {
    key: 'visitors.rules', group: 'visitors', type: 'json', scopes: ['global', 'hostel'], description: 'Visitor rules',
    default: { maxActivePerResident: 3, visitingHours: { start: '08:00', end: '20:00' }, passValidityHours: 12, overnightAllowed: false },
    validate: (v) => (v && v.visitingHours?.start && v.visitingHours?.end && v.maxActivePerResident > 0 ? null : 'Needs visitingHours {start,end} and maxActivePerResident'),
  },
  { key: 'leave.workflow', group: 'leave', type: 'json', default: LEAVE_WORKFLOW, scopes: ['global', 'hostel'], description: 'Leave request workflow', validate: caseWorkflow },
  { key: 'leave.refPrefix', group: 'leave', type: 'string', default: 'LVE', scopes: ['global'], description: 'Leave reference prefix' },
  {
    key: 'leave.rules', group: 'leave', type: 'json', scopes: ['global', 'hostel'], description: 'Leave rules (blackoutDates: [{ from, to, reason }])',
    default: { maxNights: 14, minNoticeHours: 12, blackoutDates: [] },
    validate: (v) => (v && v.maxNights > 0 && Array.isArray(v.blackoutDates) ? null : 'Needs maxNights and blackoutDates array'),
  },
  // ----- complaints, notices, reviews -----
  { key: 'complaints.autoCloseDays', group: 'complaints', type: 'number', default: 7, scopes: ['global', 'hostel'], description: 'Resolved complaints close automatically after this many days (0 = never)' },
  { key: 'reviews.requireStay', group: 'reviews', type: 'boolean', default: true, scopes: ['global'], description: 'Only students who stayed at a hostel can review it' },
  // ----- notifications -----
  { key: 'notifications.channels', group: 'notifications', type: 'json', default: { email: true, sms: true, inapp: true }, scopes: ['global'], description: 'Turn whole channels on or off', validate: (v) => (v && typeof v.email === 'boolean' && typeof v.sms === 'boolean' && typeof v.inapp === 'boolean' ? null : 'Needs email, sms and inapp booleans') },
  {
    key: 'notifications.templates', group: 'notifications', type: 'json', default: NOTIFICATION_TEMPLATES, scopes: ['global', 'hostel'],
    description: 'Message templates per event: { subject, body, channels }. Use {{placeholders}}.',
    validate: (v) => {
      for (const [event, t] of Object.entries<any>(v ?? {})) {
        if (!t || typeof t.subject !== 'string' || typeof t.body !== 'string' || !Array.isArray(t.channels)) return `Template "${event}" needs subject, body and channels`;
        if (t.channels.some((c: string) => !['inapp', 'email', 'sms'].includes(c))) return `Template "${event}" has an unknown channel`;
      }
      return null;
    },
  },
];

export const SETTING_DEFINITION_MAP: Record<string, SettingDefinition> = Object.fromEntries(
  SETTING_DEFINITIONS.map((d) => [d.key, d]),
);

/** Returns an error message when the value does not suit the definition, else null. */
export function validateSettingValue(def: SettingDefinition, value: any): string | null {
  switch (def.type) {
    case 'boolean': if (typeof value !== 'boolean') return 'Must be true or false'; break;
    case 'number': if (typeof value !== 'number' || Number.isNaN(value)) return 'Must be a number'; break;
    case 'string': if (typeof value !== 'string') return 'Must be a string'; break;
    case 'json': if (value === null || typeof value !== 'object') return 'Must be an object or array'; break;
  }
  return def.validate ? def.validate(value) : null;
}
