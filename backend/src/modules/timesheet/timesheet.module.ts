// backend/src/modules/timesheet/timesheet.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TimesheetController } from './timesheet.controller';
import { TimesheetService } from './timesheet.service';
import { TimeLog } from './entities/time-log.entity';
import { AttendanceRecord } from './entities/attendance-record.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Task } from '../tasks/entities/task.entity';
import { Holiday } from '../calendar/entities/holiday.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { Attendance } from '../attendance/attendance.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            TimeLog,
            AttendanceRecord,
            Attendance,
            User,
            Task,
            Holiday,
            LeaveRequest,
        ]),
    ],
    controllers: [TimesheetController],
    providers: [TimesheetService],
    exports: [TimesheetService],
})
export class TimesheetModule { }

