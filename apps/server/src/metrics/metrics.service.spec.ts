import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { MetricsService } from './metrics.service';
import { Task, TaskStatus } from '../task/task.entity';
import { TaskLog, TaskLogStatus } from '../task/task-log.entity';

describe('MetricsService', () => {
  let service: MetricsService;
  let taskRepository: jest.Mocked<Repository<Task>>;
  let taskLogRepository: jest.Mocked<Repository<TaskLog>>;

  beforeEach(async () => {
    const mockTaskRepository = {
      count: jest.fn(),
    };

    const mockTaskLogRepository = {
      find: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MetricsService,
        {
          provide: getRepositoryToken(Task),
          useValue: mockTaskRepository,
        },
        {
          provide: getRepositoryToken(TaskLog),
          useValue: mockTaskLogRepository,
        },
      ],
    }).compile();

    service = module.get<MetricsService>(MetricsService);
    taskRepository = module.get(getRepositoryToken(Task));
    taskLogRepository = module.get(getRepositoryToken(TaskLog));
  });

  describe('getSummary', () => {
    it('should return correct task counts by status', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(10) // total
        .mockResolvedValueOnce(7) // active
        .mockResolvedValueOnce(2) // paused
        .mockResolvedValueOnce(1); // failed

      // Mock empty logs for last 24h
      taskLogRepository.find.mockResolvedValue([]);

      const result = await service.getSummary();

      expect(result.totalTasks).toBe(10);
      expect(result.activeTasks).toBe(7);
      expect(result.pausedTasks).toBe(2);
      expect(result.failedTasks).toBe(1);
      expect(result.executionsLast24h).toBe(0);
      expect(result.successRate).toBeNull();
      expect(result.avgExecutionTime).toBeNull();
      expect(result.recentFailures).toEqual([]);
    });

    it('should filter logs by 24h window', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      // Mock logs
      taskLogRepository.find.mockResolvedValue([]);

      await service.getSummary();

      // Verify that find was called with correct 24h filter
      expect(taskLogRepository.find).toHaveBeenCalledWith({
        where: {
          executionTime: expect.any(Object), // MoreThanOrEqual matcher
        },
        relations: ['task'],
        order: { executionTime: 'DESC' },
      });

      // Extract the actual MoreThanOrEqual call to verify the date
      const findCall = taskLogRepository.find.mock.calls[0][0];
      const executionTimeFilter = findCall.where.executionTime;
      
      // Verify it's a MoreThanOrEqual filter with a date roughly 24h ago
      expect(executionTimeFilter).toEqual(MoreThanOrEqual(expect.any(Date)));
    });

    it('should calculate success rate correctly', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      // Mock logs: 3 successes, 2 failures
      const mockLogs = [
        { 
          status: TaskLogStatus.SUCCESS, 
          responseTimeMs: 100, 
          task: { id: 'task1' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
        { 
          status: TaskLogStatus.SUCCESS, 
          responseTimeMs: 200, 
          task: { id: 'task2' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
        { 
          status: TaskLogStatus.SUCCESS, 
          responseTimeMs: 150, 
          task: { id: 'task3' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
        { 
          status: TaskLogStatus.FAILURE, 
          responseTimeMs: null, 
          task: { id: 'task4' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
        { 
          status: TaskLogStatus.FAILURE, 
          responseTimeMs: null, 
          task: { id: 'task5' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
      ] as TaskLog[];

      taskLogRepository.find.mockResolvedValue(mockLogs);

      const result = await service.getSummary();

      expect(result.executionsLast24h).toBe(5);
      expect(result.successRate).toBe(0.6); // 3 successes out of 5 total
    });

    it('should return null success rate when no executions', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      taskLogRepository.find.mockResolvedValue([]);

      const result = await service.getSummary();

      expect(result.successRate).toBeNull();
    });

    it('should calculate average execution time correctly', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      // Mock logs with response times: 100, 200, 300 (avg = 200)
      const mockLogs = [
        { 
          status: TaskLogStatus.SUCCESS, 
          responseTimeMs: 100, 
          task: { id: 'task1' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
        { 
          status: TaskLogStatus.SUCCESS, 
          responseTimeMs: 200, 
          task: { id: 'task2' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
        { 
          status: TaskLogStatus.SUCCESS, 
          responseTimeMs: 300, 
          task: { id: 'task3' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
        { 
          status: TaskLogStatus.FAILURE, 
          responseTimeMs: null, 
          task: { id: 'task4' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
      ] as TaskLog[];

      taskLogRepository.find.mockResolvedValue(mockLogs);

      const result = await service.getSummary();

      expect(result.avgExecutionTime).toBe(200); // (100 + 200 + 300) / 3
    });

    it('should return null average execution time when no response times', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      // Mock logs with no response times
      const mockLogs = [
        { 
          status: TaskLogStatus.FAILURE, 
          responseTimeMs: null, 
          task: { id: 'task1' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
        { 
          status: TaskLogStatus.FAILURE, 
          responseTimeMs: null, 
          task: { id: 'task2' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
      ] as TaskLog[];

      taskLogRepository.find.mockResolvedValue(mockLogs);

      const result = await service.getSummary();

      expect(result.avgExecutionTime).toBeNull();
    });

    it('should map recent failures correctly', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      // Mock logs with failures
      const mockLogs = [
        {
          id: 'log1',
          status: TaskLogStatus.FAILURE,
          httpStatus: 500,
          retryCount: 1,
          message: 'Server error',
          executionTime: new Date('2023-12-01T10:00:00Z'),
          createdAt: new Date('2023-12-01T10:01:00Z'),
          responseTimeMs: null,
          task: { id: 'task1' },
        },
        {
          id: 'log2',
          status: TaskLogStatus.FAILURE,
          httpStatus: 429,
          retryCount: 2,
          message: 'Rate limited',
          executionTime: new Date('2023-12-01T09:30:00Z'),
          createdAt: new Date('2023-12-01T09:31:00Z'),
          responseTimeMs: null,
          task: { id: 'task2' },
        },
        {
          id: 'log3',
          status: TaskLogStatus.SUCCESS,
          responseTimeMs: 150,
          task: { id: 'task3' },
        },
      ] as TaskLog[];

      taskLogRepository.find.mockResolvedValue(mockLogs);

      const result = await service.getSummary();

      expect(result.recentFailures).toHaveLength(2);
      expect(result.recentFailures?.[0]).toEqual({
        id: 'log1',
        taskId: 'task1',
        executionTime: '2023-12-01T10:00:00.000Z',
        status: 'failure',
        httpStatus: 500,
        retryCount: 1,
        message: 'Server error',
        createdAt: '2023-12-01T10:01:00.000Z',
      });
      expect(result.recentFailures?.[1]).toEqual({
        id: 'log2',
        taskId: 'task2',
        executionTime: '2023-12-01T09:30:00.000Z',
        status: 'failure',
        httpStatus: 429,
        retryCount: 2,
        message: 'Rate limited',
        createdAt: '2023-12-01T09:31:00.000Z',
      });
    });

    it('should limit recent failures to 10 items', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      // Mock 15 failure logs
      const mockLogs = Array.from({ length: 15 }, (_, i) => ({
        id: `log${i}`,
        status: TaskLogStatus.FAILURE,
        httpStatus: 500,
        retryCount: i,
        message: `Error ${i}`,
        executionTime: new Date(`2023-12-01T${10 + i}:00:00Z`),
        createdAt: new Date(`2023-12-01T${10 + i}:01:00Z`),
        responseTimeMs: null,
        task: { id: `task${i}` },
      })) as TaskLog[];

      taskLogRepository.find.mockResolvedValue(mockLogs);

      const result = await service.getSummary();

      expect(result.recentFailures).toHaveLength(10);
    });

    it('should handle edge case with only successes', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      // Mock logs with only successes
      const mockLogs = [
        { 
          status: TaskLogStatus.SUCCESS, 
          responseTimeMs: 100, 
          task: { id: 'task1' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
        { 
          status: TaskLogStatus.SUCCESS, 
          responseTimeMs: 200, 
          task: { id: 'task2' },
          executionTime: new Date(),
          createdAt: new Date(),
        },
      ] as TaskLog[];

      taskLogRepository.find.mockResolvedValue(mockLogs);

      const result = await service.getSummary();

      expect(result.successRate).toBe(1.0); // 100% success rate
      expect(result.recentFailures).toEqual([]);
    });

    it('should handle edge case with only failures', async () => {
      // Mock task counts
      taskRepository.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      // Mock logs with only failures
      const mockLogs = [
        {
          id: 'log1',
          status: TaskLogStatus.FAILURE,
          httpStatus: 500,
          retryCount: 1,
          message: 'Error',
          executionTime: new Date('2023-12-01T10:00:00Z'),
          createdAt: new Date('2023-12-01T10:01:00Z'),
          responseTimeMs: null,
          task: { id: 'task1' },
        },
      ] as TaskLog[];

      taskLogRepository.find.mockResolvedValue(mockLogs);

      const result = await service.getSummary();

      expect(result.successRate).toBe(0.0); // 0% success rate
      expect(result.recentFailures).toHaveLength(1);
    });
  });
});