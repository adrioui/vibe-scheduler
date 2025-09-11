const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const API_KEY = process.env.NEXT_PUBLIC_API_KEY || 'dev-api-key';

export const config = {
  apiBaseUrl: API_BASE_URL,
  apiKey: API_KEY,
  endpoints: {
    tasks: '/api/tasks',
    metrics: '/api/metrics/summary',
    health: '/api/health',
  },
} as const;