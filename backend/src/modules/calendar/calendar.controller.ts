// backend/src/modules/calendar/calendar.controller.ts
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CalendarService } from './calendar.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/constants/roles.enum';

@ApiTags('04. Calendar Management')
@Controller('api/v1/calendar')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('jwt-auth')
export class CalendarController {
    constructor(private readonly calendarService: CalendarService) { }

    @Get('team-leave-calendar')
    @UseGuards(RolesGuard)
    @Roles(
        UserRole.EMPLOYEE,
        UserRole.REPORTING_MANAGER,
        UserRole.PROJECT_MANAGER,
        UserRole.MANAGEMENT,
        UserRole.HR_ADMIN,
        UserRole.SUPER_ADMIN,
    )
    @ApiOperation({ summary: 'Get Team Leave Calendar data with filters for month view (SCR-LV-07)' })
    @ApiQuery({ name: 'startDate', required: true, example: '2026-10-01' })
    @ApiQuery({ name: 'endDate', required: true, example: '2026-10-31' })
    @ApiQuery({ name: 'department', required: false, example: 'Engineering' })
    @ApiQuery({ name: 'status', required: false, example: 'Approved' })
    getTeamLeaveCalendar(
        @CurrentUser() user: User,
        @Query('startDate') startDate: string,
        @Query('endDate') endDate: string,
        @Query('department') department?: string,
        @Query('status') status?: string,
    ) {
        return this.calendarService.getTeamLeaveCalendar(user, startDate, endDate, department, status);
    }
}