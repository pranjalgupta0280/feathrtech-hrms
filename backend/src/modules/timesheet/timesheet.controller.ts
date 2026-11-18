// backend/src/modules/timesheet/timesheet.controller.ts
import {
    Controller,
    Get,
    Post,
    Delete,
    Body,
    Param,
    Query,
    UseGuards,
    HttpCode,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TimesheetService } from './timesheet.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';
import { LogTimeDto } from './dto/log-time.dto';

@ApiTags('06. Timesheet & Workload Monitoring')
@Controller('api/v1/timesheets')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth('jwt-auth')
export class TimesheetController {
    constructor(private readonly timesheetService: TimesheetService) { }

    @Get('weekly')
    @ApiOperation({ summary: 'Get weekly timesheet matrix with attended hours, totals, and warnings (SCR-TK-06)' })
    @ApiQuery({ name: 'weekStartDate', required: false, description: 'Target date to view week (YYYY-MM-DD)' })
    getWeeklyTimesheet(
        @CurrentUser() user: User,
        @Query('weekStartDate') weekStartDate?: string,
    ) {
        return this.timesheetService.getWeeklyTimesheet(user, weekStartDate);
    }

    @Get('active-tasks')
    @ApiOperation({ summary: 'Get list of active or pending tasks assigned to current employee for time logging' })
    getActiveTasks(@CurrentUser() user: User) {
        return this.timesheetService.getActiveTasksForUser(user);
    }

    @Post('log')
    @HttpCode(201)
    @RequirePermission('timesheet.log')
    @ApiOperation({ summary: 'Log hours worked on a task or non-task category in quarter-hour increments' })
    logTime(@CurrentUser() user: User, @Body() dto: LogTimeDto) {
        return this.timesheetService.logTime(user, dto);
    }

    @Delete('log/:id')
    @ApiOperation({ summary: 'Delete a logged time entry and restore task aggregate' })
    deleteTimeLog(@CurrentUser() user: User, @Param('id') id: string) {
        return this.timesheetService.deleteTimeLog(user, id);
    }

    @Get('attendance/today')
    @ApiOperation({ summary: 'Get current user attendance status and duration for today' })
    getTodayAttendance(@CurrentUser() user: User) {
        return this.timesheetService.getTodayAttendance(user);
    }

    @Post('attendance/check-in')
    @HttpCode(200)
    @RequirePermission('attendance.checkin')
    @ApiOperation({ summary: 'Check in for today' })
    checkIn(@CurrentUser() user: User) {
        return this.timesheetService.checkIn(user);
    }

    @Post('attendance/check-out')
    @HttpCode(200)
    @RequirePermission('attendance.checkout')
    @ApiOperation({ summary: 'Check out for today' })
    checkOut(@CurrentUser() user: User) {
        return this.timesheetService.checkOut(user);
    }
}

