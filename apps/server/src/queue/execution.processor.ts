import { Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Job } from 'bullmq';
import { HttpService } from '@nestjs/axios';
import { Repository } from 'typeorm';
import { Task, TaskStatus } from '../task/task.entity';
import { TaskLog, TaskLogStatus } from '../task/task-log.entity';
import { TaskFailedPermanentlyEvent } from '../events/task-failed-permanently.event';
import { BackoffService } from './backoff.service';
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
    private readonly backoffService: BackoffService,
    redisClient: Redis,
    private readonly eventEmitter: EventEmitter2,
    logger?: Logger,
  ) {
    this.logger = logger || new Logger(ExecutionProcessor.name);
    this.redlock = new Redlock([redisClient], {
      driftFactor: 0.01,
      retryCount: 3,
      retryDelay: 200,
      retryJitter: 200,
    });

    this.redlock.on('clientError', (err) => {
      this.logger.error('Redlock internal error:', err);
    });
  }

  /**
   * Mask webhook URL for security in logs and messages
   * Shows protocol + domain + last 4 characters: https://discord.com/...hijk
   */
  private maskWebhookUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      const origin = urlObj.origin;
      const pathname = urlObj.pathname;
      
      if (pathname.length <= 8) {
        // Short paths, just show domain
        return `${origin}/...`;
      }
      
      // Show last 4 characters of the path
      const lastChars = pathname.slice(-4);
      return `${origin}/...${lastChars}`;
    } catch (error) {
      // Fallback for invalid URLs
      if (url.length <= 8) {
        return url;
      }
      return `...${url.slice(-4)}`;
    }
  }

  async process(job: Job<TaskExecutionJob>): Promise<void> {
    const { taskId } = job.data;
    let lock: Redlock.Lock | undefined;
    let taskLog: TaskLog | undefined;

    try {
      // Acquire Redis lock to prevent concurrent executions of the same task
      const resource = `lock:task:${taskId}`;
      const ttl = 60000; // 60 seconds lock TTL

      try {
        lock = await this.redlock.acquire([resource], ttl);
        this.logger.debug(`Acquired lock for task ${taskId}`);
      } catch (error) {
        this.logger.warn(
          `Could not acquire lock for task ${taskId}. Another execution might be in progress.`,
        );
        return; // Skip this execution
      }

      // Fetch task from database
      const task = await this.taskRepository.findOne({ where: { id: taskId } });

      if (!task) {
        this.logger.warn(`Task "${taskId}" not found. Skipping execution.`);
        return;
      }

      if (task.status !== TaskStatus.ACTIVE) {
        this.logger.warn(
          `Task "${taskId}" is not active (status: ${task.status}). Skipping execution.`,
        );
        return;
      }

      // BullMQ attemptsMade is 1-based (starts at 1)
      const currentAttempt = job.attemptsMade - 1; // Convert to 0-based for logging consistency
      const totalAllowedAttempts = task.maxRetry + 1;
      const isLastAttempt = job.attemptsMade >= totalAllowedAttempts;

      this.logger.debug(
        `Executing task "${task.name}" (ID: ${taskId}) - Attempt ${job.attemptsMade}/${totalAllowedAttempts} (isLastAttempt: ${isLastAttempt})`,
      );

      // Make the Discord webhook call with response timing
      const startTime = performance.now();
      const response = await firstValueFrom(
        this.httpService.post(task.webhookUrl, task.payload, {
          timeout: 10000, // 10 second timeout
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Discord-Task-Scheduler/1.0',
          },
        }),
      );
      const endTime = performance.now();
      const responseTimeMs = Math.round(endTime - startTime);

      // Success: Create success log
      const maskedUrl = this.maskWebhookUrl(task.webhookUrl);
      taskLog = this.taskLogRepository.create({
        task,
        executionTime: new Date(),
        status: TaskLogStatus.SUCCESS,
        retryCount: currentAttempt,
        httpStatus: response.status,
        responseTimeMs,
        responseBody: response.data,
        payloadSnapshot: task.payload,
        message: `Webhook call to ${maskedUrl} successful. HTTP ${response.status}`,
      });

      this.logger.log(
        `Task "${task.name}" (ID: ${taskId}) executed successfully on attempt ${job.attemptsMade}.`,
      );
    } catch (error) {
      const task = await this.taskRepository.findOne({ where: { id: taskId } });
      if (!task) {
        this.logger.error(`Task ${taskId} not found during error handling`);
        throw error;
      }
      
      const totalAllowedAttempts = task.maxRetry + 1;
      // BullMQ attemptsMade is 1-based, but appears 0-based in logs
      const currentAttempt = job.attemptsMade - 1; // Convert to 0-based for database
      // If attemptsMade is 0-based: last attempt when attemptsMade equals maxRetry
      const isLastAttempt = job.attemptsMade >= task.maxRetry;
      
      this.logger.error(
        `🔍 RETRY DEBUG: job.attemptsMade=${job.attemptsMade}, maxRetry=${task.maxRetry}, totalAllowedAttempts=${totalAllowedAttempts}, isLastAttempt=${isLastAttempt}`,
      );

      let errorMessage: string;
      let httpStatus: number | null = null;
      let responseBody: any = undefined;
      let retryAfterHeader: string | undefined;

      // Parse different error types
      if (error instanceof AxiosError) {
        errorMessage = error.response?.data?.message || error.message;
        httpStatus = error.response?.status || null;
        responseBody = error.response?.data;
        retryAfterHeader = error.response?.headers?.['retry-after'];

        this.logger.error(
          `HTTP Error executing task "${taskId}" (Attempt ${job.attemptsMade}): ` +
            `Status ${httpStatus}, Message: ${errorMessage}`,
        );
      } else if (error instanceof Error) {
        errorMessage = error.message;
        this.logger.error(
          `Error executing task "${taskId}" (Attempt ${job.attemptsMade}): ${errorMessage}`,
          error.stack,
        );
      } else {
        errorMessage = String(error);
        this.logger.error(
          `Unknown error executing task "${taskId}": ${errorMessage}`,
        );
      }

      // Determine if we should retry using BackoffService
      const shouldRetry = this.backoffService.shouldRetry(httpStatus, currentAttempt, task.maxRetry);
      const maskedUrl = this.maskWebhookUrl(task.webhookUrl);
      
      let logMessage: string;
      if (!shouldRetry) {
        if (currentAttempt >= task.maxRetry) {
          logMessage = `Task permanently failed after ${task.maxRetry} retries. Final error: ${errorMessage}`;
        } else {
          logMessage = `Permanent failure (non-retryable error): ${errorMessage}`;
        }
      } else {
        const nextDelay = this.backoffService.getNextRetryDelay(currentAttempt, retryAfterHeader);
        logMessage = httpStatus === 429 
          ? `Rate limited by ${maskedUrl}. Will retry in ${Math.round(nextDelay / 1000)}s. Error: ${errorMessage}`
          : `Request to ${maskedUrl} failed. Will retry in ${Math.round(nextDelay / 1000)}s. Error: ${errorMessage}`;
      }

      // Create failure log (only if we have a valid task)
      if (task) {
        const failureLogData = {
          task,
          executionTime: new Date(),
          status: TaskLogStatus.FAILURE,
          retryCount: currentAttempt,
          httpStatus,
          responseTimeMs: null, // No response time on failure
          responseBody,
          payloadSnapshot: task.payload,
          message: logMessage,
        };
        taskLog = this.taskLogRepository.create(failureLogData);
      }

      // Handle permanent failure (either max retries exceeded or non-retryable error)
      if (!shouldRetry && task) {
        this.logger.error(
          `Task "${task.name}" (ID: ${taskId}) failed permanently. Reason: ${
            currentAttempt >= task.maxRetry ? 'Max retries exceeded' : 'Non-retryable error'
          }`,
        );

        // Emit permanent failure event
        this.eventEmitter.emit(
          'task.failed.permanently',
          new TaskFailedPermanentlyEvent(task.id, task.name, task.maxRetry),
        );

        // Don't re-throw to prevent further BullMQ retries
        return;
      }

      // Re-throw error to trigger BullMQ retry mechanism (only if shouldRetry is true)
      if (shouldRetry) {
        throw error;
      }
    } finally {
      // Save task log if created
      if (taskLog) {
        try {
          await this.taskLogRepository.save(taskLog);
        } catch (logError) {
          this.logger.error(
            `Failed to save task log for task ${taskId}:`,
            logError,
          );
        }
      }

      // Release Redis lock
      if (lock) {
        try {
          await lock.release();
          this.logger.debug(`Released lock for task ${taskId}`);
        } catch (lockError) {
          this.logger.error(
            `Error releasing lock for task ${taskId}:`,
            lockError,
          );
        }
      }
    }
  }
}
