import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';
import { RealtimeService } from './modules/realtime/realtime.module';

async function bootstrap() {
  // Ensure Prisma BigInt fields serialize cleanly to JSON numbers
  (BigInt.prototype as unknown as { toJSON?: () => number }).toJSON = function () {
    return Number(this);
  };

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true }),
  );

  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ApiExceptionFilter());
  const allowedOrigins = (process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:3001'])
    .map((o) => {
      const trimmed = o.trim();
      try {
        return new URL(trimmed).origin;
      } catch {
        return trimmed.replace(/\/+$/, '');
      }
    })
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  app.get(RealtimeService).attachServer(app.getHttpServer());
}

bootstrap();
