import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CounterDocument, CounterSchema } from './counter.schema';
import { CounterService } from './counter.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: CounterDocument.name, schema: CounterSchema }])],
  providers: [CounterService],
  exports: [CounterService],
})
export class CountersModule {}
