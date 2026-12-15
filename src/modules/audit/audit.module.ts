import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditInterceptor } from './application/audit.interceptor';
import { AuditLogRepository } from './domain/audit-log.repository';
import { AuditLogDocument, AuditLogSchema } from './infrastructure/audit-log.schema';
import { MongoAuditLogRepository } from './infrastructure/mongo-audit-log.repository';
import { AuditController } from './presentation/audit.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: AuditLogDocument.name, schema: AuditLogSchema }])],
  controllers: [AuditController],
  providers: [AuditInterceptor, { provide: AuditLogRepository, useClass: MongoAuditLogRepository }],
  exports: [AuditInterceptor, AuditLogRepository],
})
export class AuditModule {}
