import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AppService } from './app.service';
import { HealthService } from './health/health.service';
import { Public } from './auth/public.decorator';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly healthService: HealthService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Public()
  @Get('health')
  getHealth() {
    return { status: 'ok' };
  }

  @Public()
  @Get('ready')
  async getReady(@Res() res: Response) {
    const readiness = await this.healthService.checkReadiness();
    
    if (readiness.status === 'ready') {
      return res.status(HttpStatus.OK).json({ status: 'ready' });
    } else {
      return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        error: readiness.error,
        code: readiness.code
      });
    }
  }
}
