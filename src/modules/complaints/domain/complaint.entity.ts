export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export class ComplaintMessage {
  authorId: string;
  authorRole: 'reporter' | 'staff';
  body: string;
  /** Internal notes are never shown to the person who lodged the complaint. */
  internal: boolean;
  attachmentIds: string[];
  createdAt: Date;
}

export class StatusChange {
  from?: string;
  to: string;
  by: string;
  note?: string;
  at: Date;
}

export class Complaint {
  id: string;
  /** Human friendly reference, e.g. CMP-2026-000123. */
  refNo: string;
  reporterId: string;
  /** When true the reporter's identity is hidden from everyone without complaints:read-identity. */
  anonymous: boolean;
  hostelId: string;
  roomId?: string;
  category: string;
  subject: string;
  description: string;
  priority: Priority;
  status: string;
  /** Copied from the category: sensitive complaints are restricted to complaints:read-sensitive. */
  sensitive: boolean;
  assigneeId?: string;
  slaDueAt?: Date;
  attachmentIds: string[];
  messages: ComplaintMessage[];
  history: StatusChange[];
  rating?: { stars: number; comment?: string; at: Date };
  customFields?: Record<string, any>;
  slaBreachNotifiedAt?: Date;
  resolvedAt?: Date;
  closedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
