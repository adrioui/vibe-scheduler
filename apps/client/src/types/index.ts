export interface Task {
  id: string;
  name: string;
  schedule: string;
  webhookUrl: string;
  payload?: unknown;
  maxRetry: number;
  status: 'active' | 'paused' | 'failed';
  nextRunAt?: string;
  lastRunAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskLog {
  id: string;
  taskId: string;
  executionTime: string;
  status: 'success' | 'failure';
  httpStatus?: number;
  responseBody?: unknown;
  retryCount: number;
  message?: string;
  createdAt: string;
}

export interface DashboardMetrics {
  totalTasks: number;
  activeTasks: number;
  pausedTasks: number;
  failedTasks: number;
  executionsLast24h: number;
  successRate?: number;
  avgExecutionTime?: number;
  recentFailures?: TaskLog[];
}

export interface CreateTaskRequest {
  name: string;
  schedule: string;
  webhookUrl: string;
  payload?: unknown;
  maxRetry?: number;
}

export interface UpdateTaskRequest {
  name?: string;
  schedule?: string;
  webhookUrl?: string;
  payload?: unknown;
  maxRetry?: number;
  status?: 'active' | 'paused';
}