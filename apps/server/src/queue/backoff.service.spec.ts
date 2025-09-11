import { Test, TestingModule } from '@nestjs/testing';
import { BackoffService } from './backoff.service';

describe('BackoffService', () => {
  let service: BackoffService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [BackoffService],
    }).compile();

    service = module.get<BackoffService>(BackoffService);
  });

  describe('calculateDelay', () => {
    it('should calculate exponential backoff with base 60s, factor 2', () => {
      // Base: 60s, Factor: 2 with ±10% jitter
      const delay0 = (service as any).calculateDelay(0);
      const delay1 = (service as any).calculateDelay(1);
      const delay2 = (service as any).calculateDelay(2);
      const delay3 = (service as any).calculateDelay(3);

      // Check that delays are in expected ranges (base ± 10%)
      expect(delay0).toBeGreaterThanOrEqual(54000); // 60000 - 10%
      expect(delay0).toBeLessThanOrEqual(66000); // 60000 + 10%

      expect(delay1).toBeGreaterThanOrEqual(108000); // 120000 - 10%
      expect(delay1).toBeLessThanOrEqual(132000); // 120000 + 10%

      expect(delay2).toBeGreaterThanOrEqual(216000); // 240000 - 10%
      expect(delay2).toBeLessThanOrEqual(264000); // 240000 + 10%

      expect(delay3).toBeGreaterThanOrEqual(432000); // 480000 - 10%
      expect(delay3).toBeLessThanOrEqual(528000); // 480000 + 10%
    });

    it('should apply jitter of ±10%', () => {
      // Multiple calls should return different values within jitter range
      const delays = [];
      for (let i = 0; i < 10; i++) {
        delays.push((service as any).calculateDelay(1));
      }

      // Base delay for retry 1 is 120000ms
      // With ±10% jitter: min = 108000ms, max = 132000ms
      const allInRange = delays.every(delay => delay >= 108000 && delay <= 132000);
      expect(allInRange).toBe(true);

      // Should have some variance (not all the same value)
      const uniqueDelays = new Set(delays);
      expect(uniqueDelays.size).toBeGreaterThan(1);
    });

    it('should cap delay at 10 minutes (600000ms)', () => {
      // Test large retry counts to ensure cap is enforced
      // This method doesn't exist yet - test should fail
      expect((service as any).calculateDelay(10)).toBeLessThanOrEqual(600000);
      expect((service as any).calculateDelay(15)).toBeLessThanOrEqual(600000);
      expect((service as any).calculateDelay(20)).toBeLessThanOrEqual(600000);
    });

    it('should handle retry count 0', () => {
      // First retry should use base delay of 60s
      // This method doesn't exist yet - test should fail
      const delay = (service as any).calculateDelay(0);
      expect(delay).toBeGreaterThanOrEqual(54000); // 60s - 10%
      expect(delay).toBeLessThanOrEqual(66000); // 60s + 10%
    });
  });

  describe('parseRetryAfter', () => {
    it('should parse retry-after header in seconds', () => {
      // This method doesn't exist yet - test should fail
      expect((service as any).parseRetryAfter('120')).toBe(120000); // 120s -> 120000ms
      expect((service as any).parseRetryAfter('5')).toBe(5000); // 5s -> 5000ms
      expect((service as any).parseRetryAfter('300')).toBe(300000); // 300s -> 300000ms
    });

    it('should parse retry-after header in HTTP-date format', () => {
      const fixedNow = new Date('2023-12-01T10:00:00.000Z');
      jest.useFakeTimers();
      jest.setSystemTime(fixedNow);

      // HTTP-date format: future date
      const futureDate = 'Fri, 01 Dec 2023 10:02:00 GMT'; // 2 minutes later
      
      // This method doesn't exist yet - test should fail
      expect((service as any).parseRetryAfter(futureDate)).toBe(120000); // 2 minutes = 120000ms

      jest.useRealTimers();
    });

    it('should handle invalid retry-after values', () => {
      // This method doesn't exist yet - test should fail
      expect((service as any).parseRetryAfter('invalid')).toBeNull();
      expect((service as any).parseRetryAfter('')).toBeNull();
      expect((service as any).parseRetryAfter(null)).toBeNull();
      expect((service as any).parseRetryAfter(undefined)).toBeNull();
    });

    it('should cap retry-after at reasonable bounds (1 hour)', () => {
      const fixedNow = new Date('2023-12-01T10:00:00.000Z');
      jest.useFakeTimers();
      jest.setSystemTime(fixedNow);

      // Very long delay
      // This method doesn't exist yet - test should fail
      expect((service as any).parseRetryAfter('7200')).toBe(3600000); // Capped at 1 hour
      
      // Future date more than 1 hour away
      const distantFuture = 'Fri, 01 Dec 2023 12:00:00 GMT'; // 2 hours later
      expect((service as any).parseRetryAfter(distantFuture)).toBe(3600000); // Capped at 1 hour

      jest.useRealTimers();
    });
  });

  describe('getNextRetryDelay', () => {
    it('should use exponential backoff when no retry-after header', () => {
      // This method doesn't exist yet - test should fail
      const delay = (service as any).getNextRetryDelay(2, null);
      
      // Should be around 240s ± 10% jitter
      expect(delay).toBeGreaterThanOrEqual(216000); // 240s - 10%
      expect(delay).toBeLessThanOrEqual(264000); // 240s + 10%
    });

    it('should use retry-after header when provided (seconds)', () => {
      // This method doesn't exist yet - test should fail
      const delay = (service as any).getNextRetryDelay(5, '180');
      
      expect(delay).toBe(180000); // 180s from retry-after header
    });

    it('should use retry-after header when provided (HTTP-date)', () => {
      const fixedNow = new Date('2023-12-01T10:00:00.000Z');
      jest.useFakeTimers();
      jest.setSystemTime(fixedNow);

      const futureDate = 'Fri, 01 Dec 2023 10:05:00 GMT'; // 5 minutes later
      
      // This method doesn't exist yet - test should fail
      const delay = (service as any).getNextRetryDelay(3, futureDate);
      
      expect(delay).toBe(300000); // 5 minutes = 300000ms

      jest.useRealTimers();
    });

    it('should fallback to exponential backoff if retry-after is invalid', () => {
      // This method doesn't exist yet - test should fail
      const delay = (service as any).getNextRetryDelay(1, 'invalid-header');
      
      // Should fallback to exponential backoff for retry 1 (120s ± 10%)
      expect(delay).toBeGreaterThanOrEqual(108000);
      expect(delay).toBeLessThanOrEqual(132000);
    });

    it('should prefer retry-after over exponential backoff when both available', () => {
      // This method doesn't exist yet - test should fail
      const delay = (service as any).getNextRetryDelay(10, '30'); // Large retry count, short retry-after
      
      expect(delay).toBe(30000); // Should use retry-after (30s), not exponential backoff
    });
  });

  describe('shouldRetry', () => {
    it('should allow retry for 5xx status codes', () => {
      // This method doesn't exist yet - test should fail
      expect((service as any).shouldRetry(500, 2, 3)).toBe(true);
      expect((service as any).shouldRetry(502, 1, 3)).toBe(true);
      expect((service as any).shouldRetry(503, 0, 3)).toBe(true);
      expect((service as any).shouldRetry(504, 2, 3)).toBe(true);
    });

    it('should allow retry for 429 status code', () => {
      // This method doesn't exist yet - test should fail
      expect((service as any).shouldRetry(429, 1, 3)).toBe(true);
      expect((service as any).shouldRetry(429, 2, 3)).toBe(true);
    });

    it('should allow retry for network timeouts (no status)', () => {
      // This method doesn't exist yet - test should fail
      expect((service as any).shouldRetry(null, 1, 3)).toBe(true);
      expect((service as any).shouldRetry(undefined, 2, 3)).toBe(true);
    });

    it('should not retry for 4xx status codes (except 429)', () => {
      // This method doesn't exist yet - test should fail
      expect((service as any).shouldRetry(400, 1, 3)).toBe(false);
      expect((service as any).shouldRetry(401, 0, 3)).toBe(false);
      expect((service as any).shouldRetry(403, 1, 3)).toBe(false);
      expect((service as any).shouldRetry(404, 2, 3)).toBe(false);
    });

    it('should not retry for 2xx/3xx status codes', () => {
      // This method doesn't exist yet - test should fail
      expect((service as any).shouldRetry(200, 1, 3)).toBe(false);
      expect((service as any).shouldRetry(201, 0, 3)).toBe(false);
      expect((service as any).shouldRetry(301, 1, 3)).toBe(false);
      expect((service as any).shouldRetry(302, 2, 3)).toBe(false);
    });

    it('should not retry when max retries exceeded', () => {
      // This method doesn't exist yet - test should fail
      expect((service as any).shouldRetry(500, 3, 3)).toBe(false); // retryCount equals maxRetry
      expect((service as any).shouldRetry(500, 4, 3)).toBe(false); // retryCount exceeds maxRetry
      expect((service as any).shouldRetry(429, 5, 3)).toBe(false); // Even for 429
    });

    it('should allow retry when under max retries', () => {
      // This method doesn't exist yet - test should fail
      expect((service as any).shouldRetry(500, 0, 3)).toBe(true);
      expect((service as any).shouldRetry(500, 1, 3)).toBe(true);
      expect((service as any).shouldRetry(500, 2, 3)).toBe(true);
    });
  });
});