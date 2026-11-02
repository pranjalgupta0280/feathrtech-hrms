// backend/src/main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule);

    app.enableCors({
        origin: true,
        methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
        credentials: true,
    });

    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            transform: true,
        }),
    );
    app.useStaticAssets(join(__dirname, '..', 'uploads'), { prefix: '/uploads/' });

    const swaggerConfig = new DocumentBuilder()
        .setTitle('FeathrTech HRMS & PMS API')
        .setDescription('NestJS + PostgreSQL + BullMQ Backend API following BACKEND_CODING_PLAN')
        .setVersion('1.0.0')
        .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'jwt-auth')
        .addApiKey({ type: 'apiKey', name: 'x-biometric-token', in: 'header' }, 'biometric-confirm')
        .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
        swaggerOptions: { persistAuthorization: true },
    });

    const port = process.env.PORT || 4000;
    await app.listen(port, '0.0.0.0');
    console.log(`🚀 Backend listening on http://0.0.0.0:${port}`);
    console.log(`🩺 Health Check:        http://localhost:${port}/api/v1/health`);
    console.log(`📘 Swagger UI:          http://localhost:${port}/api/docs`);
}

bootstrap();