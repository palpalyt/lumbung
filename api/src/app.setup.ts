// Global middleware, pipes and filters. Both main.ts and the e2e tests call this function,
// so the tests exercise exactly the same security and validation setup as the real server.
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { TrimStringsPipe } from './common/trim-strings.pipe';
import { EnvironmentVariables } from './config/env.validation';

export function configureApp(app: NestExpressApplication) {
  const config = app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);

  app.setGlobalPrefix('api');
  // Behind a hosting proxy (Railway), this makes the rate limiter see the real client IP.
  app.set('trust proxy', 1);

  // Product images may be loaded by the web app from another domain, so allow cross-origin reads.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  app.enableCors({ origin: config.get('FRONTEND_URL', { infer: true }), credentials: true });

  app.useGlobalPipes(
    new TrimStringsPipe(),
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new PrismaExceptionFilter(app.getHttpAdapter()));
}
