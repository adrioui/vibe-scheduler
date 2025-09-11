import { config } from './config';

export interface ApiError {
  error: string;
  code?: string;
}

export class ApiClientError extends Error {
  constructor(
    message: string, 
    public statusCode: number, 
    public apiError?: ApiError
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${config.apiBaseUrl}${endpoint}`;
  
  const defaultHeaders = {
    'Content-Type': 'application/json',
    'x-api-key': config.apiKey,
  };

  const response = await fetch(url, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  });

  if (!response.ok) {
    let apiError: ApiError;
    try {
      apiError = await response.json();
    } catch {
      apiError = { error: `HTTP ${response.status}: ${response.statusText}` };
    }
    
    throw new ApiClientError(
      apiError.error || `Request failed with status ${response.status}`,
      response.status,
      apiError
    );
  }

  return response.json();
}

export const apiClient = {
  get: <T>(endpoint: string) => apiRequest<T>(endpoint),
  
  post: <T>(endpoint: string, data: unknown) =>
    apiRequest<T>(endpoint, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
    
  patch: <T>(endpoint: string, data: unknown) =>
    apiRequest<T>(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
    
  delete: <T>(endpoint: string) =>
    apiRequest<T>(endpoint, { method: 'DELETE' }),
};
