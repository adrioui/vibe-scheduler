import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TaskService } from './task.service';
import { TaskController } from './task.controller';
import { Task } from './task.entity';
import { TaskLog } from './task-log.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Task, TaskLog])],
  controllers: [TaskController],
  providers: [TaskService],
})
export class TaskModule {}