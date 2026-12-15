/** The authenticated principal attached to every request by JwtAuthGuard. */
export interface AuthUser {
  id: string;
  email: string;
  roles: string[];
  permissions: string[];
  /** Hostels this staff member is assigned to. */
  hostelIds: string[];
  /** true = may act on every hostel (e.g. super admin); false = only on hostelIds. */
  globalScope: boolean;
}
