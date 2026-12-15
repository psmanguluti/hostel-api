import { AuthUser } from './auth-user';

/**
 * Per-hostel data scope for STAFF. Global users see every hostel; everybody else only the hostels
 * they are assigned to (secure by default: no assignment means no hostel data).
 * Students and parents are limited by ownership checks in the services, not by this scope.
 */
export function canAccessHostel(user: AuthUser, hostelId: string | undefined): boolean {
  if (user.globalScope) return true;
  return !!hostelId && (user.hostelIds ?? []).includes(String(hostelId));
}

/** Mongo filter fragment that restricts a query to the hostels the staff user may see. */
export function hostelScopeFilter(user: AuthUser, field = 'hostelId'): Record<string, any> {
  return user.globalScope ? {} : { [field]: { $in: user.hostelIds ?? [] } };
}
