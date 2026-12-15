import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

/** Consistent error body for every failure: { statusCode, error, message, path, timestamp, requestId }. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');
  constructor(private readonly isProduction: boolean) {}

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    const req = ctx.getRequest();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as any;
      message = typeof body === 'string' ? body : (body.message ?? exception.message);
      error = typeof body === 'object' && body.error ? body.error : exception.name;
      code = typeof body === 'object' ? body.code : undefined;
    } else if (exception?.code === 11000) {
      status = HttpStatus.CONFLICT;
      error = 'Conflict';
      message = `Duplicate value for: ${Object.keys(exception.keyPattern ?? {}).join(', ') || 'unique field'}`;
    } else if (exception?.name === 'CastError') {
      status = HttpStatus.BAD_REQUEST;
      error = 'Bad Request';
      message = `Invalid value for ${exception.path}`;
    } else if (exception?.name === 'ValidationError' && exception.errors) {
      status = HttpStatus.BAD_REQUEST;
      error = 'Bad Request';
      message = Object.values<any>(exception.errors).map((e) => e.message);
    }

    if (status >= 500) {
      this.logger.error(
        `${req.method} ${req.url} -> ${status}: ${exception?.message}`,
        exception?.stack,
      );
      if (this.isProduction) message = 'Internal server error';
    }

    res.status(status).json({
      statusCode: status,
      error,
      message,
      code,
      path: req.url,
      timestamp: new Date().toISOString(),
      requestId: req.headers?.['x-request-id'],
    });
  }
}
