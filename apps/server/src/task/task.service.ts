import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { Task, TaskStatus } from './task.entity';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { QueueService } from '../queue/queue.service';

@Injectable()
export class TaskService {
  private readonly logger = new Logger(TaskService.name);

  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    private schedulerRegistry: SchedulerRegistry,
    private queueService: QueueService,
  ) {}

  async create(createTaskDto: CreateTaskDto): Promise<Task> {
    const task = this.taskRepository.create(createTaskDto);
    const savedTask = await this.taskRepository.save(task);

    if (savedTask.status === TaskStatus.ACTIVE) {
      this._addCronJob(savedTask);
    }
    return savedTask;
  }

  findAll(): Promise<Task[]> {
    return this.taskRepository.find();
  }

  async findOne(id: string): Promise<Task> {
    const task = await this.taskRepository.findOne({ where: { id } });
    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }
    return task;
  }

  async update(id: string, updateTaskDto: UpdateTaskDto): Promise<Task> {
    const existingTask = await this.taskRepository.findOne({ where: { id } });
    if (!existingTask) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    const task = await this.taskRepository.preload({
      id,
      ...updateTaskDto,
    });
    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // If schedule or status changes, update cron job
    if (existingTask.schedule !== task.schedule || existingTask.status !== task.status) {
      // Delete existing cron job if it exists
      if (this.schedulerRegistry.doesExist('cron', existingTask.id)) {
        this.schedulerRegistry.deleteCronJob(existingTask.id);
      }

      // Add new cron job if task is active
      if (task.status === TaskStatus.ACTIVE) {
        const job = new CronJob(task.schedule, async () => { // Made async
          this.logger.debug(`Enqueuing task "${task.name}" (ID: ${task.id}) from update method`);
          try {
            await this.queueService.enqueueExecution(task.id, task.maxRetry); // Await the call
          } catch (error) {
            this.logger.error(`Failed to enqueue task ${task.id} from update method: ${error.message}`);
          }
        });
        this.schedulerRegistry.addCronJob(task.id, job);
        job.start();
      }
    }

    return this.taskRepository.save(task);
  }

  async remove(id: string): Promise<void> {
    const result = await this.taskRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }
    // Delete cron job if it exists
    if (this.schedulerRegistry.doesExist('cron', id)) {
      this.schedulerRegistry.deleteCronJob(id);
    }
  }

  private _addCronJob(task: Task) {
    const jobName = `task-${task.id}`;
    if (this.schedulerRegistry.doesExist('cron', jobName)) {
      this.logger.warn(
        `Cron job "${jobName}" already exists. Removing and re-adding.`,
      );
      this._removeCronJob(task.id);
    }

    const job = new CronJob(task.schedule, async () => { // Made async
      this.logger.debug(`Enqueuing task "${task.name}" (ID: ${task.id})`);
      try {
        await this.queueService.enqueueExecution(task.id, task.maxRetry); // Await the call
      } catch (error) {
        this.logger.error(`Failed to enqueue task ${task.id}: ${error.message}`);
      }
    });

    this.schedulerRegistry.addCronJob(jobName, job);
    job.start();
    this.logger.log(
      `Task "${task.name}" (ID: ${task.id}) scheduled with cron: ${task.schedule}`,
    );
  }

  private _removeCronJob(taskId: string) {
    const jobName = `task-${taskId}`;
    if (this.schedulerRegistry.doesExist('cron', jobName)) {
      this.schedulerRegistry.deleteCronJob(jobName);
      this.logger.log(`Cron job "${jobName}" removed.`);
    } else {
      this.logger.warn(`Cron job "${jobName}" not found, cannot remove.`);
    }
  }
}

