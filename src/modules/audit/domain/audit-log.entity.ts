export class AuditLog {
  id: string;
  actorId?: string;
  actorEmail?: string;
  method: string;
  path: string;
  statusCode: number;
  ip?: string;
  userAgent?: string;
  requestId?: string;
  /** Request body with secrets redacted and size capped. */
  body?: any;
  durationMs: number;
  at: Date;
}
