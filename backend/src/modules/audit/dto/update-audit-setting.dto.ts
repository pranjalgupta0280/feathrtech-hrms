// backend/src/modules/audit/dto/update-audit-setting.dto.ts
import { IsOptional, IsBoolean, IsInt, Min } from 'class-validator';

export class UpdateAuditSettingDto {
    @IsOptional()
    @IsInt()
    @Min(0)
    retentionDays?: number;

    @IsOptional()
    @IsBoolean()
    trackTasks?: boolean;

    @IsOptional()
    @IsBoolean()
    trackAttendance?: boolean;

    @IsOptional()
    @IsBoolean()
    trackTimesheets?: boolean;

    @IsOptional()
    @IsBoolean()
    trackProjects?: boolean;

    @IsOptional()
    @IsBoolean()
    trackSettings?: boolean;

    @IsOptional()
    @IsBoolean()
    trackLeaves?: boolean;

    @IsOptional()
    @IsBoolean()
    trackUserManagement?: boolean;

    @IsOptional()
    @IsBoolean()
    notifyCriticalEvents?: boolean;
}
