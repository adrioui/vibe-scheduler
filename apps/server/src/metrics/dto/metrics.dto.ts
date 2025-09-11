export interface DashboardMetricsDto {
  totalTasks: number;
  activeTasks: number;
  pausedTasks: number;
  failedTasks: number;
  executionsLast24h: number;
  successRate?: number | null;
  avgExecutionTime?: number | null;
  recentFailures?: RecentFailureDto[];
}

export interface RecentFailureDto {
  id: string;
  taskId: string;
  executionTime: string; // ISO string
  status: 'failure';
  httpStatus?: number | null;
  retryCount: number;
  message?: string | null;
  createdAt: string; // ISO string
}