import { Injectable } from '@nestjs/common';

@Injectable()
export class BackoffService {
  private readonly BASE_DELAY_MS = 60000; // 60 seconds
  private readonly BACKOFF_FACTOR = 2;
  private readonly JITTER_PERCENT = 0.1; // ±10%
  private readonly MAX_DELAY_MS = 600000; // 10 minutes
  private readonly MAX_RETRY_AFTER_MS = 3600000; // 1 hour cap for retry-after

  /**
   * Calculate exponential backoff delay with jitter
   * Formula: BASE_DELAY * (FACTOR ^ retryCount) * (1 ± JITTER)
   */
  calculateDelay(retryCount: number): number {
    // Calculate base exponential delay
    const baseDelay = this.BASE_DELAY_MS * Math.pow(this.BACKOFF_FACTOR, retryCount);
    
    // Apply jitter: ±10% random variation
    const jitterRange = baseDelay * this.JITTER_PERCENT;
    const jitter = (Math.random() * 2 - 1) * jitterRange; // Random between -jitterRange and +jitterRange
    const delayWithJitter = baseDelay + jitter;
    
    // Cap at maximum delay
    return Math.min(delayWithJitter, this.MAX_DELAY_MS);
  }

  /**
   * Parse retry-after header value
   * Supports both seconds (integer) and HTTP-date format
   * Returns delay in milliseconds, or null if invalid/unparseable
   */
  parseRetryAfter(retryAfterHeader: string | null | undefined): number | null {
    if (!retryAfterHeader || typeof retryAfterHeader !== 'string') {
      return null;
    }

    // Try parsing as seconds (integer)
    const secondsValue = parseInt(retryAfterHeader, 10);
    if (!isNaN(secondsValue) && secondsValue > 0) {
      const delayMs = secondsValue * 1000;
      // Cap at reasonable bounds (1 hour)
      return Math.min(delayMs, this.MAX_RETRY_AFTER_MS);
    }

    // Try parsing as HTTP-date format
    try {
      const retryDate = new Date(retryAfterHeader);
      if (isNaN(retryDate.getTime())) {
        return null;
      }
      
      const now = new Date();
      const delayMs = retryDate.getTime() - now.getTime();
      
      if (delayMs <= 0) {
        return null; // Date is in the past
      }
      
      // Cap at reasonable bounds (1 hour)
      return Math.min(delayMs, this.MAX_RETRY_AFTER_MS);
    } catch (error) {
      return null;
    }
  }

  /**
   * Get the next retry delay, preferring retry-after header over exponential backoff
   */
  getNextRetryDelay(retryCount: number, retryAfterHeader?: string | null): number {
    // First try to use retry-after header if provided
    if (retryAfterHeader) {
      const retryAfterDelay = this.parseRetryAfter(retryAfterHeader);
      if (retryAfterDelay !== null) {
        return retryAfterDelay;
      }
    }
    
    // Fallback to exponential backoff
    return this.calculateDelay(retryCount);
  }

  /**
   * Determine if a request should be retried based on HTTP status and retry count
   */
  shouldRetry(httpStatus: number | null | undefined, retryCount: number, maxRetry: number): boolean {
    // Check if we've exceeded max retries
    if (retryCount >= maxRetry) {
      return false;
    }

    // Handle network timeouts/connection errors (no HTTP status)
    if (httpStatus === null || httpStatus === undefined) {
      return true;
    }

    // Retry on 5xx server errors
    if (httpStatus >= 500 && httpStatus < 600) {
      return true;
    }

    // Retry on 429 rate limiting
    if (httpStatus === 429) {
      return true;
    }

    // Don't retry on 2xx success, 3xx redirects, or 4xx client errors (except 429)
    return false;
  }
}