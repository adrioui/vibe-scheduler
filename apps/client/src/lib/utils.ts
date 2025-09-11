import { format, formatDistanceToNow } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function maskWebhookUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    const path = urlObj.pathname;
    const last4 = path.length > 4 ? path.slice(-4) : path;
    return `${urlObj.protocol}//${urlObj.host}/***${last4}`;
  } catch {
    return url.length > 8 ? `***${url.slice(-4)}` : '***';
  }
}

export function validateCronExpression(expression: string): { isValid: boolean; error?: string } {
  if (!expression.trim()) {
    return { isValid: false, error: 'Schedule is required' };
  }

  // Basic but effective cron validation
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) {
    return { 
      isValid: false, 
      error: 'Invalid cron expression. Must have exactly 5 fields: minute hour day month weekday' 
    };
  }

  if (parts.some(part => !part)) {
    return { 
      isValid: false, 
      error: 'Invalid cron expression. All fields must be specified' 
    };
  }

  // Validate each field format
  const [minute, hour, day, month, weekday] = parts;
  
  // Simple pattern validation for common cron syntax
  const cronPattern = /^(\*|\d+|\d+-\d+|\*\/\d+|\d+(,\d+)*)$/;
  
  if (!cronPattern.test(minute) || !cronPattern.test(hour) || 
      !cronPattern.test(day) || !cronPattern.test(month) || 
      !cronPattern.test(weekday)) {
    return { 
      isValid: false, 
      error: 'Invalid cron syntax. Use numbers, *, /, - or , characters' 
    };
  }

  // Basic range validation
  if (minute !== '*' && !/^(\*\/\d+|\d+(-\d+)?(,\d+(-\d+)?)*|\*)$/.test(minute)) {
    return { isValid: false, error: 'Invalid minute field (0-59)' };
  }
  
  if (hour !== '*' && !/^(\*\/\d+|\d+(-\d+)?(,\d+(-\d+)?)*|\*)$/.test(hour)) {
    return { isValid: false, error: 'Invalid hour field (0-23)' };
  }

  return { isValid: true };
}

export function validateJsonPayload(payload: string): { isValid: boolean; error?: string; parsed?: unknown } {
  if (!payload.trim()) {
    return { isValid: false, error: 'JSON payload is required' };
  }

  try {
    const parsed = JSON.parse(payload);
    return { isValid: true, parsed };
  } catch {
    return { 
      isValid: false, 
      error: 'Invalid JSON format' 
    };
  }
}

export function formatDateTime(dateString: string): string {
  return format(new Date(dateString), 'PPpp');
}

export function formatRelativeTime(dateString: string): string {
  return formatDistanceToNow(new Date(dateString), { addSuffix: true });
}