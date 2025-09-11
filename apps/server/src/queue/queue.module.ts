import { Module } from '@nestjs/common';
import { QueueService } from './queue.service';
import { BackoffService } from './backoff.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from '../task/task.entity';
import { TaskLog } from '../task/task-log.entity';
import { HttpModule } from '@nestjs/axios';
import { Redis } from 'ioredis';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Task, TaskLog]),
    HttpModule,
  ],
  providers: [
    QueueService,
    BackoffService,
    {
      provide: 'REDIS_CLIENT',
      useFactory: (configService: ConfigService) => {
        const redisHost =
          configService.get<string>('REDIS_HOST') || 'localhost';
        const redisPort = configService.get<number>('REDIS_PORT') || 6379;
        return new Redis({
          host: redisHost,
          port: redisPort,
        });
      },
      inject: [ConfigService],
    },
  ],
  exports: [QueueService, BackoffService],
})
export class QueueModule {}
