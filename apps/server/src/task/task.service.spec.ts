import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SchedulerRegistry } from '@nestjs/schedule';
import { TaskService } from './task.service';
import { Task, TaskStatus } from './task.entity'; // Import TaskStatus
import { TaskLog } from './task-log.entity';
import { CronJob } from 'cron'; // Import CronJob

// Mock the 'cron' module
jest.mock('cron', () => ({
  CronJob: jest.fn().mockImplementation(() => ({
    start: jest.fn(),
    stop: jest.fn(),
  })),
}));

describe('TaskService', () => {
  let service: TaskService;
  let taskRepository: Partial<Record<keyof Repository<Task>, jest.Mock>>;
  let taskLogRepository: Partial<Record<keyof Repository<TaskLog>, jest.Mock>>;
  let schedulerRegistry: Partial<Record<keyof SchedulerRegistry, jest.Mock>>;

  beforeEach(async () => {
    taskRepository = {
      create: jest.fn((x) => x),
      save: jest.fn((x) => x),
      find: jest.fn(() => []),
      findOne: jest.fn(() => undefined),
    };
    taskLogRepository = {
      create: jest.fn((x) => x),
      save: jest.fn((x) => x),
      find: jest.fn(() => []),
    };
    schedulerRegistry = {
      addCronJob: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TaskService,
        {
          provide: getRepositoryToken(Task),
          useValue: taskRepository,
        },
        {
          provide: getRepositoryToken(TaskLog),
          useValue: taskLogRepository,
        },
        {
          provide: SchedulerRegistry,
          useValue: schedulerRegistry,
        },
      ],
    }).compile();

    service = module.get<TaskService>(TaskService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should call repository.save with the correct data', async () => {
      const createTaskDto = {
        name: 'Test Task',
        schedule: '* * * * *',
        webhookUrl: 'http://example.com',
        status: TaskStatus.PAUSED,
      };
      const expectedTask = { id: '1', ...createTaskDto };
      taskRepository.save.mockResolvedValue(expectedTask);

      const result = await service.create(createTaskDto);

      expect(taskRepository.create).toHaveBeenCalledWith(createTaskDto);
      expect(taskRepository.save).toHaveBeenCalledWith(
        expect.objectContaining(createTaskDto),
      );
      expect(result).toEqual(expectedTask);
    });

    it('should call schedulerRegistry.addCronJob if the task is active', async () => {
      const createTaskDto = {
        name: 'Active Task',
        schedule: '* * * * *',
        webhookUrl: 'http://example.com',
        status: TaskStatus.ACTIVE,
      };
      const expectedTask = { id: '1', ...createTaskDto };
      taskRepository.save.mockResolvedValue(expectedTask);

      await service.create(createTaskDto);

      expect(schedulerRegistry.addCronJob).toHaveBeenCalledWith(
        expectedTask.id,
        expect.any(CronJob),
      );
      expect(CronJob).toHaveBeenCalledWith(
        expectedTask.schedule,
        expect.any(Function),
      );
    });

    it('should NOT call schedulerRegistry.addCronJob if the task is paused', async () => {
      const createTaskDto = {
        name: 'Paused Task',
        schedule: '* * * * *',
        webhookUrl: 'http://example.com',
        status: TaskStatus.PAUSED,
      };
      const expectedTask = { id: '2', ...createTaskDto };
      taskRepository.save.mockResolvedValue(expectedTask);

      await service.create(createTaskDto);

      expect(schedulerRegistry.addCronJob).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should call repository.find', async () => {
      const expectedTasks = [{ id: '1', name: 'Task 1' }];
      taskRepository.find.mockResolvedValue(expectedTasks);

      const result = await service.findAll();

      expect(taskRepository.find).toHaveBeenCalled();
      expect(result).toEqual(expectedTasks);
    });
  });

  describe('findOne', () => {
    it('should call repository.findOne with the correct id', async () => {
      const taskId = 'some-id';
      const expectedTask = { id: taskId, name: 'Task 1' };
      taskRepository.findOne.mockResolvedValue(expectedTask);

      const result = await service.findOne(taskId);

      expect(taskRepository.findOne).toHaveBeenCalledWith({
        where: { id: taskId },
      });
      expect(result).toEqual(expectedTask);
    });

    it('should throw NotFoundException if task is not found', async () => {
      const taskId = 'non-existent-id';
      taskRepository.findOne.mockResolvedValue(undefined);

      await expect(service.findOne(taskId)).rejects.toThrowError(
        `Task with ID "${taskId}" not found`,
      );
    });
  });
});
