import { NotFoundException } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Repository, DeleteResult } from 'typeorm';
import { TaskService } from './task.service';
import { Task, TaskStatus } from './task.entity';
import { TaskLog } from './task-log.entity';
import { QueueService } from '../queue/queue.service';
import { CronJob } from 'cron';

jest.mock('cron', () => {
  return {
    CronJob: jest.fn().mockImplementation((cronTime, onTick) => {
      return {
        start: jest.fn(),
        stop: jest.fn(),
        cronTime,
        onTick,
        nextDate: jest.fn().mockReturnValue({
          toJSDate: jest.fn().mockReturnValue(new Date('2023-12-01T10:05:00.000Z'))
        }),
      };
    }),
  };
});

describe('TaskService', () => {
  let service: TaskService;
  let taskRepository: jest.Mocked<Repository<Task>>;
  let taskLogRepository: jest.Mocked<Repository<TaskLog>>;
  let schedulerRegistry: jest.Mocked<SchedulerRegistry>;
  let queueService: jest.Mocked<QueueService>;

  beforeEach(() => {
    taskRepository = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      preload: jest.fn(),
      delete: jest.fn(),
    } as any;

    taskLogRepository = {
      find: jest.fn(),
    } as any;

    schedulerRegistry = {
      addCronJob: jest.fn(),
      deleteCronJob: jest.fn(),
      doesExist: jest.fn().mockReturnValue(false),
    } as any;

    queueService = {
      enqueueExecution: jest.fn(),
    } as any;

    service = new TaskService(taskRepository, taskLogRepository, schedulerRegistry, queueService);
  });

  describe('create', () => {
    it('should save and add cron job if task is ACTIVE', async () => {
      const dto = {
        name: 'Active',
        schedule: '* * * * *',
        status: TaskStatus.ACTIVE,
      };
      const savedTask = { id: '1', ...dto } as Task;

      taskRepository.create.mockReturnValue(dto as any);
      taskRepository.save.mockResolvedValue(savedTask);

      const result = await service.create(dto as any);

      expect(taskRepository.create).toHaveBeenCalledWith(dto);
      expect(taskRepository.save).toHaveBeenCalledWith(dto);
      expect(schedulerRegistry.addCronJob).toHaveBeenCalled();
      expect(result).toBe(savedTask);
    });

    it('should save without adding cron job if task is PAUSED', async () => {
      const dto = {
        name: 'Paused',
        schedule: '* * * * *',
        status: TaskStatus.PAUSED,
      };
      const savedTask = { id: '2', ...dto } as Task;

      taskRepository.create.mockReturnValue(dto as any);
      taskRepository.save.mockResolvedValue(savedTask);

      await service.create(dto as any);

      expect(schedulerRegistry.addCronJob).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return all tasks', async () => {
      const tasks = [{ id: '1' }] as Task[];
      taskRepository.find.mockResolvedValue(tasks);

      const result = await service.findAll();

      expect(taskRepository.find).toHaveBeenCalled();
      expect(result).toBe(tasks);
    });
  });

  describe('findOne', () => {
    it('should return a task if found', async () => {
      const task = { id: '1' } as Task;
      taskRepository.findOne.mockResolvedValue(task);

      const result = await service.findOne('1');

      expect(taskRepository.findOne).toHaveBeenCalledWith({
        where: { id: '1' },
      });
      expect(result).toBe(task);
    });

    it('should throw NotFoundException if not found', async () => {
      taskRepository.findOne.mockResolvedValue(undefined);

      await expect(service.findOne('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should throw if task not found', async () => {
      taskRepository.findOne.mockResolvedValue(undefined);

      await expect(service.update('x', {} as any)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should update task and replace cron job if schedule changed', async () => {
      const existing = {
        id: '1',
        schedule: '* * * * *',
        status: TaskStatus.ACTIVE,
      } as Task;
      const updated = { ...existing, schedule: '*/5 * * * *' };

      taskRepository.findOne.mockResolvedValue(existing);
      taskRepository.preload.mockResolvedValue(updated);
      taskRepository.save.mockResolvedValue(updated);

      schedulerRegistry.doesExist.mockReturnValue(true);

      const result = await service.update('1', { schedule: updated.schedule });

      expect(schedulerRegistry.deleteCronJob).toHaveBeenCalledWith(`task-${existing.id}`);
      expect(schedulerRegistry.addCronJob).toHaveBeenCalled();
      expect(result).toBe(updated);
    });
  });

  describe('remove', () => {
    it('should delete task and cron job if exists', async () => {
      taskRepository.delete.mockResolvedValue({ affected: 1 } as DeleteResult);
      schedulerRegistry.doesExist.mockReturnValue(true);

      await service.remove('1');

      expect(taskRepository.delete).toHaveBeenCalledWith('1');
      expect(schedulerRegistry.deleteCronJob).toHaveBeenCalledWith('task-1');
    });

    it('should throw if task not found', async () => {
      taskRepository.delete.mockResolvedValue({ affected: 0 } as DeleteResult);

      await expect(service.remove('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('calculateNextRunAt', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should calculate next run time for every 5 minutes', () => {
      const fixedNow = new Date('2023-12-01T10:00:00.000Z');
      jest.setSystemTime(fixedNow);

      const CronJob = require('cron').CronJob;
      CronJob.mockImplementation(() => ({
        nextDate: jest.fn().mockReturnValue({
          toJSDate: jest.fn().mockReturnValue(new Date('2023-12-01T10:05:00.000Z'))
        })
      }));

      const nextRun = (service as any).calculateNextRunAt('*/5 * * * *');

      expect(nextRun).toEqual(new Date('2023-12-01T10:05:00.000Z'));
    });

    it('should calculate next run time for daily at 9 AM', () => {
      const fixedNow = new Date('2023-12-01T08:00:00.000Z'); // Before 9 AM
      jest.setSystemTime(fixedNow);

      const CronJob = require('cron').CronJob;
      CronJob.mockImplementation(() => ({
        nextDate: jest.fn().mockReturnValue({
          toJSDate: jest.fn().mockReturnValue(new Date('2023-12-01T09:00:00.000Z'))
        })
      }));

      const nextRun = (service as any).calculateNextRunAt('0 9 * * *');

      expect(nextRun).toEqual(new Date('2023-12-01T09:00:00.000Z'));
    });

    it('should calculate next run time for daily at 9 AM when already past', () => {
      const fixedNow = new Date('2023-12-01T10:00:00.000Z'); // After 9 AM
      jest.setSystemTime(fixedNow);

      const CronJob = require('cron').CronJob;
      CronJob.mockImplementation(() => ({
        nextDate: jest.fn().mockReturnValue({
          toJSDate: jest.fn().mockReturnValue(new Date('2023-12-02T09:00:00.000Z'))
        })
      }));

      const nextRun = (service as any).calculateNextRunAt('0 9 * * *');

      expect(nextRun).toEqual(new Date('2023-12-02T09:00:00.000Z'));
    });

    it('should calculate next run time for weekly on Monday at 9 AM', () => {
      const fridayNow = new Date('2023-12-01T10:00:00.000Z'); // Friday
      jest.setSystemTime(fridayNow);

      const CronJob = require('cron').CronJob;
      CronJob.mockImplementation(() => ({
        nextDate: jest.fn().mockReturnValue({
          toJSDate: jest.fn().mockReturnValue(new Date('2023-12-04T09:00:00.000Z'))
        })
      }));

      const nextRun = (service as any).calculateNextRunAt('0 9 * * 1'); // Monday

      expect(nextRun).toEqual(new Date('2023-12-04T09:00:00.000Z')); // Next Monday
    });

    it('should handle invalid cron expressions', () => {
      const fixedNow = new Date('2023-12-01T10:00:00.000Z');
      jest.setSystemTime(fixedNow);

      // This method doesn't exist yet - test should fail
      expect(() => (service as any).calculateNextRunAt('invalid-cron')).toThrow();
    });

    it('should return next run in UTC timezone', () => {
      const fixedNow = new Date('2023-12-01T10:00:00.000Z');
      jest.setSystemTime(fixedNow);

      const CronJob = require('cron').CronJob;
      CronJob.mockImplementation(() => ({
        nextDate: jest.fn().mockReturnValue({
          toJSDate: jest.fn().mockReturnValue(new Date('2023-12-01T10:15:00.000Z'))
        })
      }));

      const nextRun = (service as any).calculateNextRunAt('*/15 * * * *');

      expect(nextRun).toEqual(new Date('2023-12-01T10:15:00.000Z'));
      expect(nextRun.toISOString()).toBe('2023-12-01T10:15:00.000Z'); // Should be UTC
    });
  });
});
