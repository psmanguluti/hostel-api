import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { ReportsService } from './application/reports.service';
import { ReportsRepository } from './infrastructure/reports.repository';
import { ReportsController } from './presentation/reports.controller';

@Module({
  imports: [UsersModule],
  controllers: [ReportsController],
  providers: [ReportsService, ReportsRepository],
  exports: [ReportsService],
})
export class ReportsModule {}
