import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { User } from '../auth-rbac/entities/user.entity';
import { Attendance } from './attendance.entity';
import { AttendanceConfig } from './attendance-config.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';

@Injectable()
export class AttendanceCronService {
    private readonly logger = new Logger(AttendanceCronService.name);

    constructor(
        @InjectRepository(User)
        private userRepo: Repository<User>,
        @InjectRepository(Attendance)
        private attendanceRepo: Repository<Attendance>,
        @InjectRepository(AttendanceConfig)
        private configRepo: Repository<AttendanceConfig>,
        @InjectRepository(LeaveRequest)
        private leaveRequestRepo: Repository<LeaveRequest>,
    ) { }

    @Cron('*/15 * * * *')
    async smartAutoCheckoutSweep() {
        const now = new Date();
        const istDateStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

        // Find all open shifts
        const openShifts = await this.attendanceRepo.find({
            where: {
                checkOutTime: IsNull(),
                isAbsent: false,
                attendanceDate: LessThanOrEqual(istDateStr),
            },
            relations: { user: { roles: true } },
        });

        for (const shift of openShifts) {
            if (!shift.checkInTime) continue;

            const role = shift.user?.roles?.[0];
            if (!role) continue;

            const whereClause: any = { roleId: role.id };
            if (shift.companyId) {
                whereClause.companyId = shift.companyId;
            }

            const config = await this.configRepo.findOne({
                where: whereClause,
            });

            const targetTimeStr = shift.isNightShift
                ? (config?.nightShiftRefreshTime || '00:00')
                : (config?.autoCheckoutTime || '23:59');

            // Calculate target date
            const targetDateObj = new Date(shift.attendanceDate);
            const checkInTimeStr = shift.checkInTime.toLocaleTimeString('en-GB', {
                timeZone: 'Asia/Kolkata',
                hour12: false,
            });

            // If target time is less than check-in time, it crosses midnight (next day)
            if (targetTimeStr < checkInTimeStr) {
                targetDateObj.setDate(targetDateObj.getDate() + 1);
            }

            const targetDateStr = targetDateObj.toLocaleDateString('en-CA', {
                timeZone: 'Asia/Kolkata',
            });

            // Format to ISO with IST offset
            const targetDateTime = new Date(`${targetDateStr}T${targetTimeStr}:00+05:30`);

            // If we have passed the target time
            if (now.getTime() >= targetDateTime.getTime()) {
                // Calculate duration in hours
                const durationMs = targetDateTime.getTime() - shift.checkInTime.getTime();
                const durationHours = durationMs / (1000 * 60 * 60);

                if (durationHours >= 4) {
                    shift.checkOutTime = targetDateTime;
                    shift.isAutoCheckedOut = true;
                    await this.attendanceRepo.save(shift);
                    this.logger.log(
                        `[Cron] Auto-checked out ${shift.user.fullName} at ${shift.checkOutTime.toISOString()}`,
                    );
                }
            }
        }
    }

    // 00:01 AM IST = 18:31 UTC
    @Cron('31 18 * * *', { timeZone: 'UTC' })
    async autoMarkAbsent() {
        const now = new Date();
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const targetDate = yesterday.toLocaleDateString('en-CA', {
            timeZone: 'Asia/Kolkata',
        });

        const allStaff = await this.userRepo.find({
            where: { isActive: true },
            relations: { roles: true },
        });

        for (const staff of allStaff) {
            const createdDay = new Date(staff.createdAt).toLocaleDateString('en-CA', {
                timeZone: 'Asia/Kolkata',
            });

            if (createdDay > targetDate) continue;

            const role = staff.roles?.[0];
            let config: AttendanceConfig | null = null;
            if (role) {
                const whereClause: any = { roleId: role.id };
                if (staff.companyId) {
                    whereClause.companyId = staff.companyId;
                }
                config = await this.configRepo.findOne({ where: whereClause });

                if (config?.workingDays) {
                    const dateObj = new Date(targetDate + 'T12:00:00');
                    const dayOfWeek = dateObj.getDay();
                    if (!config.workingDays.includes(dayOfWeek)) {
                        continue;
                    }
                }
            }

            // Find any open records in the past
            const openRecords = await this.attendanceRepo.find({
                where: {
                    userId: staff.id,
                    attendanceDate: LessThanOrEqual(targetDate),
                    checkOutTime: IsNull(),
                    isAbsent: false,
                    isNightShift: false,
                },
            });

            for (const existing of openRecords) {
                if (!existing.checkInTime) continue;

                const autoCheckoutTime = config?.autoCheckoutTime || '23:59';
                const checkInTimeStr = existing.checkInTime.toLocaleTimeString('en-GB', {
                    timeZone: 'Asia/Kolkata',
                    hour12: false,
                });

                const targetDateObj = new Date(existing.attendanceDate);
                if (autoCheckoutTime < checkInTimeStr) {
                    targetDateObj.setDate(targetDateObj.getDate() + 1);
                }
                const targetDateStr = targetDateObj.toLocaleDateString('en-CA', {
                    timeZone: 'Asia/Kolkata',
                });
                const currentStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                const currentTimeStr = now.toLocaleTimeString('en-GB', {
                    timeZone: 'Asia/Kolkata',
                    hour12: false,
                });

                // Has the target date completely passed?
                if (
                    currentStr > targetDateStr ||
                    (currentStr === targetDateStr && currentTimeStr >= autoCheckoutTime)
                ) {
                    // Force close it at 23:59 of check in date
                    existing.checkOutTime = new Date(`${existing.attendanceDate}T23:59:59+05:30`);
                    existing.isAutoCheckedOut = true;
                    await this.attendanceRepo.save(existing);
                    this.logger.log(
                        `[Cron] Force closed old shift for ${staff.fullName} on ${existing.attendanceDate}`,
                    );
                }
            }

            // Check if staff has an approved leave covering yesterday
            const hasApprovedLeave = await this.leaveRequestRepo.findOne({
                where: {
                    userId: staff.id,
                    status: 'Approved',
                    startDate: LessThanOrEqual(targetDate),
                    endDate: MoreThanOrEqual(targetDate),
                },
            });

            if (hasApprovedLeave) {
                // Staff was on approved leave for targetDate; do NOT mark absent
                continue;
            }

            // Mark absent if no record exists for yesterday
            const existingYesterday = await this.attendanceRepo.findOne({
                where: {
                    userId: staff.id,
                    attendanceDate: targetDate,
                },
            });

            if (!existingYesterday) {
                await this.attendanceRepo.save(
                    this.attendanceRepo.create({
                        userId: staff.id,
                        companyId: staff.companyId,
                        attendanceDate: targetDate,
                        isAbsent: true,
                    }),
                );
            }
        }

        this.logger.log(`[Cron] Midnight sweep complete for: ${targetDate}`);
    }
}
