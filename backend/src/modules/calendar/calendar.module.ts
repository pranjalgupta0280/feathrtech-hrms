import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CalendarController } from './calendar.controller';
import { CalendarService } from './calendar.service';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Holiday } from './entities/holiday.entity';

@Module({
    imports: [TypeOrmModule.forFeature([LeaveRequest, User, Holiday])],
    controllers: [CalendarController],
    providers: [CalendarService],
    exports: [CalendarService],
})
export class CalendarModule {}
