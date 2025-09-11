'use client';

import { useState } from 'react';
import { apiClient, ApiClientError } from '../../lib/api-client';
import { config } from '../../lib/config';
import { validateCronExpression, validateJsonPayload, maskWebhookUrl } from '../../lib/utils';
import { CreateTaskRequest } from '../../types';

interface FormErrors {
  name?: string;
  schedule?: string;
  webhookUrl?: string;
  payload?: string;
  maxRetry?: string;
}

export default function CreateTaskForm() {
  const [name, setName] = useState('');
  const [schedule, setSchedule] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [payload, setPayload] = useState('{\n  "message": "Hello from scheduler!"\n}');
  const [maxRetry, setMaxRetry] = useState('3');
  const [errors, setErrors] = useState<FormErrors>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!name.trim()) {
      newErrors.name = 'Task name is required';
    }

    const cronValidation = validateCronExpression(schedule);
    if (!cronValidation.isValid) {
      newErrors.schedule = cronValidation.error;
    }

    if (!webhookUrl.trim()) {
      newErrors.webhookUrl = 'Webhook URL is required';
    } else {
      try {
        new URL(webhookUrl);
      } catch {
        newErrors.webhookUrl = 'Please enter a valid URL';
      }
    }

    const payloadValidation = validateJsonPayload(payload);
    if (!payloadValidation.isValid) {
      newErrors.payload = payloadValidation.error;
    }

    const maxRetryNum = parseInt(maxRetry);
    if (isNaN(maxRetryNum) || maxRetryNum < 0 || maxRetryNum > 10) {
      newErrors.maxRetry = 'Max retries must be a number between 0 and 10';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError(null);
    setSuccess(null);

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);

    const payloadValidation = validateJsonPayload(payload);
    const taskData: CreateTaskRequest = {
      name,
      schedule,
      webhookUrl,
      payload: payloadValidation.parsed,
      maxRetry: parseInt(maxRetry),
    };

    try {
      await apiClient.post(config.endpoints.tasks, taskData);
      setSuccess('Task created successfully!');
      setName('');
      setSchedule('');
      setWebhookUrl('');
      setPayload('{\n  "message": "Hello from scheduler!"\n}');
      setMaxRetry('3');
      setErrors({});
    } catch (err) {
      if (err instanceof ApiClientError) {
        setGlobalError(err.message);
      } else {
        setGlobalError('An unexpected error occurred.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto mt-10 p-6 bg-white rounded-lg shadow-md">
      <h2 className="text-2xl font-bold mb-6 text-center text-gray-800">Create New Task</h2>
      
      {globalError && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-4" role="alert">
          {globalError}
        </div>
      )}
      
      {success && (
        <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded relative mb-4" role="alert">
          {success}
        </div>
      )}
      
      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label htmlFor="name" className="block text-sm font-medium text-gray-700">Task Name</label>
          <input
            type="text"
            id="name"
            className={`mt-1 block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm ${
              errors.name ? 'border-red-300' : 'border-gray-300'
            }`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isSubmitting}
          />
          {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name}</p>}
        </div>

        <div>
          <label htmlFor="schedule" className="block text-sm font-medium text-gray-700">
            Cron Schedule
          </label>
          <input
            type="text"
            id="schedule"
            className={`mt-1 block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm font-mono ${
              errors.schedule ? 'border-red-300' : 'border-gray-300'
            }`}
            value={schedule}
            onChange={(e) => setSchedule(e.target.value)}
            placeholder="*/5 * * * *"
            disabled={isSubmitting}
          />
          {errors.schedule && <p className="mt-1 text-sm text-red-600">{errors.schedule}</p>}
          <p className="mt-1 text-xs text-gray-500">
            Format: minute hour day month weekday. Examples: &quot;*/5 * * * *&quot; (every 5 min), &quot;0 9 * * 1-5&quot; (9 AM weekdays)
          </p>
        </div>

        <div>
          <label htmlFor="webhookUrl" className="block text-sm font-medium text-gray-700">Webhook URL</label>
          <input
            type="url"
            id="webhookUrl"
            className={`mt-1 block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm ${
              errors.webhookUrl ? 'border-red-300' : 'border-gray-300'
            }`}
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://discord.com/api/webhooks/..."
            disabled={isSubmitting}
          />
          {errors.webhookUrl && <p className="mt-1 text-sm text-red-600">{errors.webhookUrl}</p>}
          {webhookUrl && (
            <p className="mt-1 text-xs text-gray-500">
              Preview: {maskWebhookUrl(webhookUrl)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="maxRetry" className="block text-sm font-medium text-gray-700">Max Retries</label>
          <input
            type="number"
            id="maxRetry"
            min="0"
            max="10"
            className={`mt-1 block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm ${
              errors.maxRetry ? 'border-red-300' : 'border-gray-300'
            }`}
            value={maxRetry}
            onChange={(e) => setMaxRetry(e.target.value)}
            disabled={isSubmitting}
          />
          {errors.maxRetry && <p className="mt-1 text-sm text-red-600">{errors.maxRetry}</p>}
          <p className="mt-1 text-xs text-gray-500">Number of retry attempts on failure (0-10)</p>
        </div>

        <div>
          <label htmlFor="payload" className="block text-sm font-medium text-gray-700">JSON Payload</label>
          <textarea
            id="payload"
            rows={8}
            className={`mt-1 block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm font-mono ${
              errors.payload ? 'border-red-300' : 'border-gray-300'
            }`}
            value={payload}
            onChange={(e) => setPayload(e.target.value)}
            disabled={isSubmitting}
          ></textarea>
          {errors.payload && <p className="mt-1 text-sm text-red-600">{errors.payload}</p>}
          <p className="mt-1 text-xs text-gray-500">
            Valid JSON object to send to the webhook. For Discord: {`{"content": "Your message"}`}
          </p>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? 'Creating...' : 'Create Task'}
        </button>
      </form>
    </div>
  );
}
