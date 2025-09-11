'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Task } from '../../types';
import { apiClient } from '../../lib/api-client';
import { config } from '../../lib/config';
import ConfirmModal from './ConfirmModal';

interface TaskActionsProps {
  task: Task;
  onTaskUpdated: () => void;
}

export default function TaskActions({ task, onTaskUpdated }: TaskActionsProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const handleStatusToggle = async () => {
    setIsLoading(true);
    try {
      const newStatus = task.status === 'active' ? 'paused' : 'active';
      await apiClient.patch(`${config.endpoints.tasks}/${task.id}`, { status: newStatus });
      onTaskUpdated();
    } catch (error) {
      console.error('Failed to update task status:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    setIsLoading(true);
    try {
      await apiClient.delete(`${config.endpoints.tasks}/${task.id}`);
      onTaskUpdated();
      setShowDeleteModal(false);
    } catch (error) {
      console.error('Failed to delete task:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const isPaused = task.status === 'paused';
  const isFailed = task.status === 'failed';

  return (
    <>
      <div className="flex items-center space-x-2">
        <button
          onClick={handleStatusToggle}
          disabled={isLoading || isFailed}
          className={`px-3 py-1 text-xs font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
            isPaused
              ? 'text-green-700 bg-green-100 hover:bg-green-200 focus:ring-green-500'
              : 'text-yellow-700 bg-yellow-100 hover:bg-yellow-200 focus:ring-yellow-500'
          }`}
        >
          {isPaused ? 'Resume' : 'Pause'}
        </button>

        <Link
          href={`/tasks/${task.id}`}
          className="px-3 py-1 text-xs font-medium text-blue-700 bg-blue-100 rounded-md hover:bg-blue-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
        >
          Logs
        </Link>

        <button
          onClick={() => setShowDeleteModal(true)}
          disabled={isLoading}
          className="px-3 py-1 text-xs font-medium text-red-700 bg-red-100 rounded-md hover:bg-red-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Delete
        </button>
      </div>

      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDelete}
        title="Delete Task"
        message={`Are you sure you want to delete "${task.name}"? This action cannot be undone and will stop all future executions.`}
        confirmText="Delete"
        type="danger"
      />
    </>
  );
}