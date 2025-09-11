import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
  Inject,
} from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { TASK_EXECUTION_QUEUE } from './constants';
import { ConfigService } from '@nestjs/config';
import { ExecutionProcessor } from './execution.processor';
import { BackoffService } from './backoff.service';
import { Repository } from 'typeorm';
import { Task } from '../task/task.entity';
import { TaskLog } from '../task/task-log.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import { Redis } from 'ioredis';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface TaskExecutionJob {
  taskId: string;
}

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private taskExecutionQueue: Queue<TaskExecutionJob>;
  private taskExecutionWorker: Worker<TaskExecutionJob>;
  private readonly connection: { host: string; port: number };

  constructor(
    private configService: ConfigService,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(TaskLog)
    private readonly taskLogRepository: Repository<TaskLog>,
    private readonly httpService: HttpService,
    private readonly backoffService: BackoffService,
    @Inject('REDIS_CLIENT') private readonly redisClient: Redis,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.connection = {
      host: this.configService.get<string>('REDIS_HOST') || 'localhost',
      port: this.configService.get<number>('REDIS_PORT') || 6379,
    };

    this.initializeQueue();
    this.initializeWorker();
  }

  private initializeQueue(): void {
    this.taskExecutionQueue = new Queue<TaskExecutionJob>(
      TASK_EXECUTION_QUEUE,
      {
        connection: this.connection,
        defaultJobOptions: {
          removeOnComplete: 10, // Keep last 10 completed jobs
          removeOnFail: 50, // Keep last 50 failed jobs for debugging
        },
      },
    );

    // Queue event listeners
    this.taskExecutionQueue.on('error', (error) => {
      this.logger.error(`Queue error: ${error.message}`, error.stack);
    });
  }

  private initializeWorker(): void {
    const processor = new ExecutionProcessor(
      this.taskRepository,
      this.taskLogRepository,
      this.httpService,
      this.backoffService,
      this.redisClient,
      this.eventEmitter,
      this.logger,
    );

    this.taskExecutionWorker = new Worker<TaskExecutionJob>(
      TASK_EXECUTION_QUEUE,
      async (job: Job<TaskExecutionJob>) => {
        return processor.process(job);
      },
      {
        connection: this.connection,
        concurrency: 5, // Process up to 5 tasks concurrently
        limiter: {
          max: 100, // Max 100 jobs
          duration: 60000, // per minute
        },
      },
    );

    // Worker event listeners
    this.taskExecutionWorker.on('completed', (job) => {
      this.logger.debug(
        `Job ${job.id} (Task: ${job.data.taskId}) completed successfully.`,
      );
    });

    this.taskExecutionWorker.on('failed', (job, error) => {
      if (job) {
        this.logger.error(
          `Job ${job.id} (Task: ${job.data.taskId}) failed: ${error.message}`,
          error.stack,
        );
      } else {
        this.logger.error(`Unknown job failed: ${error.message}`, error.stack);
      }
    });

    this.taskExecutionWorker.on('error', (error) => {
      this.logger.error(`Worker error: ${error.message}`, error.stack);
    });

    this.taskExecutionWorker.on('stalled', (jobId) => {
      this.logger.warn(`Job ${jobId} stalled and will be retried.`);
    });
  }

  async onModuleInit() {
    this.logger.log(
      'QueueService initialized. Connected to Redis at ' +
        `${this.connection.host}:${this.connection.port}`,
    );

    // Test Redis connection
    try {
      await this.redisClient.ping();
      this.logger.log('Redis connection test successful.');
    } catch (error) {
      this.logger.error('Redis connection test failed:', error);
    }
  }

  async onModuleDestroy() {
    this.logger.log('QueueService shutting down...');

    try {
      // Gracefully close worker first
      await this.taskExecutionWorker.close();
      this.logger.log('Task execution worker closed.');

      // Then close the queue
      await this.taskExecutionQueue.close();
      this.logger.log('Task execution queue closed.');
    } catch (error) {
      this.logger.error('Error during QueueService shutdown:', error);
    }
  }

  async enqueueExecution(
    taskId: string,
    maxRetry: number,
  ): Promise<Job<TaskExecutionJob> | null> {
    try {
      // Check if task is already being processed to prevent duplicate scheduling
      const [waitingJobs, activeJobs, delayedJobs] = await Promise.all([
        this.taskExecutionQueue.getJobs(['waiting'], 0, 100),
        this.taskExecutionQueue.getJobs(['active'], 0, 100),
        this.taskExecutionQueue.getJobs(['delayed'], 0, 100),
      ]);

      const allPendingJobs = [...waitingJobs, ...activeJobs, ...delayedJobs];
      const duplicateJob = allPendingJobs.find(
        (job) => job.data.taskId === taskId,
      );

      if (duplicateJob) {
        this.logger.warn(
          `⚠️  Task ${taskId} already has a pending execution (Job ID: ${duplicateJob.id}, Status: ${await duplicateJob.getState()}). SKIPPING duplicate scheduling.`,
        );
        return null; // Return null instead of the duplicate job
      }

      const job = await this.taskExecutionQueue.add(
        `execute-task-${taskId}`,
        { taskId },
        {
          attempts: maxRetry + 1, // Total attempts = initial attempt + retries
          backoff: {
            type: 'exponential',
            delay: 2000, // Start with 2 second delay
          },
          delay: 0, // Execute immediately
          removeOnComplete: 5, // Keep last 5 completed jobs for this task type
          removeOnFail: 10, // Keep last 10 failed jobs for debugging
          // Add job ID to make it easier to track
          jobId: `task-${taskId}-${Date.now()}`,
        },
      );

      this.logger.log(
        `✅ Enqueued NEW execution for task ${taskId} with ${maxRetry} max retries (Job ID: ${job.id})`,
      );

      return job;
    } catch (error) {
      this.logger.error(`Failed to enqueue task ${taskId}:`, error);
      throw error;
    }
  }

  // Additional utility methods for monitoring
  async getQueueStats(): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
  }> {
    const waiting = await this.taskExecutionQueue.getWaiting();
    const active = await this.taskExecutionQueue.getActive();
    const completed = await this.taskExecutionQueue.getCompleted();
    const failed = await this.taskExecutionQueue.getFailed();

    return {
      waiting: waiting.length,
      active: active.length,
      completed: completed.length,
      failed: failed.length,
    };
  }

  async getJobsByTaskId(taskId: string): Promise<Job<TaskExecutionJob>[]> {
    const allJobs = await this.taskExecutionQueue.getJobs([
      'waiting',
      'active',
      'completed',
      'failed',
    ]);
    return allJobs.filter((job) => job.data.taskId === taskId);
  }

  async removeJobsByTaskId(taskId: string): Promise<number> {
    const jobs = await this.getJobsByTaskId(taskId);
    let removedCount = 0;

    for (const job of jobs) {
      try {
        await job.remove();
        removedCount++;
      } catch (error) {
        this.logger.warn(
          `Failed to remove job ${job.id} for task ${taskId}: ${error.message}`,
        );
      }
    }

    this.logger.log(`Removed ${removedCount} jobs for task ${taskId}`);
    return removedCount;
  }
}
