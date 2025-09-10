import {
  IsString,
  IsUrl,
  IsObject,
  IsOptional,
  IsInt,
  Min,
  IsEnum,
} from 'class-validator';
import { TaskStatus } from '../task.entity';

export class CreateTaskDto {
  @IsString()
  name: string;

  @IsString()
  schedule: string;

  @IsUrl()
  webhookUrl: string;

  @IsObject()
  @IsOptional()
  payload?: any;

  @IsInt()
  @Min(0)
  @IsOptional()
  maxRetry?: number;

  @IsEnum(TaskStatus)
  @IsOptional()
  status?: TaskStatus;
}
