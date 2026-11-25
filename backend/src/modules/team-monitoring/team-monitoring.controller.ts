// backend/src/modules/team-monitoring/team-monitoring.controller.ts
import {
    Controller,
    Get,
    Post,
    Param,
    Query,
    UseGuards,
    Header,
    Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TeamMonitoringService } from './team-monitoring.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/constants/roles.enum';
import { Response } from 'express';

@ApiTags('07. Team Monitoring & Workload Analytics')
@Controller('api/v1/team-monitoring')
@UseGuards(JwtAuthGuard, PermissionsGuard, RolesGuard)
@Roles(
    UserRole.REPORTING_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.MANAGEMENT,
    UserRole.HR_ADMIN,
    UserRole.SUPER_ADMIN,
)
@RequirePermission('timesheet.view_team', 'timesheet.view_own', 'task.view_all', 'project.view_all')
@ApiBearerAuth('jwt-auth')
export class TeamMonitoringController {
    constructor(private readonly monitoringService: TeamMonitoringService) { }

    @Get()
    @ApiOperation({ summary: 'Get Team Monitoring metrics (SCR-TK-07) with workload, utilisation & overdue rates' })
    @ApiQuery({ name: 'period', required: false, enum: ['this_week', 'next_7_days', 'this_month'] })
    @ApiQuery({ name: 'projectId', required: false })
    @ApiQuery({ name: 'scope', required: false, enum: ['direct_reports', 'all_reports'] })
    @ApiQuery({ name: 'sortBy', required: false, enum: ['overdue', 'utilisation', 'load', 'name'] })
    getTeamMonitoring(
        @CurrentUser() user: User,
        @Query('period') period?: 'this_week' | 'next_7_days' | 'this_month',
        @Query('projectId') projectId?: string,
        @Query('scope') scope?: 'direct_reports' | 'all_reports',
        @Query('sortBy') sortBy?: 'overdue' | 'utilisation' | 'load' | 'name',
    ) {
        return this.monitoringService.getTeamMonitoring(user, { period, projectId, scope, sortBy });
    }

    @Get('employee/:id')
    @ApiOperation({ summary: 'Tapping an employee: Inspect their assigned tasks and logged hours for the period' })
    @ApiQuery({ name: 'startDate', required: false })
    @ApiQuery({ name: 'endDate', required: false })
    getEmployeeDetail(
        @Param('id') employeeId: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
    ) {
        return this.monitoringService.getEmployeeDetail(employeeId, startDate, endDate);
    }

    @Get('export')
    @ApiOperation({ summary: 'Export team workload & task monitoring report to CSV to share' })
    async exportReport(
        @CurrentUser() user: User,
        @Query() query: any,
        @Res() res: Response,
    ) {
        const csv = await this.monitoringService.exportTeamReport(user, query);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="team_monitoring_report.csv"');
        return res.send(csv);
    }

    @Get('weekly-summary')
    @ApiOperation({ summary: 'Get archived weekly Monday summary notifications for current manager' })
    getWeeklySummaries(@CurrentUser() user: User) {
        return this.monitoringService.getWeeklySummaries(user);
    }

    @Post('trigger-weekly-notification')
    @ApiOperation({ summary: 'Manually trigger Monday weekly team summary generation' })
    async triggerWeeklyNotification() {
        await this.monitoringService.triggerWeeklyMondaySummary();
        return { message: 'Weekly summary notification triggered successfully' };
    }
}
