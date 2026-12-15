import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { redact } from '../../../common/utils/redact';
import { AuditLogRepository } from '../domain/audit-log.repository';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Records who changed what: every mutating request is written to the append-only audit log. */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Audit');
  constructor(private readonly repo: AuditLogRepository) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    if (!MUTATING.has(req.method)) return next.handle();
    const started = Date.now();

    const write = (statusCode: number) => {
      let body: any;
      try {
        const redacted = redact(req.body);
        body = JSON.stringify(redacted ?? {}).length > 4000 ? { truncated: true } : redacted;
      } catch {
        body = undefined;
      }
      this.repo
        .append({
          actorId: req.user?.id,
          actorEmail: req.user?.email,
          method: req.method,
          path: (req.originalUrl ?? req.url).split('?')[0],
          statusCode,
          ip: req.ip,
          userAgent: req.headers?.['user-agent']?.slice(0, 200),
          requestId: req.headers?.['x-request-id'],
          body,
          durationMs: Date.now() - started,
          at: new Date(),
        })
        .catch((e) => this.logger.error(`Failed to write audit log: ${e?.message}`));
    };

    return next.handle().pipe(
      tap({
        next: () => write(context.switchToHttp().getResponse().statusCode),
        error: (err) => write(err?.status ?? 500),
      }),
    );
  }
}
