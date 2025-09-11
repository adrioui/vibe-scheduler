import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SchedulerBootstrapService } from './scheduler-bootstrap.service';
import { TaskService } from '../task/task.service';
import { QueueService } from '../queue/queue.service';
import { Task, TaskStatus } from '../task/task.entity';

describe('SchedulerBootstrapService', () => {
  let service: SchedulerBootstrapService;
  let taskRepository: jest.Mocked<Repository<Task>>;
  let taskService: jest.Mocked<TaskService>;
  let queueService: jest.Mocked<QueueService>;

  beforeEach(async () => {
    const mockTaskRepository = {
      find: jest.fn(),
      update: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    const mockQueueService = {
      enqueueExecution: jest.fn(),
    };

    const mockTaskService = {
      addCronJobForExistingTask: jest.fn(),
      calculateNextRunAt: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchedulerBootstrapService,
        {
          provide: getRepositoryToken(Task),
          useValue: mockTaskRepository,
        },
        {
          provide: TaskService,
          useValue: mockTaskService,
        },
        {
          provide: QueueService,
          useValue: mockQueueService,
        },
      ],
    }).compile();

    service = module.get<SchedulerBootstrapService>(SchedulerBootstrapService);
    taskRepository = module.get(getRepositoryToken(Task));
    taskService = module.get(TaskService);
    queueService = module.get(QueueService);
  });

  describe('findDueTasks', () => {
    it('should select tasks due by now() in UTC', async () => {
      // This test will fail initially - we need to implement findDueTasks method
      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };

      taskRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);

      const fixedNow = new Date('2023-12-01T10:00:00.000Z');
      jest.useFakeTimers();
      jest.setSystemTime(fixedNow);

      // This method doesn't exist yet - test should fail
      const dueTasks = await (service as any).findDueTasks();

      expect(taskRepository.createQueryBuilder).toHaveBeenCalledWith('task');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('task.status = :status', {
        status: TaskStatus.ACTIVE,
      });
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'task.nextRunAt <= :now',
        { now: fixedNow }
      );
      expect(mockQueryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write_or_fail');
      expect(dueTasks).toEqual([]);

      jest.useRealTimers();
    });

    it('should not select tasks with future nextRunAt', async () => {
      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };

      taskRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);

      const futureTime = new Date('2023-12-01T12:00:00.000Z');
      const currentTime = new Date('2023-12-01T10:00:00.000Z');
      
      jest.useFakeTimers();
      jest.setSystemTime(currentTime);

      // This method doesn't exist yet - test should fail
      await (service as any).findDueTasks();

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'task.nextRunAt <= :now',
        { now: currentTime }
      );

      jest.useRealTimers();
    });

    it('should only select ACTIVE tasks', async () => {
      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };

      taskRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);

      // This method doesn't exist yet - test should fail
      await (service as any).findDueTasks();

      expect(mockQueryBuilder.where).toHaveBeenCalledWith('task.status = :status', {
        status: TaskStatus.ACTIVE,
      });
    });

    it('should use pessimistic write lock to prevent duplicate dispatch', async () => {
      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };

      taskRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);

      // This method doesn't exist yet - test should fail
      await (service as any).findDueTasks();

      expect(mockQueryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write_or_fail');
    });
  });

  describe('updateNextRunAt', () => {
    it('should calculate and update next_run_at after successful dispatch', async () => {
      const task = {
        id: 'task-1',
        schedule: '*/5 * * * *', // every 5 minutes
        nextRunAt: new Date('2023-12-01T10:00:00.000Z'),
      } as Task;

      const expectedNextRun = new Date('2023-12-01T10:05:00.000Z');
      taskService.calculateNextRunAt.mockReturnValue(expectedNextRun);

      // This method doesn't exist yet - test should fail
      await (service as any).updateNextRunAt(task);

      expect(taskService.calculateNextRunAt).toHaveBeenCalledWith(task.schedule);
      expect(taskRepository.update).toHaveBeenCalledWith(task.id, {
        nextRunAt: expectedNextRun,
      });
    });

    it('should handle cron expressions with different intervals', async () => {
      const dailyTask = {
        id: 'daily-task',
        schedule: '0 9 * * *', // daily at 9 AM
        nextRunAt: new Date('2023-12-01T09:00:00.000Z'),
      } as Task;

      const expectedNextRun = new Date('2023-12-02T09:00:00.000Z');
      taskService.calculateNextRunAt.mockReturnValue(expectedNextRun);

      // This method doesn't exist yet - test should fail
      await (service as any).updateNextRunAt(dailyTask);

      expect(taskService.calculateNextRunAt).toHaveBeenCalledWith(dailyTask.schedule);
      expect(taskRepository.update).toHaveBeenCalledWith(dailyTask.id, {
        nextRunAt: expectedNextRun,
      });
    });
  });

  describe('scheduleDueTasks', () => {
    it('should process all due tasks and update their next_run_at', async () => {
      const dueTasks = [
        {
          id: 'task-1',
          name: 'Task 1',
          schedule: '*/5 * * * *',
          nextRunAt: new Date('2023-12-01T10:00:00.000Z'),
        },
        {
          id: 'task-2', 
          name: 'Task 2',
          schedule: '*/10 * * * *',
          nextRunAt: new Date('2023-12-01T10:00:00.000Z'),
        },
      ] as Task[];

      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(dueTasks),
      };

      taskRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);
      taskService.calculateNextRunAt
        .mockReturnValueOnce(new Date('2023-12-01T10:05:00.000Z'))
        .mockReturnValueOnce(new Date('2023-12-01T10:10:00.000Z'));

      // This method doesn't exist yet - test should fail
      const processedCount = await (service as any).scheduleDueTasks();

      expect(taskRepository.update).toHaveBeenCalledTimes(2);
      expect(taskRepository.update).toHaveBeenCalledWith('task-1', {
        nextRunAt: new Date('2023-12-01T10:05:00.000Z'),
      });
      expect(taskRepository.update).toHaveBeenCalledWith('task-2', {
        nextRunAt: new Date('2023-12-01T10:10:00.000Z'),
      });
      expect(processedCount).toBe(2);
    });

    it('should handle empty due tasks list', async () => {
      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };

      taskRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);

      // This method doesn't exist yet - test should fail
      const processedCount = await (service as any).scheduleDueTasks();

      expect(taskRepository.update).not.toHaveBeenCalled();
      expect(processedCount).toBe(0);
    });

    it('should skip tasks that fail to calculate next run time', async () => {
      const dueTasks = [
        {
          id: 'task-1',
          name: 'Valid Task',
          schedule: '*/5 * * * *',
          nextRunAt: new Date('2023-12-01T10:00:00.000Z'),
        },
        {
          id: 'task-2',
          name: 'Invalid Task',
          schedule: 'invalid-cron',
          nextRunAt: new Date('2023-12-01T10:00:00.000Z'),
        },
      ] as Task[];

      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(dueTasks),
      };

      taskRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);
      taskService.calculateNextRunAt
        .mockReturnValueOnce(new Date('2023-12-01T10:05:00.000Z'))
        .mockImplementationOnce(() => {
          throw new Error('Invalid cron expression');
        });

      // This method doesn't exist yet - test should fail
      const processedCount = await (service as any).scheduleDueTasks();

      expect(taskRepository.update).toHaveBeenCalledTimes(1);
      expect(taskRepository.update).toHaveBeenCalledWith('task-1', {
        nextRunAt: new Date('2023-12-01T10:05:00.000Z'),
      });
      expect(processedCount).toBe(1);
    });
  });
});