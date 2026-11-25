import {
    Controller,
    Post,
    Get,
    Patch,
    UploadedFile,
    UseInterceptors,
    Body,
    Query,
    Param,
    Req,
    UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiConsumes } from '@nestjs/swagger';

import { AttendanceService } from './attendance.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { User } from '../auth-rbac/entities/user.entity';

@ApiTags('11. Attendance & Shift Tracking')
@ApiBearerAuth('jwt-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard, RolesGuard)
@Controller('api/v1/attendance')
export class AttendanceController {
    constructor(private readonly service: AttendanceService) { }

    /* ================= STAFF: TODAY STATUS ================= */

    @Get('today')
    @RequirePermission('attendance.checkin', 'attendance.checkout', 'attendance.view_own')
    @ApiOperation({ summary: 'Get current user attendance status and live hours for today' })
    getToday(@CurrentUser() user: User) {
        return this.service.getTodayStatus(user);
    }

    /* ================= STAFF CHECKIN ================= */

    @Post('checkin')
    @RequirePermission('attendance.checkin')
    @ApiOperation({ summary: 'Staff daily check-in with optional selfie photo and GPS coordinates' })
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('photo'))
    checkIn(
        @UploadedFile() file: Express.Multer.File,
        @Body() body: any,
        @CurrentUser() user: User,
    ) {
        return this.service.checkIn(
            file,
            body?.lat ? Number(body.lat) : 0,
            body?.lng ? Number(body.lng) : 0,
            user,
        );
    }

    @Get('my-history')
    @RequirePermission('attendance.view_own')
    @ApiOperation({ summary: 'Get current user monthly attendance history and matrix' })
    getMyHistory(
        @Query('month') month: string,
        @CurrentUser() user: User,
    ) {
        return this.service.getMyHistory(month, user);
    }

    /* ================= STAFF CHECKOUT ================= */

    @Post('checkout')
    @RequirePermission('attendance.checkout')
    @ApiOperation({ summary: 'Staff daily check-out with optional selfie photo and GPS coordinates' })
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('photo'))
    checkOut(
        @UploadedFile() file: Express.Multer.File,
        @Body() body: any,
        @CurrentUser() user: User,
    ) {
        return this.service.checkOut(
            file,
            body?.lat ? Number(body.lat) : 0,
            body?.lng ? Number(body.lng) : 0,
            user,
        );
    }

    /* ================= ADMIN DASHBOARD ================= */

    @Get('dashboard')
    @RequirePermission('attendance.view_all', 'attendance.view_team')
    @ApiOperation({ summary: 'Get live attendance roster and breakdown counts for a given date' })
    getDashboard(
        @Query('date') date: string,
        @Query('filter') filter: string,
        @Query('location') location: string,
        @CurrentUser() user: User,
    ) {
        return this.service.getDashboard(date, filter, user, location);
    }

    /* ================= REPORTS ================= */

    @Get('report/summary')
    @RequirePermission('attendance.report_view', 'attendance.view_all')
    @ApiOperation({ summary: 'Get aggregated attendance report summary across date range and roles' })
    getReportSummary(
        @Query('startDate') startDate: string,
        @Query('endDate') endDate: string,
        @Query('role') role: string,
        @Query('staffId') staffId: string,
        @Query('lateOnly') lateOnly: string,
        @CurrentUser() user: User,
    ) {
        return this.service.getReportSummary(
            { startDate, endDate, role, staffId, lateOnly: lateOnly === 'true' },
            user,
        );
    }

    @Get('report/staff-list')
    @RequirePermission('attendance.report_view', 'attendance.view_all')
    @ApiOperation({ summary: 'Get list of staff members for attendance report filter dropdowns' })
    getStaffList(@CurrentUser() user: User) {
        return this.service.getStaffListForReport(user);
    }

    /* ================= STAFF ANALYTICS ================= */

    @Get('analytics/:userId')
    @RequirePermission('attendance.view_own', 'attendance.view_team', 'attendance.view_all')
    @ApiOperation({ summary: 'Get individual staff member monthly attendance calendar and metrics' })
    getUserAttendanceAnalytics(
        @Param('userId') userId: string,
        @Query('month') month: string,
        @CurrentUser() user: User,
    ) {
        return this.service.getUserAttendanceAnalytics(userId, user, month);
    }

    /* ================= ATTENDANCE DETAILS ================= */

    @Get(':id')
    @RequirePermission('attendance.view_own', 'attendance.view_all')
    @ApiOperation({ summary: 'Get single attendance record details by ID' })
    getAttendanceById(
        @Param('id') id: string,
        @CurrentUser() user: User,
    ) {
        return this.service.getAttendanceById(id, user);
    }

    /* ======================================================
       ADMIN ACTIONS (Dropdown actions from UI)
       ====================================================== */

    @Patch(':id/action')
    @RequirePermission(
        'attendance.edit_record',
        'attendance.delete_record',
        'attendance.override_late',
        'attendance.mark_present',
        'attendance.mark_absent',
    )
    @ApiOperation({ summary: 'Execute administrative action on an attendance record (delete, override_late, mark_present, mark_absent, toggle_night)' })
    handleAction(
        @Param('id') id: string,
        @Body() body: { action: string },
        @CurrentUser() user: User,
    ) {
        return this.service.handleAction(id, body.action, user);
    }

    /* ================= MANUAL ATTENDANCE ================= */

    @Post('manual-mark')
    @RequirePermission('attendance.manual_mark', 'attendance.edit_record')
    @ApiOperation({ summary: 'Manually record or edit check-in / check-out times for a staff member' })
    manualMark(
        @Body()
        body: {
            userId: string;
            date: string;
            checkInTime?: string;
            checkOutTime?: string;
            isNightShift?: boolean;
        },
        @CurrentUser() user: User,
    ) {
        return this.service.manualMark(body, user);
    }

    /* ================= MARK ABSENT ================= */

    @Post('mark-absent')
    @RequirePermission('attendance.mark_absent', 'attendance.edit_record')
    @ApiOperation({ summary: 'Manually mark a staff member absent for a given date' })
    markAbsent(
        @Body()
        body: {
            userId: string;
            date: string;
        },
        @CurrentUser() user: User,
    ) {
        return this.service.markAbsent(body, user);
    }
}
