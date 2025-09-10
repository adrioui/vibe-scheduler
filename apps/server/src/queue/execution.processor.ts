import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { HttpService } from '@nestjs/axios';
import { Repository } from 'typeorm';
import { Task, TaskStatus } from '../task/task.entity';
import { TaskLog, TaskLogStatus } from '../task/task-log.entity';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';
import Redlock from 'redlock';
import { Redis } from 'ioredis';

interface TaskExecutionJob {
  taskId: string;
}

export class ExecutionProcessor {
  private readonly logger: Logger;
  private readonly redlock: Redlock;

  constructor(
    private readonly taskRepository: Repository<Task>,
    private readonly taskLogRepository: Repository<TaskLog>,
    private readonly httpService: HttpService,
    redisClient: Redis,
    logger?: Logger,
  ) {
    this.logger = logger || new Logger(ExecutionProcessor.name);
    this.redlock = new Redlock([redisClient], {
      driftFactor: 0.01, // time in ms
      retryCount: 10, // don't retry too much
      retryDelay: 200, // time in ms
      retryJitter: 200, // time in ms
    });

    this.redlock.on('clientError', (err) => {
      this.logger.error('A Redlock internal error occurred:', err);
    });
  }

  async process(job: Job<TaskExecutionJob>): Promise<void> {
    const { taskId } = job.data;
    let lock: Redlock.Lock | undefined;
    let taskLog: TaskLog | undefined;

    try {
      // Acquire Redis lock for task:${taskId}
      const resource = `lock:task:${taskId}`;
      const ttl = 60000; // Lock TTL in milliseconds (e.g., 60 seconds)
      lock = await this.redlock.acquire([resource], ttl);
      if (!lock) {
        this.logger.warn(`Could not acquire lock for task ${taskId}. Skipping execution.`);
        return;
      }
      this.logger.debug(`Acquired lock for task ${taskId}`);

      const task = await this.taskRepository.findOne({ where: { id: taskId } });

      if (!task) {
        this.logger.warn(`Task "${taskId}" not found. Skipping execution.`);
        return;
      }

      if (task.status !== TaskStatus.ACTIVE) {
        this.logger.warn(
          `Task "${taskId}" is not active (${task.status}). Skipping execution.`,
        );
        return;
      }

      this.logger.debug(
        `Sending POST request to ${task.webhookUrl} for task "${task.name}" (Job ID: ${job.id}, Attempt: ${job.attemptsMade})`,
      );

      const response = await firstValueFrom(
        this.httpService.post(task.webhookUrl, task.payload, {
          timeout: 5000, // Webhook call timeout
        }),
      );

      taskLog = this.taskLogRepository.create({
        task,
        executionTime: new Date(),
        status: TaskLogStatus.SUCCESS,
        retryCount: job.attemptsMade - 1, // attemptsMade is 1-based
        httpStatus: response.status,
        responseBody: response.data,
        message: `Webhook call successful. Status: ${response.status}`,
      });
      this.logger.log(
        `Task "${task.name}" (ID: ${task.id}) executed successfully.`,
      );
    } catch (error) {
      let errorMessage: string;
      let errorStack: string | undefined;
      let httpStatus: number | undefined;
      let responseBody: any | undefined;

      if (error instanceof AxiosError) {
        errorMessage =
          (error.response?.data as { message?: string })?.message ||
          error.message;
        errorStack = error.stack;
        httpStatus = error.response?.status;
        responseBody = error.response?.data;
      } else if (error instanceof Error) {
        errorMessage = error.message;
        errorStack = error.stack;
      } else {
        errorMessage = String(error);
      }

      this.logger.error(
        `Error executing task "${taskId}" (Job ID: ${job.id}, Attempt: ${job.attemptsMade}): ${errorMessage}`,
        errorStack,
      );

      taskLog = this.taskLogRepository.create({
        task: { id: taskId } as Task, // Cast to Task to satisfy relation
        executionTime: new Date(),
        status: TaskLogStatus.FAILURE,
        retryCount: job.attemptsMade - 1,
        httpStatus,
        responseBody,
        message: `Webhook call failed: ${errorMessage}`,
      });
      throw error; // Re-throw to allow BullMQ retry logic
    } finally {
      if (taskLog) {
        await this.taskLogRepository.save(taskLog);
      }
      if (lock) {
        try {
          await lock.release();
          this.logger.debug(`Released lock for task ${taskId}`);
        } catch (err) {
          this.logger.error(`Error releasing lock for task ${taskId}:`, err);
        }
      }
    }
  }
}
