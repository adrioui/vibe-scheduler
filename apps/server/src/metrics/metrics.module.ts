import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from '../task/task.entity';
import { TaskLog } from '../task/task-log.entity';
import { MetricsService } from './metrics.service';
import { MetricsController } from './metrics.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Task, TaskLog])],
  providers: [MetricsService],
  controllers: [MetricsController],
})
export class MetricsModule {}