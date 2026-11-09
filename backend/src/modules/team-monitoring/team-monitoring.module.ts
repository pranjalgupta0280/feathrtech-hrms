// backend/src/modules/team-monitoring/team-monitoring.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TeamMonitoringController } from './team-monitoring.controller';
import { TeamMonitoringService } from './team-monitoring.service';
import { TeamWeeklySummary } from './entities/team-weekly-summary.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Task } from '../tasks/entities/task.entity';
import { Project } from '../tasks/entities/project.entity';
import { TimeLog } from '../timesheet/entities/time-log.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { Holiday } from '../calendar/entities/holiday.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            TeamWeeklySummary,
            User,
            Task,
            Project,
            TimeLog,
            LeaveRequest,
            Holiday,
        ]),
    ],
    controllers: [TeamMonitoringController],
    providers: [TeamMonitoringService],
    exports: [TeamMonitoringService],
})
export class TeamMonitoringModule { }

