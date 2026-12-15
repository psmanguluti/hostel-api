export type FaultPriority = 'low' | 'medium' | 'high' | 'urgent';

export class WorkLogEntry {
  by: string;
  note: string;
  minutes?: number;
  materials?: string[];
  cost?: number;
  at: Date;
}

export class FaultStatusChange {
  from?: string;
  to: string;
  by: string;
  note?: string;
  at: Date;
}

export class FaultTicket {
  id: string;
  refNo: string;
  reporterId: string;
  hostelId: string;
  roomId?: string;
  /** Free text for common areas, e.g. "Block B ground floor corridor". */
  location?: string;
  category: string;
  description: string;
  priority: FaultPriority;
  status: string;
  assigneeId?: string;
  slaDueAt?: Date;
  attachmentIds: string[];
  workLog: WorkLogEntry[];
  history: FaultStatusChange[];
  /** Total repair cost recorded by technicians. */
  cost: number;
  customFields?: Record<string, any>;
  slaBreachNotifiedAt?: Date;
  completedAt?: Date;
  closedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
