/** Catalogue of every permission the API understands. Roles are made of these strings. */
export const PERMISSIONS = {
  USERS_READ: 'users:read',
  USERS_WRITE: 'users:write',
  ROLES_READ: 'roles:read',
  ROLES_WRITE: 'roles:write',
  SETTINGS_READ: 'settings:read',
  SETTINGS_WRITE: 'settings:write',
  HOSTELS_WRITE: 'hostels:write',
  ROOMS_WRITE: 'rooms:write',
  MEDIA_UPLOAD: 'media:upload',
  MEDIA_READ_ANY: 'media:read-any',
  MEDIA_DELETE: 'media:delete',
  PACKAGES_WRITE: 'packages:write',
  PRICING_WRITE: 'pricing:write',
  PRICING_SIMULATE: 'pricing:simulate',
  COMPLAINTS_CREATE: 'complaints:create',
  COMPLAINTS_READ_ALL: 'complaints:read-all',
  COMPLAINTS_MANAGE: 'complaints:manage',
  COMPLAINTS_READ_SENSITIVE: 'complaints:read-sensitive',
  COMPLAINTS_READ_IDENTITY: 'complaints:read-identity',
  FAULTS_CREATE: 'faults:create',
  FAULTS_READ_ALL: 'faults:read-all',
  FAULTS_MANAGE: 'faults:manage',
  AUDIT_READ: 'audit:read',
  BOOKINGS_CREATE: 'bookings:create',
  BOOKINGS_READ_ALL: 'bookings:read-all',
  BOOKINGS_MANAGE: 'bookings:manage',
  INVOICES_READ_ALL: 'invoices:read-all',
  INVOICES_WRITE: 'invoices:write',
  PAYMENTS_READ_ALL: 'payments:read-all',
  PAYMENTS_RECORD: 'payments:record',
  PAYMENTS_APPROVE: 'payments:approve',
  PAYMENTS_REFUND: 'payments:refund',
  PAYMENTS_RECONCILE: 'payments:reconcile',
  VISITORS_CREATE: 'visitors:create',
  VISITORS_MANAGE: 'visitors:manage',
  LEAVE_CREATE: 'leave:create',
  LEAVE_READ_ALL: 'leave:read-all',
  LEAVE_MANAGE: 'leave:manage',
  NOTICES_WRITE: 'notices:write',
  REVIEWS_CREATE: 'reviews:create',
  REVIEWS_MODERATE: 'reviews:moderate',
  REPORTS_READ: 'reports:read',
} as const;

export const ALL_PERMISSIONS: string[] = Object.values(PERMISSIONS);

/**
 * Wildcard aware check. Granted may contain: '*' (everything), 'resource:*' or exact permissions.
 */
export function hasPermission(granted: string[] | undefined, required: string): boolean {
  if (!granted || granted.length === 0) return false;
  if (granted.includes('*') || granted.includes(required)) return true;
  const resource = required.split(':')[0];
  return granted.includes(`${resource}:*`);
}

export function hasAllPermissions(granted: string[] | undefined, required: string[]): boolean {
  return required.every((p) => hasPermission(granted, p));
}
