'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Task, TaskLog } from '../../../types';
import { apiClient, ApiClientError } from '../../../lib/api-client';
import { config } from '../../../lib/config';
import { formatDateTime, formatRelativeTime, maskWebhookUrl } from '../../../lib/utils';
import StatusChip from '../../(components)/StatusChip';

export default function TaskLogPage() {
  const params = useParams();
  const taskId = params.id as string;
  
  const [task, setTask] = useState<Task | null>(null);
  const [logs, setLogs] = useState<TaskLog[]>([]);
  const [filteredLogs, setFilteredLogs] = useState<TaskLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(new Set());

  const fetchTaskAndLogs = useCallback(async () => {
    try {
      const [taskData, logsData] = await Promise.all([
        apiClient.get<Task>(`${config.endpoints.tasks}/${taskId}`),
        apiClient.get<TaskLog[]>(`${config.endpoints.tasks}/${taskId}/logs`)
      ]);

      setTask(taskData);
      setLogs(logsData);
      setError(null);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('An unexpected error occurred');
      }
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    if (taskId) {
      fetchTaskAndLogs();
    }
  }, [taskId, fetchTaskAndLogs]);

  useEffect(() => {
    let filtered = logs;
    
    if (statusFilter !== 'all') {
      filtered = filtered.filter(log => log.status === statusFilter);
    }
    
    setFilteredLogs(filtered);
  }, [logs, statusFilter]);

  const toggleLogExpansion = (logId: string) => {
    const newExpanded = new Set(expandedLogs);
    if (newExpanded.has(logId)) {
      newExpanded.delete(logId);
    } else {
      newExpanded.add(logId);
    }
    setExpandedLogs(newExpanded);
  };

  const maskMessageContent = (message: string): string => {
    return message.replace(/https?:\/\/[^\s]+/g, (url) => maskWebhookUrl(url));
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="h-4 bg-gray-200 rounded w-1/2 mb-8"></div>
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="bg-white p-4 rounded-lg shadow-md">
                <div className="h-4 bg-gray-200 rounded w-1/4 mb-2"></div>
                <div className="h-3 bg-gray-200 rounded w-1/2"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded" role="alert">
          Error: {error}
        </div>
        <Link href="/tasks" className="text-indigo-600 hover:text-indigo-800 mt-4 inline-block">
          ← Back to Tasks
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="mb-6">
        <Link href="/" className="text-indigo-600 hover:text-indigo-800 mb-4 inline-block">
          ← Back to Dashboard
        </Link>
        
        {task && (
          <div className="bg-white p-6 rounded-lg shadow-md mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900 mb-2">{task.name}</h1>
                <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                  <span className="font-mono">{task.schedule}</span>
                  <StatusChip status={task.status} />
                  {task.nextRunAt && (
                    <span>Next: {formatRelativeTime(task.nextRunAt)}</span>
                  )}
                  {task.lastRunAt && (
                    <span>Last: {formatRelativeTime(task.lastRunAt)}</span>
                  )}
                </div>
              </div>
              <div className="mt-4 sm:mt-0">
                <span className="text-sm text-gray-500">
                  Webhook: {maskWebhookUrl(task.webhookUrl)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h2 className="text-lg font-semibold text-gray-900">Execution Logs</h2>
            
            <div className="flex items-center space-x-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              >
                <option value="all">All Status</option>
                <option value="success">Success</option>
                <option value="failure">Failure</option>
              </select>
              
              <button
                onClick={fetchTaskAndLogs}
                className="px-3 py-2 text-sm font-medium text-indigo-700 bg-indigo-100 rounded-md hover:bg-indigo-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              >
                Refresh
              </button>
            </div>
          </div>
        </div>
        
        {loading ? (
          <div className="p-6">
            <div className="animate-pulse space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center space-x-4">
                  <div className="h-4 bg-gray-200 rounded w-24"></div>
                  <div className="h-4 bg-gray-200 rounded flex-1"></div>
                  <div className="h-6 bg-gray-200 rounded w-16"></div>
                </div>
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="p-6">
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded" role="alert">
              Error: {error}
            </div>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-6 text-center text-gray-500">
            {logs.length === 0 
              ? 'No execution logs found for this task.' 
              : 'No logs match your filter criteria.'
            }
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {filteredLogs.map((log) => (
              <div key={log.id} className="p-6 hover:bg-gray-50">
                <div className="flex items-start space-x-4">
                  <div className="flex-shrink-0 mt-1">
                    <StatusChip status={log.status} size="sm" />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="flex items-center space-x-4">
                        <p className="text-sm font-medium text-gray-900">
                          {formatDateTime(log.executionTime)}
                        </p>
                        <span className="text-xs text-gray-500">
                          {formatRelativeTime(log.executionTime)}
                        </span>
                      </div>
                      
                      <div className="flex items-center space-x-4 text-xs text-gray-500">
                        {log.retryCount > 0 && (
                          <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded">
                            Retry {log.retryCount}
                          </span>
                        )}
                        {log.httpStatus && (
                          <span className={`px-2 py-1 rounded ${
                            log.httpStatus >= 200 && log.httpStatus < 300
                              ? 'bg-green-100 text-green-800'
                              : 'bg-red-100 text-red-800'
                          }`}>
                            HTTP {log.httpStatus}
                          </span>
                        )}
                        <button
                          onClick={() => toggleLogExpansion(log.id)}
                          className="text-indigo-600 hover:text-indigo-800 font-medium"
                        >
                          {expandedLogs.has(log.id) ? 'Hide Details' : 'Show Details'}
                        </button>
                      </div>
                    </div>
                    
                    {expandedLogs.has(log.id) && (
                      <div className="mt-4 space-y-3">
                        {log.message && (
                          <div>
                            <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                              Message
                            </h4>
                            <p className="text-sm text-gray-600 font-mono bg-gray-50 p-3 rounded border">
                              {maskMessageContent(log.message)}
                            </p>
                          </div>
                        )}
                        
                        {log.responseBody != null && (
                          <div>
                            <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                              Response Body
                            </h4>
                            <pre className="text-sm text-gray-600 font-mono bg-gray-50 p-3 rounded border overflow-auto max-h-40">
                              {(() => {
                                const body = log.responseBody;
                                return typeof body === 'string' 
                                  ? maskMessageContent(body)
                                  : JSON.stringify(body, null, 2);
                              })()}
                            </pre>
                          </div>
                        )}
                        
                        <div className="text-xs text-gray-500 pt-2 border-t border-gray-200">
                          Execution ID: {log.id} • Created: {formatDateTime(log.createdAt)}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}