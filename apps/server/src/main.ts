import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));
  
  app.useGlobalFilters(new HttpExceptionFilter());
  
  app.enableCors({
    origin: [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://scheduler_client:3000'
    ],    
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE', // Allow all common methods
    credentials: true, // Allow cookies to be sent
  });
  
  await app.listen(process.env.PORT ?? 3001);
}
void bootstrap();
