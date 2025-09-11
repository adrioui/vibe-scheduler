import { Module } from '@nestjs/common';
import { SchedulerBootstrapService } from './scheduler-bootstrap.service';
import { TaskModule } from '../task/task.module';
import { QueueModule } from '../queue/queue.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from '../task/task.entity';

@Module({
  imports: [TaskModule, QueueModule, TypeOrmModule.forFeature([Task])],
  providers: [SchedulerBootstrapService],
})
export class SchedulerBootstrapModule {}
