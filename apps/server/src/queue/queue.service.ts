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
import { Repository } from 'typeorm';
import { Task } from '../task/task.entity';
import { TaskLog } from '../task/task-log.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import { Redis } from 'ioredis';

interface TaskExecutionJob {
  taskId: string;
}

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private taskExecutionQueue: Queue;
  private taskExecutionWorker: Worker;

  constructor(
    private configService: ConfigService,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(TaskLog)
    private readonly taskLogRepository: Repository<TaskLog>,
    private readonly httpService: HttpService,
    @Inject('REDIS_CLIENT') private readonly redisClient: Redis,
  ) {
    const connection = {
      host: this.configService.get<string>('REDIS_HOST') || 'localhost',
      port: this.configService.get<number>('REDIS_PORT') || 6379,
    };

    this.taskExecutionQueue = new Queue<TaskExecutionJob>(
      TASK_EXECUTION_QUEUE,
      {
        connection,
      },
    );

    const processor = new ExecutionProcessor(
      this.taskRepository,
      this.taskLogRepository,
      this.httpService,
      this.redisClient,
    );

    this.taskExecutionWorker = new Worker<TaskExecutionJob>(
      TASK_EXECUTION_QUEUE,
      async (job: Job<TaskExecutionJob>) => processor.process(job),
      {
        connection,
        concurrency: 10, // Global worker concurrency
      },
    );

    this.taskExecutionWorker.on('completed', (job) => {
      this.logger.debug(`Job ${job.id} completed.`);
    });

    this.taskExecutionWorker.on('failed', (job, err) => {
      this.logger.error(`Job ${job?.id} failed with error: ${err.message}`);
    });

    this.taskExecutionWorker.on('error', (err) => {
      this.logger.error(`Worker error: ${err.message}`);
    });
  }

  async onModuleInit() {
    this.logger.log(`QueueService initialized. Connecting to Redis...`);
  }

  async onModuleDestroy() {
    this.logger.log(`QueueService destroying. Closing queues and workers...`);
    await this.taskExecutionQueue.close();
    await this.taskExecutionWorker.close();
  }

  async enqueueExecution(
    taskId: string,
    maxRetry: number,
  ): Promise<Job<TaskExecutionJob>> {
    this.logger.debug(`Enqueuing task ${taskId} with maxRetry ${maxRetry}`);
    return this.taskExecutionQueue.add(
      `task-${taskId}`,
      { taskId },
      {
        attempts: 1 + maxRetry,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
  }
}
