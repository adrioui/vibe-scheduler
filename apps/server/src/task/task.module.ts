import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';
import { QueueModule } from '../queue/queue.module';
import { TaskService } from './task.service';
import { TaskController } from './task.controller';
import { Task } from './task.entity';
import { TaskLog } from './task-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Task, TaskLog]),
    ScheduleModule.forRoot(),
    HttpModule,
    QueueModule,
  ],
  controllers: [TaskController],
  providers: [TaskService],
  exports: [TaskService],
})
export class TaskModule {}
