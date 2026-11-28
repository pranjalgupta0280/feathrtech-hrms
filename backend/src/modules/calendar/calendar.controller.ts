// backend/src/modules/calendar/calendar.controller.ts
import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CalendarService } from './calendar.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { UserRole } from '../../common/constants/roles.enum';

@ApiTags('04. Calendar Management')
@Controller('api/v1/calendar')
@UseGuards(JwtAuthGuard, PermissionsGuard)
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

    @Get('company-calendar')
    @ApiOperation({ summary: 'Get consolidated Company Calendar (Holidays, Leaves, Celebrations) for SCR-CA-01' })
    @ApiQuery({ name: 'startDate', required: true, example: '2026-11-01' })
    @ApiQuery({ name: 'endDate', required: true, example: '2026-11-30' })
    @ApiQuery({ name: 'department', required: false })
    getCompanyCalendar(
        @CurrentUser() user: User,
        @Query('startDate') startDate: string,
        @Query('endDate') endDate: string,
        @Query('department') department?: string,
    ) {
        return this.calendarService.getCompanyCalendar(user, startDate, endDate, department);
    }

    @Get('holidays')
    @ApiOperation({ summary: 'Get all company holidays/offs for date range or all (All Employees)' })
    @ApiQuery({ name: 'startDate', required: false, example: '2026-01-01' })
    @ApiQuery({ name: 'endDate', required: false, example: '2026-12-31' })
    getHolidays(
        @CurrentUser() user: User,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
    ) {
        return this.calendarService.getHolidays(startDate, endDate, user);
    }

    @Post('holidays')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @RequirePermission('calendar.manage_holidays')
    @ApiOperation({ summary: 'Declare a Company Off / Holiday with Title (Admin or Authorized Manager)' })
    createHoliday(
        @CurrentUser() admin: User,
        @Body() dto: { name: string; date: string; type?: string; description?: string; isMandatory?: boolean },
    ) {
        return this.calendarService.addHoliday(admin, dto);
    }

    @Post('copy-last-year')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @RequirePermission('calendar.manage_holidays')
    @ApiOperation({ summary: 'Copy company offs from previous year into target year (SCR-CA-01)' })
    copyLastYear(
        @CurrentUser() admin: User,
        @Body() body: { targetYear?: number; sourceYear?: number },
    ) {
        return this.calendarService.copyLastYearOffs(admin, body?.targetYear, body?.sourceYear);
    }

    @Get('members')
    @RequirePermission('calendar.manage_holidays', 'user.view_directory')
    @ApiOperation({ summary: 'List company members with DOB and joining dates for celebration scheduling' })
    getMembers(@CurrentUser() user: User) {
        return this.calendarService.getMembers(user);
    }

    @Delete('holidays/:id')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @RequirePermission('calendar.manage_holidays')
    @ApiOperation({ summary: 'Delete a Company Off / Holiday (Admin or Authorized Manager)' })
    deleteHoliday(@Param('id') id: string) {
        return this.calendarService.deleteHoliday(id);
    }
}
