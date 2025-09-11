import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { Task, TaskStatus } from '../task/task.entity';
import { TaskLog, TaskLogStatus } from '../task/task-log.entity';
import { DashboardMetricsDto, RecentFailureDto } from './dto/metrics.dto';

@Injectable()
export class MetricsService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(TaskLog)
    private readonly taskLogRepository: Repository<TaskLog>,
  ) {}

  async getSummary(): Promise<DashboardMetricsDto> {
    // Calculate 24-hour window
    const windowStart = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Get task counts by status
    const [totalTasks, activeTasks, pausedTasks, failedTasks] = await Promise.all([
      this.taskRepository.count(),
      this.taskRepository.count({ where: { status: TaskStatus.ACTIVE } }),
      this.taskRepository.count({ where: { status: TaskStatus.PAUSED } }),
      this.taskRepository.count({ where: { status: TaskStatus.FAILED } }),
    ]);

    // Get execution metrics for last 24 hours
    const last24hLogs = await this.taskLogRepository.find({
      where: {
        executionTime: MoreThanOrEqual(windowStart),
      },
      relations: ['task'],
      order: { executionTime: 'DESC' },
    });

    const executionsLast24h = last24hLogs.length;

    // Calculate success rate
    let successRate: number | null = null;
    if (executionsLast24h > 0) {
      const successes = last24hLogs.filter(log => log.status === TaskLogStatus.SUCCESS).length;
      const failures = last24hLogs.filter(log => log.status === TaskLogStatus.FAILURE).length;
      const totalAttempts = successes + failures;
      
      if (totalAttempts > 0) {
        successRate = Number((successes / totalAttempts).toFixed(4));
      }
    }

    // Calculate average execution time (only for logs with response time)
    let avgExecutionTime: number | null = null;
    const logsWithResponseTime = last24hLogs.filter(log => 
      log.responseTimeMs !== null && log.responseTimeMs !== undefined
    );
    
    if (logsWithResponseTime.length > 0) {
      const totalResponseTime = logsWithResponseTime.reduce(
        (sum, log) => sum + (log.responseTimeMs || 0), 
        0
      );
      avgExecutionTime = Math.round(totalResponseTime / logsWithResponseTime.length);
    }

    // Get recent failures (up to 10 most recent failure logs in last 24h)
    const recentFailureLogs = last24hLogs
      .filter(log => log.status === TaskLogStatus.FAILURE)
      .slice(0, 10);

    const recentFailures: RecentFailureDto[] = recentFailureLogs.map(log => ({
      id: log.id,
      taskId: log.task.id,
      executionTime: log.executionTime.toISOString(),
      status: 'failure' as const,
      httpStatus: log.httpStatus,
      retryCount: log.retryCount,
      message: log.message,
      createdAt: log.createdAt.toISOString(),
    }));

    return {
      totalTasks,
      activeTasks,
      pausedTasks,
      failedTasks,
      executionsLast24h,
      successRate,
      avgExecutionTime,
      recentFailures,
    };
  }
}