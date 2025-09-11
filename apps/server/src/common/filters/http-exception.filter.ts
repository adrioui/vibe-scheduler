import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus();

    let error: string;
    let code: string;

    const exceptionResponse = exception.getResponse();
    
    if (typeof exceptionResponse === 'string') {
      error = exceptionResponse;
      code = this.getCodeFromStatus(status);
    } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const responseObj = exceptionResponse as any;
      
      // If the exception already has our format, use it
      if (responseObj.error && responseObj.code) {
        error = responseObj.error;
        code = responseObj.code;
      } else if (Array.isArray(responseObj.message)) {
        // Handle validation errors
        error = responseObj.message.join(', ');
        
        // Special handling for payload validation
        if (error.includes('payload must be a valid JSON object')) {
          code = 'INVALID_PAYLOAD';
        } else {
          code = 'VALIDATION_ERROR';
        }
      } else if (responseObj.message) {
        error = responseObj.message;
        
        // Special handling for payload validation
        if (error.includes('payload must be a valid JSON object')) {
          code = 'INVALID_PAYLOAD';
        } else {
          code = this.getCodeFromStatus(status);
        }
      } else {
        error = responseObj.error || 'An error occurred';
        code = this.getCodeFromStatus(status);
      }
    } else {
      error = 'An error occurred';
      code = this.getCodeFromStatus(status);
    }

    response
      .status(status)
      .json({
        error,
        code,
      });
  }

  private getCodeFromStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'BAD_REQUEST';
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.INTERNAL_SERVER_ERROR:
        return 'INTERNAL_SERVER_ERROR';
      default:
        return 'HTTP_ERROR';
    }
  }
}