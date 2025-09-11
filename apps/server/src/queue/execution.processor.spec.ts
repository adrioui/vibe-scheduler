import { ExecutionProcessor } from './execution.processor';
import { Repository } from 'typeorm';
import { Task, TaskStatus } from '../task/task.entity';
import { TaskLog, TaskLogStatus } from '../task/task-log.entity';
import { BackoffService } from './backoff.service';
import { HttpService } from '@nestjs/axios';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { of, throwError } from 'rxjs';
import Redlock, { Lock } from 'redlock';
import { AxiosError } from 'axios';

// Utility: create a fake job
const makeJob = (taskId: string, attemptsMade = 1): Job<any> =>
  ({
    id: 'job-1',
    data: { taskId },
    attemptsMade,
  }) as Job<any>;

describe('ExecutionProcessor', () => {
  let taskRepository: jest.Mocked<Repository<Task>>;
  let taskLogRepository: jest.Mocked<Repository<TaskLog>>;
  let httpService: jest.Mocked<HttpService>;
  let backoffService: jest.Mocked<BackoffService>;
  let redisClient: any;
  let processor: ExecutionProcessor;
  let redlock: Redlock;
  let mockLock: jest.Mocked<Lock>;

  beforeEach(() => {
    taskRepository = {
      findOne: jest.fn(),
    } as any;

    taskLogRepository = {
      create: jest.fn(),
      save: jest.fn(),
    } as any;

    httpService = {
      post: jest.fn(),
    } as any;

    backoffService = {
      shouldRetry: jest.fn(),
      getNextRetryDelay: jest.fn(),
      parseRetryAfter: jest.fn(),
    } as any;

    redisClient = { on: jest.fn() };
    
    const mockEventEmitter = {
      emit: jest.fn(),
    };
    
    processor = new ExecutionProcessor(
      taskRepository,
      taskLogRepository,
      httpService,
      backoffService,
      redisClient,
      mockEventEmitter as any,
      new Logger('TestLogger'),
    );

    // replace redlock with a mock
    redlock = processor['redlock'];
    mockLock = {
      release: jest.fn().mockResolvedValue(undefined),
      extend: jest.fn(),
      value: 'lock-value',
      resource: 'resource',
      expiration: Date.now() + 1000,
    } as any;
  });

  it('should skip execution if lock cannot be acquired', async () => {
    (redlock.acquire as any) = jest
      .fn()
      .mockRejectedValue(new Error('no lock'));

    // Should not throw, but should skip execution gracefully
    await processor.process(makeJob('t1'));

    expect(httpService.post).not.toHaveBeenCalled();
  });

  it('should skip execution if task is not found', async () => {
    (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
    taskRepository.findOne.mockResolvedValue(undefined);

    await processor.process(makeJob('t1'));

    expect(taskRepository.findOne).toHaveBeenCalledWith({
      where: { id: 't1' },
    });
    expect(httpService.post).not.toHaveBeenCalled();
  });

  it('should skip execution if task is not active', async () => {
    (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
    taskRepository.findOne.mockResolvedValue({
      id: 't1',
      name: 'Inactive Task',
      status: TaskStatus.PAUSED,
    } as Task);

    await processor.process(makeJob('t1'));

    expect(httpService.post).not.toHaveBeenCalled();
  });

  it('should execute webhook and create success log', async () => {
    const task: Task = {
      id: 't1',
      name: 'Active Task',
      status: TaskStatus.ACTIVE,
      webhookUrl: 'http://test.local',
      payload: { hello: 'world' },
    } as Task;

    (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
    taskRepository.findOne.mockResolvedValue(task);
    httpService.post.mockReturnValue(of({ status: 200, data: { ok: true } }));
    taskLogRepository.create.mockImplementation((x) => x as any);

    await processor.process(makeJob('t1', 2));

    expect(httpService.post).toHaveBeenCalledWith(
      task.webhookUrl,
      task.payload,
      {
        timeout: 10000,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Discord-Task-Scheduler/1.0',
        },
      },
    );
    expect(taskLogRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        task,
        status: TaskLogStatus.SUCCESS,
        httpStatus: 200,
        responseBody: { ok: true },
        retryCount: 1, // attemptsMade=2 → retryCount=1
      }),
    );
  });

  describe('Response timing and logging enhancements', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should capture response_time_ms in task log', async () => {
      const task: Task = {
        id: 't1',
        name: 'Task',
        status: TaskStatus.ACTIVE,
        webhookUrl: 'https://discord.com/api/webhooks/123/abc',
        payload: { message: 'test' },
      } as Task;

      (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
      taskRepository.findOne.mockResolvedValue(task);
      
      // Mock performance.now() to simulate timing
      const mockPerformanceNow = jest.spyOn(global.performance, 'now');
      mockPerformanceNow
        .mockReturnValueOnce(1000) // Start time
        .mockReturnValueOnce(1250); // End time (250ms later)

      httpService.post.mockReturnValue(of({ status: 200, data: { success: true } }));
      taskLogRepository.create.mockImplementation((x) => x as any);

      await processor.process(makeJob('t1'));

      // This test will fail - responseTimeMs field doesn't exist yet
      expect(taskLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          responseTimeMs: 250,
        }),
      );

      mockPerformanceNow.mockRestore();
    });

    it('should mask webhook URL in log messages', async () => {
      const task: Task = {
        id: 't1',
        name: 'Discord Task',
        status: TaskStatus.ACTIVE,
        webhookUrl: 'https://discord.com/api/webhooks/123456789/abcdefghijk',
        payload: { content: 'Hello Discord!' },
      } as Task;

      (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
      taskRepository.findOne.mockResolvedValue(task);
      httpService.post.mockReturnValue(of({ status: 200, data: { id: 'msg123' } }));
      taskLogRepository.create.mockImplementation((x) => x as any);

      await processor.process(makeJob('t1'));

      // This test will fail - message masking doesn't exist yet
      expect(taskLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('https://discord.com/...hijk'), // URL should be masked
        }),
      );
    });

    it('should store payload_snapshot as JSONB', async () => {
      const task: Task = {
        id: 't1',
        name: 'Task',
        status: TaskStatus.ACTIVE,
        webhookUrl: 'https://example.com/webhook',
        payload: { 
          content: 'Test message',
          embeds: [{ title: 'Test', description: 'Sample embed' }],
          metadata: { source: 'scheduler' }
        },
      } as Task;

      (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
      taskRepository.findOne.mockResolvedValue(task);
      httpService.post.mockReturnValue(of({ status: 200, data: { ok: true } }));
      taskLogRepository.create.mockImplementation((x) => x as any);

      await processor.process(makeJob('t1'));

      // This test will fail - payloadSnapshot field doesn't exist yet
      expect(taskLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          payloadSnapshot: task.payload,
        }),
      );
    });
  });

  describe('Retry logic and backoff', () => {
    it('should retry on 5xx errors using backoff service', async () => {
      const task: Task = {
        id: 't1',
        name: 'Task',
        status: TaskStatus.ACTIVE,
        webhookUrl: 'https://example.com/webhook',
        payload: { message: 'test' },
        maxRetry: 3,
      } as Task;

      const axiosError = new AxiosError('Server Error', 'ECONNRESET', {} as any, {}, {
        status: 500,
        statusText: 'Internal Server Error',
        data: { error: 'server_error' },
      } as any);

      (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
      taskRepository.findOne.mockResolvedValue(task);
      httpService.post.mockReturnValue(throwError(() => axiosError));
      backoffService.shouldRetry.mockReturnValue(true);
      backoffService.getNextRetryDelay.mockReturnValue(120000);
      taskLogRepository.create.mockImplementation((x) => x as any);

      // This test will fail - retry logic doesn't exist yet
      await expect(processor.process(makeJob('t1', 2))).rejects.toThrow();

      expect(backoffService.shouldRetry).toHaveBeenCalledWith(500, 1, 3);
      expect(taskLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: TaskLogStatus.FAILURE,
          httpStatus: 500,
          responseBody: { error: 'server_error' },
          retryCount: 1,
        }),
      );
    });

    it('should handle 429 rate limiting with retry-after header', async () => {
      const task: Task = {
        id: 't1',
        name: 'Rate Limited Task',
        status: TaskStatus.ACTIVE,
        webhookUrl: 'https://discord.com/api/webhooks/123/abc',
        payload: { content: 'test' },
        maxRetry: 3,
      } as Task;

      const axiosError = new AxiosError('Rate Limited', 'ERR_BAD_REQUEST', {} as any, {}, {
        status: 429,
        statusText: 'Too Many Requests',
        headers: { 'retry-after': '120' }, // 120 seconds
        data: { message: 'Rate limited' },
      } as any);

      (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
      taskRepository.findOne.mockResolvedValue(task);
      httpService.post.mockReturnValue(throwError(() => axiosError));
      backoffService.shouldRetry.mockReturnValue(true);
      backoffService.parseRetryAfter.mockReturnValue(120000);
      backoffService.getNextRetryDelay.mockReturnValue(120000);
      taskLogRepository.create.mockImplementation((x) => x as any);

      // This should trigger retry logic and call backoff service
      await expect(processor.process(makeJob('t1', 1))).rejects.toThrow();

      expect(backoffService.shouldRetry).toHaveBeenCalledWith(429, 0, 3);
      expect(backoffService.getNextRetryDelay).toHaveBeenCalledWith(0, '120');
      expect(taskLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: TaskLogStatus.FAILURE,
          httpStatus: 429,
          message: expect.stringContaining('Rate limited'),
        }),
      );
    });

    it('should not retry on 4xx client errors (except 429)', async () => {
      const task: Task = {
        id: 't1',
        name: 'Task',
        status: TaskStatus.ACTIVE,
        webhookUrl: 'https://example.com/webhook',
        payload: { message: 'test' },
        maxRetry: 3,
      } as Task;

      const axiosError = new AxiosError('Bad Request', 'ERR_BAD_REQUEST', {} as any, {}, {
        status: 400,
        statusText: 'Bad Request',
        data: { error: 'invalid_payload' },
      } as any);

      (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
      taskRepository.findOne.mockResolvedValue(task);
      httpService.post.mockReturnValue(throwError(() => axiosError));
      backoffService.shouldRetry.mockReturnValue(false);
      taskLogRepository.create.mockImplementation((x) => x as any);

      // This test will fail - permanent failure handling doesn't exist yet  
      await processor.process(makeJob('t1', 1));

      expect(backoffService.shouldRetry).toHaveBeenCalledWith(400, 0, 3);
      expect(taskLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: TaskLogStatus.FAILURE,
          httpStatus: 400,
          message: expect.stringContaining('Permanent failure'),
        }),
      );
    });

    it('should permanently fail after max retries exhausted', async () => {
      const task: Task = {
        id: 't1',
        name: 'Task',
        status: TaskStatus.ACTIVE,
        webhookUrl: 'https://example.com/webhook',
        payload: { message: 'test' },
        maxRetry: 2,
      } as Task;

      const axiosError = new AxiosError('Server Error', 'ECONNRESET', {} as any, {}, {
        status: 503,
        statusText: 'Service Unavailable',
        data: null,
      } as any);

      (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
      taskRepository.findOne.mockResolvedValue(task);
      httpService.post.mockReturnValue(throwError(() => axiosError));
      backoffService.shouldRetry.mockReturnValue(false); // Max retries exceeded
      taskLogRepository.create.mockImplementation((x) => x as any);

      // This test will fail - permanent failure event doesn't exist yet
      await processor.process(makeJob('t1', 3)); // attemptsMade=3, retryCount=2

      expect(backoffService.shouldRetry).toHaveBeenCalledWith(503, 2, 2);
      expect(taskLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: TaskLogStatus.FAILURE,
          message: expect.stringContaining('permanently failed'),
        }),
      );
    });

    it('should handle network timeouts with retry', async () => {
      const task: Task = {
        id: 't1',
        name: 'Timeout Task',
        status: TaskStatus.ACTIVE,
        webhookUrl: 'https://slow.example.com/webhook',
        payload: { message: 'test' },
        maxRetry: 3,
      } as Task;

      const timeoutError = new AxiosError('Request Timeout', 'ECONNABORTED');

      (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
      taskRepository.findOne.mockResolvedValue(task);
      httpService.post.mockReturnValue(throwError(() => timeoutError));
      backoffService.shouldRetry.mockReturnValue(true);
      backoffService.getNextRetryDelay.mockReturnValue(240000);
      taskLogRepository.create.mockImplementation((x) => x as any);

      // This test will fail - timeout handling doesn't exist yet
      await expect(processor.process(makeJob('t1', 2))).rejects.toThrow();

      expect(backoffService.shouldRetry).toHaveBeenCalledWith(null, 1, 3); // No HTTP status for timeout
      expect(taskLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: TaskLogStatus.FAILURE,
          httpStatus: null,
          message: expect.stringContaining('failed'),
        }),
      );
    });
  });
});
