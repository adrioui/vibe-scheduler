import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private configService: ConfigService,
    private reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    // Check if route is marked as public
    const isPublic = this.reflector.get<boolean>('isPublic', context.getHandler());
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const apiKey = request.headers['x-api-key'];

    if (!apiKey) {
      throw new UnauthorizedException({
        error: 'unauthorized',
        code: 'MISSING_API_KEY',
      });
    }

    const validApiKey = this.configService.get<string>('API_KEY') || 'test-api-key';

    if (apiKey !== validApiKey) {
      throw new ForbiddenException({
        error: 'forbidden',
        code: 'INVALID_API_KEY',
      });
    }

    return true;
  }
}