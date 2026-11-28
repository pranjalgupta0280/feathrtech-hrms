import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Attendance } from './attendance.entity';
import { AttendanceConfig } from './attendance-config.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Role } from '../auth-rbac/entities/role.entity';
import { AttendanceRecord } from '../timesheet/entities/attendance-record.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';

import { AttendanceService } from './attendance.service';
import { AttendanceController } from './attendance.controller';
import { AttendanceConfigService } from './attendance-config.service';
import { AttendanceConfigController } from './attendance-config.controller';
import { AttendanceCronService } from './attendance-cron.service';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            Attendance,
            AttendanceConfig,
            User,
            Role,
            AttendanceRecord,
            LeaveRequest,
        ]),
    ],
    controllers: [
        AttendanceController,
        AttendanceConfigController,
    ],
    providers: [
        AttendanceService,
        AttendanceConfigService,
        AttendanceCronService,
    ],
    exports: [
        AttendanceService,
        AttendanceConfigService,
    ],
})
export class AttendanceModule { }
