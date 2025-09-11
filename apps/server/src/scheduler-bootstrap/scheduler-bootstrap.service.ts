// scheduler-bootstrap.service.ts - Fix the bootstrap service
import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { TaskService } from '../task/task.service';
import { Task, TaskStatus } from '../task/task.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QueueService } from '../queue/queue.service';

@Injectable()
export class SchedulerBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(SchedulerBootstrapService.name);

  constructor(
    private readonly taskService: TaskService,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    private readonly queueService: QueueService,
  ) {}

  async onModuleInit() {
    this.logger.log('Initializing scheduler bootstrap...');
    const activeTasks = await this.taskRepository.find({
      where: { status: TaskStatus.ACTIVE },
    });

    for (const task of activeTasks) {
      try {
        this.logger.debug(
          `Re-registering cron job for task: ${task.name} (ID: ${task.id})`,
        );
        // Use the public method instead of private one
        this.taskService.addCronJobForExistingTask(task);
      } catch (error) {
        this.logger.error(
          `Failed to bootstrap task ${task.id} (${task.name}): ${error.message}. Skipping.`,
        );
        // Optionally, mark the task as failed if it has invalid cron
        if (error.message.includes('Invalid cron expression')) {
          this.logger.warn(`Marking task ${task.id} as FAILED due to invalid cron expression.`);
          await this.taskRepository.update(task.id, { status: TaskStatus.FAILED });
        }
      }
    }
    this.logger.log('Scheduler bootstrap complete.');
  }

  /**
   * Find tasks that are due for execution using UTC-based due selection
   * with pessimistic write lock to prevent duplicate dispatch
   */
  async findDueTasks(): Promise<Task[]> {
    const now = new Date();
    
    return this.taskRepository
      .createQueryBuilder('task')
      .where('task.status = :status', { status: TaskStatus.ACTIVE })
      .andWhere('task.nextRunAt <= :now', { now })
      .setLock('pessimistic_write_or_fail')
      .getMany();
  }

  /**
   * Update the next_run_at field for a task based on its cron schedule
   */
  async updateNextRunAt(task: Task): Promise<void> {
    const nextRunAt = this.taskService.calculateNextRunAt(task.schedule);
    await this.taskRepository.update(task.id, { nextRunAt });
  }

  /**
   * Process all due tasks: find them, enqueue for execution, and update next_run_at
   * Returns the number of tasks processed
   */
  async scheduleDueTasks(): Promise<number> {
    try {
      const dueTasks = await this.findDueTasks();
      
      if (dueTasks.length === 0) {
        return 0;
      }

      let processedCount = 0;

      for (const task of dueTasks) {
        try {
          // Enqueue the task for execution
          await this.queueService.enqueueExecution(task.id, task.maxRetry);
          
          // Update the next run time
          await this.updateNextRunAt(task);
          
          processedCount++;
          
          this.logger.debug(
            `Scheduled task "${task.name}" (ID: ${task.id}) for execution`,
          );
        } catch (error) {
          this.logger.error(
            `Failed to schedule task ${task.id} (${task.name}): ${error.message}`,
            error.stack,
          );
          // Continue with other tasks even if one fails
        }
      }

      this.logger.log(
        `Processed ${processedCount}/${dueTasks.length} due tasks`,
      );
      
      return processedCount;
    } catch (error) {
      this.logger.error(
        `Failed to schedule due tasks: ${error.message}`,
        error.stack,
      );
      return 0;
    }
  }
}
