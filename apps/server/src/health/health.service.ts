import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

@Injectable()
export class HealthService {
  constructor(
    private dataSource: DataSource,
  ) {}

  async checkDatabase(): Promise<boolean> {
    try {
      await this.dataSource.query('SELECT 1');
      return true;
    } catch (error) {
      return false;
    }
  }

  async checkRedis(): Promise<boolean> {
    try {
      // For now, we'll create a simple Redis connection check
      // In a real app, this would use the injected Redis connection
      const redis = new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        maxRetriesPerRequest: 1,
        connectTimeout: 1000,
      });
      
      await redis.ping();
      await redis.quit();
      return true;
    } catch (error) {
      return false;
    }
  }

  async checkReadiness(): Promise<{ status: string; error?: string; code?: string }> {
    const dbHealthy = await this.checkDatabase();
    const redisHealthy = await this.checkRedis();

    if (!dbHealthy) {
      return {
        status: 'not_ready',
        error: 'not_ready',
        code: 'DB_UNAVAILABLE'
      };
    }

    if (!redisHealthy) {
      return {
        status: 'not_ready',
        error: 'not_ready',
        code: 'REDIS_UNAVAILABLE'
      };
    }

    return { status: 'ready' };
  }
}