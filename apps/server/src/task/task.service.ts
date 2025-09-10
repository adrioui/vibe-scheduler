import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { Task, TaskStatus } from './task.entity';
import { TaskLog, TaskLogStatus } from './task-log.entity';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

@Injectable()
export class TaskService {
  private readonly logger = new Logger(TaskService.name);

  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(TaskLog)
    private readonly taskLogRepository: Repository<TaskLog>,
    private schedulerRegistry: SchedulerRegistry,
    private httpService: HttpService,
  ) {
    this.onModuleInit();
  }

  async onModuleInit() {
    // On application start, re-register active cron jobs from the database
    const activeTasks = await this.taskRepository.find({
      where: { status: TaskStatus.ACTIVE },
    });
    for (const task of activeTasks) {
      this._addCronJob(task);
    }
  }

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
    const existingTask = await this.findOne(id);

    // Remove existing cron job if schedule or status changes
    if (
      existingTask.schedule !== updateTaskDto.schedule ||
      existingTask.status !== updateTaskDto.status
    ) {
      this._removeCronJob(id);
    }

    const updatedTask = await this.taskRepository.preload({
      id,
      ...updateTaskDto,
    });

    if (!updatedTask) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    const savedTask = await this.taskRepository.save(updatedTask);

    // Add new cron job if status is active
    if (savedTask.status === TaskStatus.ACTIVE) {
      this._addCronJob(savedTask);
    }
    return savedTask;
  }

  async remove(id: string): Promise<void> {
    const task = await this.findOne(id);
    this._removeCronJob(id); // Always try to remove the cron job

    const result = await this.taskRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }
  }

  async findLogs(taskId: string): Promise<TaskLog[]> {
    const task = await this.taskRepository.findOne({ where: { id: taskId } });
    if (!task) {
      throw new NotFoundException(`Task with ID "${taskId}" not found`);
    }
    return this.taskLogRepository.find({ where: { task } });
  }

  private _addCronJob(task: Task) {
    const jobName = `task-${task.id}`;
    if (this.schedulerRegistry.doesExist('cron', jobName)) {
      this.logger.warn(
        `Cron job "${jobName}" already exists. Removing and re-adding.`,
      );
      this._removeCronJob(task.id);
    }

    const job = new CronJob(task.schedule, async () => {
      this.logger.debug(`Executing task "${task.name}" (ID: ${task.id})`);
      await this._executeTask(task.id);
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

  private async _executeTask(taskId: string) {
    let taskLog: TaskLog | undefined = undefined;
    try {
      const task = await this.taskRepository.findOne({ where: { id: taskId } });
      if (!task || task.status !== TaskStatus.ACTIVE) {
        this.logger.warn(
          `Task "${taskId}" not found or not active. Skipping execution.`,
        );
        return;
      }

      this.logger.debug(
        `Sending POST request to ${task.webhookUrl} for task "${task.name}"`,
      );

      const response = await firstValueFrom(
        this.httpService.post(task.webhookUrl, task.payload),
      );

      taskLog = this.taskLogRepository.create({
        task,
        executionTime: new Date(),
        status: TaskLogStatus.SUCCESS,
        message: `Webhook call successful. Status: ${response.status}`,
      });
      this.logger.log(
        `Task "${task.name}" (ID: ${task.id}) executed successfully.`,
      );
    } catch (error) {
      let errorMessage: string;
      let errorStack: string | undefined;

      if (error instanceof AxiosError) {
        errorMessage =
          (error.response?.data as { message?: string })?.message ||
          error.message;
        errorStack = error.stack;
      } else if (error instanceof Error) {
        errorMessage = error.message;
        errorStack = error.stack;
      } else {
        errorMessage = String(error);
      }

      this.logger.error(
        `Error executing task "${taskId}": ${errorMessage}`,
        errorStack,
      );
      taskLog = this.taskLogRepository.create({
        task: { id: taskId } as Task, // Cast to Task to satisfy relation, actual task might not be found
        executionTime: new Date(),
        status: TaskLogStatus.FAILURE,
        message: `Webhook call failed: ${errorMessage}`,
      });
    } finally {
      if (taskLog) {
        await this.taskLogRepository.save(taskLog);
      }
    }
  }
}
