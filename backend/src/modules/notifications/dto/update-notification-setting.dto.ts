import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateNotificationSettingDto {
    @IsOptional()
    @IsBoolean()
    notifyTaskAssigned?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyTaskStatusChanged?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyTaskDueDate?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyLeaveRequests?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyLeaveDecisions?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyLeaveEscalations?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyCheckInReminder?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyCheckOutReminder?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyLateArrival?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyTimesheetDailyReminder?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyTimesheetWeeklyLock?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyTimesheetApprovals?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyUpcomingHolidays?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyBirthdaysAnniversaries?: boolean;

    @IsOptional()
    @IsBoolean()
    inAppAlerts?: boolean;

    @IsOptional()
    @IsBoolean()
    pushNotifications?: boolean;

    @IsOptional()
    @IsBoolean()
    emailDigest?: boolean;
}
