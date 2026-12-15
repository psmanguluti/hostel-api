import 'reflect-metadata';
import { Logger, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { writeFileSync } from 'fs';
import helmet from 'helmet';
import { randomUUID } from 'crypto';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { MigrationsService } from './database/migrations/migrations.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true }); // rawBody: signed webhooks are verified over the exact bytes
  const config = app.get(ConfigService);
  const isProd = config.get<string>('env') === 'production';

  // ---- security & transport ----
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // pictures are loaded by the web app origin
  app.enableCors({
    origin: config.get<string[]>('cors.origins'),
    credentials: true,
    exposedHeaders: ['x-request-id'],
  });
  app.set('trust proxy', 1); // behind Caddy / Nginx: real client IP for rate limiting and audit
  app.use((req: any, res: any, next: () => void) => {
    req.headers['x-request-id'] = req.headers['x-request-id'] ?? randomUUID();
    res.setHeader('x-request-id', req.headers['x-request-id']);
    next();
  });

  // ---- API shape: /api/v1/... ----
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip unknown properties
      forbidNonWhitelisted: true, // and reject requests that contain them
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter(isProd));
  app.enableShutdownHooks();

  // ---- database migrations run BEFORE the server accepts traffic ----
  await app.get(MigrationsService).runOnStartup();

  // ---- Swagger / OpenAPI ----
  if (config.get<boolean>('swagger.enabled')) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Hostel Management System API')
        .setDescription(
          [
            'REST API for hostels, rooms with pictures, room packages and configurable pricing, applications and bookings, invoices and online payments, complaints and fault reporting, visitors, leave, notices and reports.',
            '',
            '**Authenticate:** POST /api/v1/auth/login, then click "Authorize" and paste the accessToken.',
            '**Pictures:** POST /media/upload-url, upload the file to the returned URL, POST /media/{id}/confirm, then attach the id.',
            '**Paying:** POST /payments/initiate, send the payer to checkoutUrl; with PAYMENT_PROVIDER=mock complete it with POST /payments/mock/{reference}/complete.',
            '**Configuration:** most behaviour is a setting. See the Settings section and GET /settings/definitions.',
          ].join('\n'),
        )
        .setVersion('1.0')
        .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
        .addTag('Auth').addTag('Hostels').addTag('Rooms').addTag('Media').addTag('Packages').addTag('Pricing')
        .addTag('Applications').addTag('Bookings').addTag('Invoices').addTag('Payments')
        .addTag('Complaints').addTag('Faults').addTag('Visitors').addTag('Leave').addTag('Notices').addTag('Reviews')
        .addTag('Notifications').addTag('Reports').addTag('Users').addTag('Roles').addTag('Settings').addTag('Audit').addTag('Health')
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document, {
      jsonDocumentUrl: 'api/docs-json',
      swaggerOptions: { persistAuthorization: true, tagsSorter: 'alpha', operationsSorter: 'alpha' },
    });
    const exportPath = config.get<string>('swagger.exportPath');
    if (exportPath) {
      writeFileSync(exportPath, JSON.stringify(document, null, 2));
      logger.log(`OpenAPI document written to ${exportPath}`);
    }
    logger.log(`Swagger UI: ${config.get<string>('publicUrl')}/api/docs`);
  }

  const port = config.get<number>('port');
  await app.listen(port, '0.0.0.0');
  logger.log(`API listening on port ${port} (${config.get<string>('env')})`);
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start', err);
  process.exit(1);
});
