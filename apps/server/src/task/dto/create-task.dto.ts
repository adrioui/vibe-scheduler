import {
  IsString,
  IsUrl,
  IsObject,
  IsOptional,
  IsInt,
  Min,
  IsEnum,
  ValidateBy,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { TaskStatus } from '../task.entity';

function IsValidPayload(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isValidPayload',
      validator: {
        validate(value: any, args: ValidationArguments) {
          if (value === null || value === undefined) return true;
          
          // Check if it's a string that's not supposed to be a string
          if (typeof value === 'string') {
            return false; // Payload should be an object, not a string
          }
          
          // Check if it's an object
          if (typeof value === 'object' && value !== null) {
            return true;
          }
          
          return false;
        },
        defaultMessage(args: ValidationArguments) {
          return 'payload must be a valid JSON object, not a string';
        },
      },
    },
    validationOptions,
  );
}

export class CreateTaskDto {
  @IsString()
  name: string;

  @IsString()
  schedule: string;

  @IsUrl()
  webhookUrl: string;

  @IsOptional()
  @IsValidPayload({ message: 'payload must be a valid JSON object, not a string' })
  payload?: any;

  @IsInt()
  @Min(0)
  @IsOptional()
  maxRetry?: number;

  @IsEnum(TaskStatus)
  @IsOptional()
  status?: TaskStatus;
}
