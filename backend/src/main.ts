import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter.js';
import { requireJwtSecret } from './common/auth/jwt-secret.js';

function validateProductionConfiguration(): void {
  if (process.env.NODE_ENV !== 'production') return;

  requireJwtSecret(process.env.JWT_SECRET);
  const frontendOrigins = process.env.FRONTEND_ORIGIN?.split(',').map((origin) => origin.trim()) ?? [];
  if (frontendOrigins.length === 0 || frontendOrigins.some((origin) => {
    try {
      return new URL(origin).protocol !== 'https:';
    } catch {
      return true;
    }
  })) {
    throw new Error('Production FRONTEND_ORIGIN must contain only valid HTTPS origins');
  }

  for (const name of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'] as const) {
    if (!process.env[name]?.trim()) {
      throw new Error(`${name} must be configured in production`);
    }
  }
  if (process.env.SMTP_FROM?.includes('example.invalid')) {
    throw new Error('SMTP_FROM must use a verified production sender address');
  }

  const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_SECRET);
  if (googleConfigured) {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      throw new Error('Both Google OAuth client credentials are required when Google sign-in is enabled');
    }
    if (!process.env.GOOGLE_CALLBACK_URL?.startsWith('https://')) {
      throw new Error('Production GOOGLE_CALLBACK_URL must use HTTPS');
    }
  }

  if (process.env.CODE_EXECUTION_SERVICE_URL) {
    if ((process.env.CODE_EXECUTION_SERVICE_TOKEN?.length ?? 0) < 32) {
      throw new Error('CODE_EXECUTION_SERVICE_TOKEN must contain at least 32 characters when a runner is configured');
    }
    try {
      if (new URL(process.env.CODE_EXECUTION_SERVICE_URL).protocol !== 'https:') {
        throw new Error('Production code execution service must use HTTPS');
      }
    } catch {
      throw new Error('Production CODE_EXECUTION_SERVICE_URL must be a valid HTTPS URL');
    }
  }
}

async function bootstrap() {
  validateProductionConfiguration();
  const app = await NestFactory.create(AppModule);
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.use(helmet({
    hsts: { maxAge: process.env.NODE_ENV === 'production' ? 15552000 : 0 },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", 'https://accounts.google.com'],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
      },
    },
  }));

  const allowedOrigins = (process.env.FRONTEND_ORIGIN?.trim()
    || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:8080'))
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(
    new HttpExceptionFilter(),
    new PrismaExceptionFilter(),
  );

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
