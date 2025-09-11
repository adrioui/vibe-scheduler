import {
  Injectable,
  NotFoundException,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { Task, TaskStatus } from './task.entity';
import { TaskLog } from './task-log.entity';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { QueueService } from '../queue/queue.service';
import { OnEvent } from '@nestjs/event-emitter';
import { TaskFailedPermanentlyEvent } from '../events/task-failed-permanently.event';


@Injectable()
export class TaskService {
  private readonly logger = new Logger(TaskService.name);

  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(TaskLog)
    private readonly taskLogRepository: Repository<TaskLog>,
    private schedulerRegistry: SchedulerRegistry,
    private queueService: QueueService,
  ) {}

  async create(createTaskDto: CreateTaskDto): Promise<Task> {
    // Validate cron expression if task is active
    if (createTaskDto.status === TaskStatus.ACTIVE && createTaskDto.schedule) {
      this._validateCronExpression(createTaskDto.schedule);
    }

    const task = this.taskRepository.create(createTaskDto);
    const savedTask = await this.taskRepository.save(task);

    if (savedTask.status === TaskStatus.ACTIVE) {
      this._addCronJob(savedTask);
    }
    return savedTask;
  }

  findAll(status?: TaskStatus): Promise<Task[]> {
    if (status) {
      return this.taskRepository.find({ where: { status } });
    }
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

    // Validate cron expression if task is becoming active or schedule is changing
    if (task.status === TaskStatus.ACTIVE && task.schedule) {
      this._validateCronExpression(task.schedule);
    }

    // If schedule or status changes, update cron job
    if (
      existingTask.schedule !== task.schedule ||
      existingTask.status !== task.status
    ) {
      // Delete existing cron job if it exists
      this._removeCronJob(existingTask.id);

      // Add new cron job if task is active
      if (task.status === TaskStatus.ACTIVE) {
        this._addCronJob(task);
      }
    }

    return this.taskRepository.save(task);
  }

  async remove(id: string): Promise<void> {
    const task = await this.findOne(id);

    // First delete logs explicitly
    await this.taskLogRepository.delete({ task: { id } });

    // Then delete the task
    const result = await this.taskRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // Clean up cron job
    this._removeCronJob(id);
  }

  async getLogs(taskId: string): Promise<TaskLog[]> {
    // Verify task exists
    await this.findOne(taskId);
    
    return this.taskLogRepository.find({ 
      where: { task: { id: taskId } },
      order: { createdAt: 'DESC' }
    });
  }

  private _validateCronExpression(cronExpression: string): void {
    if (!cronExpression || cronExpression.trim() === '') {
      throw new BadRequestException('Cron expression cannot be empty');
    }

    const parts = cronExpression.trim().split(/\s+/);

    // Check if it has the correct number of fields (5 or 6)
    if (parts.length !== 5 && parts.length !== 6) {
      throw new BadRequestException(
        `Invalid cron expression: "${cronExpression}". Expected 5 or 6 fields, got ${parts.length}. ` +
          `Format: "minute hour day-of-month month day-of-week" or "second minute hour day-of-month month day-of-week"`,
      );
    }

    // Test the cron expression by trying to create a CronJob
    try {
      new CronJob(cronExpression, () => {});
    } catch (error) {
      throw new BadRequestException(
        `Invalid cron expression: "${cronExpression}". ${error.message}`,
      );
    }
  }

  private _addCronJob(task: Task) {
    // Use consistent job naming: task-{taskId}
    const jobName = `task-${task.id}`;

    // Remove existing job if it exists
    if (this.schedulerRegistry.doesExist('cron', jobName)) {
      this.logger.warn(
        `Cron job "${jobName}" already exists. Removing and re-adding.`,
      );
      this.schedulerRegistry.deleteCronJob(jobName);
    }

    // Validate cron expression before creating job
    this._validateCronExpression(task.schedule);

    try {
      const job = new CronJob(task.schedule, async () => {
        this.logger.debug(
          `🕐 Cron triggered for task "${task.name}" (ID: ${task.id})`,
        );
        
        // Re-fetch task to check current status before enqueuing
        const currentTask = await this.taskRepository.findOne({ where: { id: task.id } });
        if (!currentTask) {
          this.logger.warn(`Task "${task.id}" no longer exists. Removing cron job.`);
          this._removeCronJob(task.id);
          return;
        }
        
        if (currentTask.status !== TaskStatus.ACTIVE) {
          this.logger.warn(`Task "${task.name}" (ID: ${task.id}) is no longer active (status: ${currentTask.status}). Removing cron job.`);
          this._removeCronJob(task.id);
          return;
        }
        
        try {
          const queueResult = await this.queueService.enqueueExecution(
            task.id,
            task.maxRetry,
          );
          if (queueResult) {
            this.logger.log(
              `✅ Successfully enqueued task "${task.name}" (ID: ${task.id}) - Job ID: ${queueResult.id}`,
            );
          } else {
            this.logger.debug(
              `⏭️  Skipped enqueuing task "${task.name}" (ID: ${task.id}) - already in progress`,
            );
          }
        } catch (error) {
          this.logger.error(
            `❌ Failed to enqueue task ${task.id}: ${error.message}`,
            error.stack,
          );
        }
      });

      this.schedulerRegistry.addCronJob(jobName, job);
      job.start();
      this.logger.log(
        `Task "${task.name}" (ID: ${task.id}) scheduled with cron: ${task.schedule}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to create cron job for task ${task.id}: ${error.message}`,
        error.stack,
      );
      throw new BadRequestException(
        `Invalid cron expression: ${task.schedule}. ${error.message}`,
      );
    }
  }

  private _removeCronJob(taskId: string) {
    const jobName = `task-${taskId}`;
    if (this.schedulerRegistry.doesExist('cron', jobName)) {
      this.schedulerRegistry.deleteCronJob(jobName);
      this.logger.log(`Cron job "${jobName}" removed.`);
    } else {
      this.logger.debug(`Cron job "${jobName}" not found, nothing to remove.`);
    }
  }

  @OnEvent('task.failed.permanently')
  async handleTaskFailedPermanently(event: TaskFailedPermanentlyEvent) {
    this.logger.error(
      `🚨 PERMANENT FAILURE EVENT RECEIVED: Task "${event.taskName}" (${event.taskId}) failed permanently after ${event.maxRetry} retries. Deactivating task and removing cron job.`,
    );

    try {
      // Remove the cron job first to stop new executions
      this.logger.warn(`🛑 Removing cron job for permanently failed task ${event.taskId}`);
      this._removeCronJob(event.taskId);

      // Update task status to failed and set to inactive
      this.logger.warn(`🛑 Setting task ${event.taskId} status to FAILED`);
      const result = await this.taskRepository.update(event.taskId, {
        status: TaskStatus.FAILED,
      });

      this.logger.error(
        `✅ PERMANENT FAILURE HANDLED: Task ${event.taskId} status updated to FAILED (affected rows: ${result.affected}) and cron job removed`,
      );
    } catch (error) {
      this.logger.error(
        `❌ Failed to handle permanent failure for task ${event.taskId}: ${error.message}`,
        error.stack,
      );
    }
  }

  // Public methods for external services (like bootstrap)
  public addCronJobForExistingTask(task: Task): void {
    if (task.status === TaskStatus.ACTIVE) {
      this._addCronJob(task);
    }
  }

  public removeCronJobForTask(taskId: string): void {
    this._removeCronJob(taskId);
  }

  public calculateNextRunAt(cronExpression: string): Date {
    try {
      // Validate the cron expression first
      this._validateCronExpression(cronExpression);
      
      // Create a temporary CronJob to get the next fire time
      const cronJob = new CronJob(cronExpression, () => {}, null, false, 'UTC');
      const nextDateTime = cronJob.nextDate();
      
      // Convert luxon DateTime to JavaScript Date
      return nextDateTime.toJSDate();
    } catch (error) {
      throw new BadRequestException(
        `Invalid cron expression: "${cronExpression}". ${error.message}`
      );
    }
  }
}
