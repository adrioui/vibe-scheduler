import { Controller, Get } from '@nestjs/common';
import { MetricsService } from './metrics.service';
import { DashboardMetricsDto } from './dto/metrics.dto';

@Controller('api/metrics')
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get('summary')
  async getSummary(): Promise<DashboardMetricsDto> {
    return this.metricsService.getSummary();
  }
}