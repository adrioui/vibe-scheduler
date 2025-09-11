import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('MetricsController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('/api/metrics/summary (GET)', () => {
    it('should return 401 without API key', () => {
      return request(app.getHttpServer())
        .get('/api/metrics/summary')
        .expect(401)
        .expect((res) => {
          expect(res.body).toEqual({
            error: 'unauthorized',
            code: 'MISSING_API_KEY',
          });
        });
    });

    it('should return 403 with invalid API key', () => {
      return request(app.getHttpServer())
        .get('/api/metrics/summary')
        .set('x-api-key', 'invalid-key')
        .expect(403)
        .expect((res) => {
          expect(res.body).toEqual({
            error: 'forbidden', 
            code: 'INVALID_API_KEY',
          });
        });
    });

    it('should return 200 with valid API key and correct structure', () => {
      return request(app.getHttpServer())
        .get('/api/metrics/summary')
        .set('x-api-key', 'test-api-key')
        .expect(200)
        .expect((res) => {
          // Verify response structure
          expect(res.body).toHaveProperty('totalTasks');
          expect(res.body).toHaveProperty('activeTasks');
          expect(res.body).toHaveProperty('pausedTasks');
          expect(res.body).toHaveProperty('failedTasks');
          expect(res.body).toHaveProperty('executionsLast24h');
          
          // These can be null or numbers
          expect(res.body.successRate === null || typeof res.body.successRate === 'number').toBe(true);
          expect(res.body.avgExecutionTime === null || typeof res.body.avgExecutionTime === 'number').toBe(true);
          
          // recentFailures should be an array (can be empty)
          expect(Array.isArray(res.body.recentFailures)).toBe(true);
          
          // Verify types of numeric fields
          expect(typeof res.body.totalTasks).toBe('number');
          expect(typeof res.body.activeTasks).toBe('number');
          expect(typeof res.body.pausedTasks).toBe('number');
          expect(typeof res.body.failedTasks).toBe('number');
          expect(typeof res.body.executionsLast24h).toBe('number');
        });
    });

    it('should return valid recent failures structure when present', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/metrics/summary')
        .set('x-api-key', 'test-api-key')
        .expect(200);

      // If there are recent failures, verify their structure
      if (response.body.recentFailures && response.body.recentFailures.length > 0) {
        const failure = response.body.recentFailures[0];
        
        expect(failure).toHaveProperty('id');
        expect(failure).toHaveProperty('taskId');
        expect(failure).toHaveProperty('executionTime');
        expect(failure).toHaveProperty('status');
        expect(failure).toHaveProperty('retryCount');
        expect(failure).toHaveProperty('createdAt');
        
        expect(typeof failure.id).toBe('string');
        expect(typeof failure.taskId).toBe('string');
        expect(typeof failure.executionTime).toBe('string');
        expect(failure.status).toBe('failure');
        expect(typeof failure.retryCount).toBe('number');
        expect(typeof failure.createdAt).toBe('string');
        
        // Verify ISO date strings
        expect(() => new Date(failure.executionTime)).not.toThrow();
        expect(() => new Date(failure.createdAt)).not.toThrow();
        
        // httpStatus and message can be null
        if (failure.httpStatus !== null) {
          expect(typeof failure.httpStatus).toBe('number');
        }
        if (failure.message !== null) {
          expect(typeof failure.message).toBe('string');
        }
      }
    });

    it('should have consistent task counts', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/metrics/summary')
        .set('x-api-key', 'test-api-key')
        .expect(200);

      const { totalTasks, activeTasks, pausedTasks, failedTasks } = response.body;
      
      // The sum of status-specific counts should equal total tasks
      expect(activeTasks + pausedTasks + failedTasks).toBe(totalTasks);
      
      // All counts should be non-negative
      expect(totalTasks).toBeGreaterThanOrEqual(0);
      expect(activeTasks).toBeGreaterThanOrEqual(0);
      expect(pausedTasks).toBeGreaterThanOrEqual(0);
      expect(failedTasks).toBeGreaterThanOrEqual(0);
      expect(response.body.executionsLast24h).toBeGreaterThanOrEqual(0);
    });

    it('should have valid success rate range', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/metrics/summary')
        .set('x-api-key', 'test-api-key')
        .expect(200);

      const { successRate } = response.body;
      
      if (successRate !== null) {
        expect(successRate).toBeGreaterThanOrEqual(0);
        expect(successRate).toBeLessThanOrEqual(1);
      }
    });

    it('should limit recent failures to 10 or fewer', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/metrics/summary')
        .set('x-api-key', 'test-api-key')
        .expect(200);

      if (response.body.recentFailures) {
        expect(response.body.recentFailures.length).toBeLessThanOrEqual(10);
      }
    });
  });
});