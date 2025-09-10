import { Module } from '@nestjs/common';
import { SchedulerBootstrapService } from './scheduler-bootstrap.service';
import { TaskModule } from '../task/task.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from '../task/task.entity';

@Module({
  imports: [TaskModule, TypeOrmModule.forFeature([Task])],
  providers: [SchedulerBootstrapService],
})
export class SchedulerBootstrapModule {}
