export type UserStatus = 'active' | 'pending' | 'suspended' | 'archived';

export class User {
  id: string;
  email: string;
  phone?: string;
  fullName: string;
  passwordHash: string;
  /** Role names, e.g. ["student"]. */
  roles: string[];
  status: UserStatus;
  studentNo?: string;
  gender?: 'male' | 'female' | 'other';
  nationality?: string;
  programme?: string;
  level?: number;
  profilePhotoId?: string;
  customFields?: Record<string, any>;
  failedLogins: number;
  lockedUntil?: Date;
  lastLoginAt?: Date;
  mustChangePassword?: boolean;
  /** Hostels a staff member is assigned to (see common/auth/scope.ts). */
  hostelIds?: string[];
  twoFactorEnabled?: boolean;
  /** AES-256-GCM encrypted TOTP secret. */
  twoFactorSecretEnc?: string;
  twoFactorPendingEnc?: string;
  twoFactorLastStep?: number;
  /** SHA-256 hashes of unused recovery codes. */
  recoveryCodeHashes?: string[];
  notificationPrefs?: { email?: boolean; sms?: boolean; inapp?: boolean };
  createdAt?: Date;
  updatedAt?: Date;
}
