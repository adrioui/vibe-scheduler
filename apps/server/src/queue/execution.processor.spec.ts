import { ExecutionProcessor } from './execution.processor';
import { Repository } from 'typeorm';
import { Task, TaskStatus } from '../task/task.entity';
import { TaskLog, TaskLogStatus } from '../task/task-log.entity';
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
  } as Job<any>);

describe('ExecutionProcessor', () => {
  let taskRepository: jest.Mocked<Repository<Task>>;
  let taskLogRepository: jest.Mocked<Repository<TaskLog>>;
  let httpService: jest.Mocked<HttpService>;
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

    redisClient = { on: jest.fn() };
    processor = new ExecutionProcessor(
      taskRepository,
      taskLogRepository,
      httpService,
      redisClient,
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

  it('should throw if lock cannot be acquired', async () => {
    (redlock.acquire as any) = jest.fn().mockRejectedValue(new Error('no lock'));

    await expect(processor.process(makeJob('t1'))).rejects.toThrow('no lock');
  });

  it('should skip execution if task is not found', async () => {
    (redlock.acquire as any) = jest.fn().mockResolvedValue(mockLock);
    taskRepository.findOne.mockResolvedValue(undefined);

    await processor.process(makeJob('t1'));

    expect(taskRepository.findOne).toHaveBeenCalledWith({ where: { id: 't1' } });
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

    expect(httpService.post).toHaveBeenCalledWith(task.webhookUrl, task.payload, { timeout: 5000 });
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
});

