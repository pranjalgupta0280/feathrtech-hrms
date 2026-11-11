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
        .setDescription('NestJS + PostgreSQL Backend API following FeathrTech System Specifications')
        .setVersion('1.0.0')
        .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'jwt-auth')
        .addApiKey({ type: 'apiKey', name: 'x-biometric-token', in: 'header' }, 'biometric-confirm')
        .addTag('00. Health & Diagnostics', 'Service heartbeat and database connectivity')
        .addTag('01. Authentication & RBAC', 'User auth, role switching, seed users, and password change')
        .addTag('02. Leave Management', 'Leave applications, ledger, balance adjustment, and leave types')
        .addTag('03. Approvals Inbox', 'Multi-level approval workflows and actioning')
        .addTag('04. Calendar Management', 'Team leave calendar, company events, and holidays')
        .addTag('05. Task & Project Engine', 'Kanban board, subtasks, assignments, and statuses')
        .addTag('06. Timesheet & Workload Monitoring', 'Weekly timesheets, daily logging, and burn summaries')
        .addTag('07. Team Monitoring & Workload Analytics', 'Burnout risk, utilization, and executive exports')
        .addTag('08. Project Management & Portfolio', 'Project health, milestones, baselines, and budgets')
        .addTag('09. Notifications', 'Isolated user notifications, badge unread count, and read status')
        .addTag('10. Admin Hub & Settings', 'Admin areas (Table 12), user creation, policies, and audit logs')
        .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
        swaggerOptions: {
            persistAuthorization: true,
            docExpansion: 'none',
            filter: true,
            tagsSorter: 'alpha',
            operationsSorter: 'alpha',
        },
    });

    const port = process.env.PORT || 4000;
    await app.listen(port, '0.0.0.0');
    console.log(`🚀 Backend listening on http://0.0.0.0:${port}`);
    console.log(`🩺 Health Check:        http://localhost:${port}/api/v1/health`);
    console.log(`📘 Swagger UI:          http://localhost:${port}/api/docs`);
}

bootstrap();