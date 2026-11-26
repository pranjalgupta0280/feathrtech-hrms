import {
    Controller,
    Get,
    Post,
    Param,
    Body,
    UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';

import { AttendanceConfigService } from './attendance-config.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { User } from '../auth-rbac/entities/user.entity';

@ApiTags('11. Attendance & Shift Tracking')
@ApiBearerAuth('jwt-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard, RolesGuard)
@Controller('api/v1/attendance/config')
export class AttendanceConfigController {
    constructor(private readonly service: AttendanceConfigService) { }

    /*
    ============================
    GET MY CONFIG (staff)
    Must be above :roleId so NestJS does not match "me" as a param
    ============================
    */
    @Get('me')
    @RequirePermission('attendance.checkin', 'attendance.view_own')
    @ApiOperation({ summary: 'Get current user attendance and geofence configuration' })
    getMyConfig(@CurrentUser() user: User) {
        return this.service.getMyConfig(user);
    }

    /*
    ============================
    GET OVERVIEW (admin)
    ============================
    */
    @Get('overview')
    @RequirePermission('settings.attendance_view', 'attendance.view_all')
    @ApiOperation({ summary: 'Get overview of roles and company attendance configuration' })
    getOverview(@CurrentUser() user: User) {
        return this.service.getOverview(user);
    }

    /*
    ============================
    GET ROLE CONFIG (admin)
    ============================
    */
    @Get(':roleId')
    @RequirePermission('settings.attendance_view', 'attendance.view_all')
    @ApiOperation({ summary: 'Get role-specific attendance rules and thresholds' })
    getConfig(
        @Param('roleId') roleId: string,
        @CurrentUser() user: User,
    ) {
        return this.service.getConfig(roleId, user);
    }

    /*
    ============================
    SAVE CONFIG (admin)
    ============================
    */
    @Post()
    @RequirePermission('settings.attendance_edit')
    @ApiOperation({ summary: 'Create or update attendance and geofence configuration for role' })
    saveConfig(
        @Body()
        body: {
            roleId?: string;
            targetScope?: 'all' | 'custom';
            userIds?: string[];
            shiftStartTime?: string;
            allowOutsideRadius?: boolean;
            lateThreshold?: number;
            allowLateCheckIn?: boolean;
            checkoutReminder1?: string | null;
            checkoutReminder2?: string | null;
            nightShiftRefreshTime?: string;
            autoCheckoutTime?: string | null;
            workingDays?: number[];
            officeLat?: number | null;
            officeLng?: number | null;
            allowedRadiusMeters?: number;
        },
        @CurrentUser() user: User,
    ) {
        return this.service.saveConfig(body, user);
    }
}
