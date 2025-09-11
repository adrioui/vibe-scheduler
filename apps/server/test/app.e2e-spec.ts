import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { HealthService } from '../src/health/health.service';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

describe('AppController (e2e)', () => {
  let app: INestApplication;
  let healthService: HealthService;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    healthService = moduleFixture.get<HealthService>(HealthService);
    
    // Apply the same global configuration as main.ts
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));
    
    app.useGlobalFilters(new HttpExceptionFilter());
    
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .set('x-api-key', 'test-api-key')
      .expect(200)
      .expect('Hello World!');
  });

  describe('Health Endpoints', () => {
    it('GET /health should return 200 with status ok', () => {
      return request(app.getHttpServer())
        .get('/health')
        .expect(200)
        .expect({ status: 'ok' });
    });

    it('GET /ready should return 200 with status ready when DB and Redis are reachable', () => {
      return request(app.getHttpServer())
        .get('/ready')
        .expect(200)
        .expect({ status: 'ready' });
    });

    it('GET /ready should return 503 when DB is unreachable', async () => {
      // Mock the checkDatabase method to return false
      jest.spyOn(healthService, 'checkDatabase').mockResolvedValue(false);
      
      return request(app.getHttpServer())
        .get('/ready')
        .expect(503)
        .expect({ 
          error: 'not_ready', 
          code: 'DB_UNAVAILABLE' 
        });
    });
  });

  describe('API Key Authentication', () => {
    it('GET / (protected route) without x-api-key should return 401', () => {
      return request(app.getHttpServer())
        .get('/')
        .expect(401)
        .expect({
          error: 'unauthorized',
          code: 'MISSING_API_KEY'
        });
    });

    it('GET / (protected route) with invalid x-api-key should return 403', () => {
      return request(app.getHttpServer())
        .get('/')
        .set('x-api-key', 'invalid-key')
        .expect(403)
        .expect({
          error: 'forbidden',
          code: 'INVALID_API_KEY'
        });
    });

    it('GET / (protected route) with valid x-api-key should execute route', () => {
      // We'll use 'test-api-key' as the valid key for tests
      return request(app.getHttpServer())
        .get('/')
        .set('x-api-key', 'test-api-key')
        .expect(200)
        .expect('Hello World!');
    });

    it('GET /health should remain unauthenticated', () => {
      return request(app.getHttpServer())
        .get('/health')
        .expect(200)
        .expect({ status: 'ok' });
    });

    it('GET /ready should remain unauthenticated', () => {
      return request(app.getHttpServer())
        .get('/ready')
        .expect(200)
        .expect({ status: 'ready' });
    });
  });

  describe('Task CRUD Operations', () => {
    const validApiKey = 'test-api-key';
    let createdTaskId: string;

    const validTaskData = {
      name: 'Test Discord Task',
      schedule: '*/5 * * * *',
      webhookUrl: 'https://discord.com/api/webhooks/test',
      payload: { message: 'Hello World' },
      maxRetry: 3
    };

    it('POST /api/tasks should create task with valid data', () => {
      return request(app.getHttpServer())
        .post('/api/tasks')
        .set('x-api-key', validApiKey)
        .send(validTaskData)
        .expect(201)
        .expect((res) => {
          expect(res.body).toHaveProperty('id');
          expect(res.body.name).toBe(validTaskData.name);
          expect(res.body.schedule).toBe(validTaskData.schedule);
          expect(res.body.webhookUrl).toBe(validTaskData.webhookUrl);
          expect(res.body.payload).toEqual(validTaskData.payload);
          expect(res.body.maxRetry).toBe(3);
          expect(res.body.status).toBe('active');
          createdTaskId = res.body.id;
        });
    });

    it('POST /api/tasks should return 400 with invalid JSON payload', () => {
      return request(app.getHttpServer())
        .post('/api/tasks')
        .set('x-api-key', validApiKey)
        .send({
          ...validTaskData,
          payload: 'invalid-json-string'
        })
        .expect(400)
        .expect((res) => {
          expect(res.body).toHaveProperty('error');
          expect(res.body).toHaveProperty('code', 'INVALID_PAYLOAD');
        });
    });

    it('POST /api/tasks should return 400 with invalid cron schedule', () => {
      return request(app.getHttpServer())
        .post('/api/tasks')
        .set('x-api-key', validApiKey)
        .send({
          ...validTaskData,
          schedule: 'invalid-cron'
        })
        .expect(400)
        .expect((res) => {
          expect(res.body).toHaveProperty('error');
          expect(res.body).toHaveProperty('code');
        });
    });

    it('POST /api/tasks without x-api-key should return 401', () => {
      return request(app.getHttpServer())
        .post('/api/tasks')
        .send(validTaskData)
        .expect(401)
        .expect({
          error: 'unauthorized',
          code: 'MISSING_API_KEY'
        });
    });

    it('GET /api/tasks should return paginated task list', () => {
      return request(app.getHttpServer())
        .get('/api/tasks')
        .set('x-api-key', validApiKey)
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThanOrEqual(0);
        });
    });

    it('GET /api/tasks?status=active should filter by status', () => {
      return request(app.getHttpServer())
        .get('/api/tasks?status=active')
        .set('x-api-key', validApiKey)
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
          if (res.body.length > 0) {
            res.body.forEach((task: any) => {
              expect(task.status).toBe('active');
            });
          }
        });
    });

    it('GET /api/tasks/:id should return single task', () => {
      return request(app.getHttpServer())
        .get(`/api/tasks/${createdTaskId}`)
        .set('x-api-key', validApiKey)
        .expect(200)
        .expect((res) => {
          expect(res.body.id).toBe(createdTaskId);
          expect(res.body.name).toBe(validTaskData.name);
        });
    });

    it('PATCH /api/tasks/:id should update task', () => {
      const updateData = {
        name: 'Updated Task Name',
        status: 'paused'
      };

      return request(app.getHttpServer())
        .patch(`/api/tasks/${createdTaskId}`)
        .set('x-api-key', validApiKey)
        .send(updateData)
        .expect(200)
        .expect((res) => {
          expect(res.body.name).toBe(updateData.name);
          expect(res.body.status).toBe(updateData.status);
        });
    });

    it('GET /api/tasks/:id/logs should return task execution logs', () => {
      return request(app.getHttpServer())
        .get(`/api/tasks/${createdTaskId}/logs`)
        .set('x-api-key', validApiKey)
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
        });
    });

    it('DELETE /api/tasks/:id should archive task (soft delete)', () => {
      return request(app.getHttpServer())
        .delete(`/api/tasks/${createdTaskId}`)
        .set('x-api-key', validApiKey)
        .expect(204);
    });
  });
});
