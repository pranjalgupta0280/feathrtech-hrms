// backend/src/app.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { ScheduleModule } from '@nestjs/schedule';
import { getDatabaseConfig } from './config/database.config';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth-rbac/auth.module';
import { LeaveModule } from './modules/leave/leave.module';
import { ApprovalsModule } from './modules/approvals/approval.module';
import { CalendarModule } from './modules/calendar/calendar.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { TimesheetModule } from './modules/timesheet/timesheet.module';
import { TeamMonitoringModule } from './modules/team-monitoring/team-monitoring.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AdminModule } from './modules/admin/admin.module';
import { PlatformAdminModule } from './modules/platform-admin/platform-admin.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { AuditModule } from './modules/audit/audit.module';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        ScheduleModule.forRoot(),

        // PostgreSQL Database connection
        TypeOrmModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: getDatabaseConfig,
            inject: [ConfigService],
        }),

        // In-Memory Cache (No Redis/ECONNRESET errors)
        CacheModule.register({
            isGlobal: true,
            ttl: 60 * 1000,
        }),

        // App Modules
        PlatformAdminModule,
        AuthModule,
        LeaveModule,
        ApprovalsModule,
        CalendarModule,
        TasksModule,
        TimesheetModule,
        AttendanceModule,
        TeamMonitoringModule,
        ProjectsModule,
        NotificationsModule,
        AdminModule,
        AuditModule,
    ],
    controllers: [HealthController],
})
export class AppModule { }
