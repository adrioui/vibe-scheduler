'use client';

import { useState, useEffect } from 'react';
import { DashboardMetrics } from '../../types';
import { apiClient, ApiClientError } from '../../lib/api-client';
import { config } from '../../lib/config';
import { formatRelativeTime } from '../../lib/utils';
import StatusChip from './StatusChip';

export default function DashboardSummary() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const data = await apiClient.get<DashboardMetrics>(config.endpoints.metrics);
        setMetrics(data);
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
    };

    fetchMetrics();
    
    const interval = setInterval(fetchMetrics, 30000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-white p-6 rounded-lg shadow-md animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/2 mb-4"></div>
              <div className="h-8 bg-gray-200 rounded w-1/3"></div>
            </div>
          ))}
        </div>
        <div className="bg-white p-6 rounded-lg shadow-md animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-4 bg-gray-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-8" role="alert">
        Error loading dashboard metrics: {error}
      </div>
    );
  }

  if (!metrics) return null;

  const successRate = metrics.successRate 
    ? `${Math.round(metrics.successRate * 100)}%` 
    : 'N/A';

  return (
    <div className="space-y-8">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-blue-500">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Total Tasks</h3>
          <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.totalTasks}</p>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-green-500">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Active Tasks</h3>
          <p className="text-3xl font-bold text-green-600 mt-2">{metrics.activeTasks}</p>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-yellow-500">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Paused Tasks</h3>
          <p className="text-3xl font-bold text-yellow-600 mt-2">{metrics.pausedTasks}</p>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-red-500">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Failed Tasks</h3>
          <p className="text-3xl font-bold text-red-600 mt-2">{metrics.failedTasks}</p>
        </div>
      </div>

      {/* Additional Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Executions (24h)</h3>
          <p className="text-2xl font-bold text-gray-900 mt-2">{metrics.executionsLast24h}</p>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Success Rate</h3>
          <p className="text-2xl font-bold text-gray-900 mt-2">{successRate}</p>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Avg Execution Time</h3>
          <p className="text-2xl font-bold text-gray-900 mt-2">
            {metrics.avgExecutionTime ? `${Math.round(metrics.avgExecutionTime)}ms` : 'N/A'}
          </p>
        </div>
      </div>

      {/* Recent Failures */}
      {metrics.recentFailures && metrics.recentFailures.length > 0 && (
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">Recent Failures</h3>
          </div>
          <div className="divide-y divide-gray-200">
            {metrics.recentFailures.slice(0, 5).map((failure) => (
              <div key={failure.id} className="p-4 hover:bg-gray-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <StatusChip status="failure" size="sm" />
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        Task ID: {failure.taskId}
                      </p>
                      <p className="text-sm text-gray-500">
                        {formatRelativeTime(failure.executionTime)} • Retry {failure.retryCount}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-900">
                      HTTP {failure.httpStatus || 'N/A'}
                    </p>
                  </div>
                </div>
                {failure.message && (
                  <p className="mt-2 text-sm text-gray-600 bg-gray-50 p-2 rounded font-mono">
                    {failure.message.length > 100 
                      ? `${failure.message.substring(0, 100)}...` 
                      : failure.message
                    }
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
