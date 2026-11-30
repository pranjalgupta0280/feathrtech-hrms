import {
    Injectable,
    BadRequestException,
    ForbiddenException,
    Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, Not, IsNull } from 'typeorm';

import { Attendance } from './attendance.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Role } from '../auth-rbac/entities/role.entity';
import { AttendanceConfig } from './attendance-config.entity';
import { AttendanceRecord } from '../timesheet/entities/attendance-record.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { saveLocalPhoto } from '../../common/utils/file-upload.util';

export type StaffAttendanceDto = {
    id: string;
    attendanceId: string | null;
    name: string;
    roles: Role[];
    status: 'Present' | 'Late' | 'Absent' | 'NotMarked' | 'Completed' | 'AutoCheckedOut';
    isLate: boolean;
    isNightShift: boolean;
    isAutoCheckedOut?: boolean;
    nightShiftRefreshTime?: string;
    location?: string;
    checkInTime?: Date | string | null;
    checkOutTime?: Date | string | null;
    checkInPhoto?: string | null;
    checkOutPhoto?: string | null;
};

@Injectable()
export class AttendanceService {
    private readonly logger = new Logger(AttendanceService.name);

    constructor(
        @InjectRepository(Attendance)
        private attendanceRepo: Repository<Attendance>,

        @InjectRepository(User)
        private userRepo: Repository<User>,

        @InjectRepository(AttendanceConfig)
        private configRepo: Repository<AttendanceConfig>,

        @InjectRepository(AttendanceRecord)
        private timesheetAttendanceRepo: Repository<AttendanceRecord>,

        @InjectRepository(LeaveRequest)
        private leaveRequestRepo: Repository<LeaveRequest>,
    ) { }

    // ============================
    // IST DAY BOUNDARIES
    // ============================

    private getISTDayBounds(date?: string) {
        const now = date ? new Date(date) : new Date();
        const ist = new Date(
            now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }),
        );
        const start = new Date(ist);
        start.setHours(0, 0, 0, 0);
        const end = new Date(ist);
        end.setHours(23, 59, 59, 999);
        return { start, end };
    }

    // ============================
    // GET TODAY STATUS
    // ============================

    async getTodayStatus(user: User) {
        const todayDateStr = new Date().toLocaleDateString('en-CA', {
            timeZone: 'Asia/Kolkata',
        });

        const attendance = await this.attendanceRepo.findOne({
            where: {
                userId: user.id,
            },
            order: {
                attendanceDate: 'DESC',
            },
        });

        if (!attendance || (attendance.checkOutTime && attendance.attendanceDate !== todayDateStr)) {
            return {
                checkedIn: false,
                checkedOut: false,
                isCheckedIn: false,
                isCompleted: false,
                canCheckIn: true,
                checkInTime: null,
                checkOutTime: null,
                workingMinutes: 0,
                attendedHours: 0,
                durationText: 'Tap to start your work timer',
                status: 'Not Checked In',
            };
        }

        const now = new Date();
        let workingMinutes = 0;

        if (attendance.checkInTime) {
            const endTime = attendance.checkOutTime ?? now;
            workingMinutes = (endTime.getTime() - attendance.checkInTime.getTime()) / (1000 * 60);
        }

        const isCompleted = !!attendance.checkOutTime;
        const isCheckedIn = !isCompleted && !!attendance.checkInTime;
        const attendedHours = Number((workingMinutes / 60).toFixed(2));

        const hours = Math.floor(workingMinutes / 60);
        const mins = Math.floor(workingMinutes % 60);
        const durationText = isCompleted
            ? `Shift completed (${hours}h ${mins}m)`
            : `${hours}h ${mins}m`;

        return {
            id: attendance.id,
            date: attendance.attendanceDate,
            checkedIn: !!attendance.checkInTime,
            checkedOut: isCompleted,
            isCheckedIn,
            isCompleted,
            canCheckIn: !isCompleted,
            isLate: attendance.isLate,
            isAbsent: attendance.isAbsent,
            isNightShift: attendance.isNightShift,
            checkInTime: attendance.checkInTime,
            checkOutTime: attendance.checkOutTime,
            workingMinutes: Math.floor(workingMinutes),
            attendedHours,
            durationText,
            status: attendance.isAbsent
                ? 'Absent'
                : (isCompleted ? 'Completed' : (attendance.isLate ? 'Late' : 'Present')),
            record: {
                id: attendance.id,
                date: attendance.attendanceDate,
                isCheckedIn,
                isCompleted,
                canCheckIn: !isCompleted,
                checkInTime: attendance.checkInTime ? attendance.checkInTime.toLocaleTimeString('en-US', { hour12: false }) : null,
                checkOutTime: attendance.checkOutTime ? attendance.checkOutTime.toLocaleTimeString('en-US', { hour12: false }) : null,
                attendedHours,
                durationText,
                status: attendance.isAbsent
                    ? 'Absent'
                    : (isCompleted ? 'Completed' : (attendance.isLate ? 'Late' : 'Present')),
            },
        };
    }

    // ============================
    // ADMIN DASHBOARD
    // ============================

    async getDashboard(
        date: string,
        filter: string,
        user: User,
        locationFilter?: string,
    ) {
        const companyId = user.companyId;

        const whereClause: any = {
            attendanceDate: date,
        };
        if (companyId) {
            whereClause.companyId = companyId;
        }
        if (locationFilter) {
            whereClause.location = locationFilter;
        }

        const attendances = await this.attendanceRepo.find({
            where: whereClause,
            relations: { user: { roles: true } },
        });

        const allStaffWhere: any = { isActive: true };
        if (companyId) {
            allStaffWhere.companyId = companyId;
        }
        if (locationFilter) {
            allStaffWhere.location = locationFilter;
        }

        const allStaff = await this.userRepo.find({
            where: allStaffWhere,
            relations: { roles: true },
        });

        // Exclude staff created after selected date
        const selectedDay = new Date(date);
        selectedDay.setHours(23, 59, 59, 999);
        const eligibleStaff = allStaff.filter(
            (u) => new Date(u.createdAt) <= selectedDay,
        );

        const todayIST = new Date().toLocaleDateString('en-CA', {
            timeZone: 'Asia/Kolkata',
        });
        const isToday = date === todayIST;
        const noRecordStatus: 'NotMarked' | 'Absent' = isToday ? 'NotMarked' : 'Absent';

        const configs = await this.configRepo.find({
            where: companyId ? { companyId } : {},
            relations: { role: true },
        });

        let staff: StaffAttendanceDto[] = [];

        if (filter === 'present') {
            staff = attendances
                .filter((a) => a.checkInTime && !a.isAbsent)
                .map((a) => ({
                    id: a.user.id,
                    attendanceId: a.id,
                    name: a.user.fullName || a.user.name,
                    roles: a.user.roles || [],
                    status: a.checkOutTime ? 'Completed' : (a.isLate ? 'Late' : 'Present'),
                    isLate: !!a.isLate,
                    isNightShift: a.isNightShift,
                    location: a.location || a.user.location,
                    checkInTime: a.checkInTime,
                    checkOutTime: a.checkOutTime,
                    checkInPhoto: a.checkInPhoto || null,
                    checkOutPhoto: a.checkOutPhoto || null,
                    nightShiftRefreshTime: configs.find((c) => c.roleId === a.user.roles?.[0]?.id)?.nightShiftRefreshTime || '00:00',
                }));
        } else if (filter === 'late') {
            staff = attendances
                .filter((a) => a.isLate)
                .map((a) => ({
                    id: a.user.id,
                    attendanceId: a.id,
                    name: a.user.fullName || a.user.name,
                    roles: a.user.roles || [],
                    status: a.checkOutTime ? 'Completed' : 'Late',
                    isLate: true,
                    isNightShift: a.isNightShift,
                    location: a.location || a.user.location,
                    checkInTime: a.checkInTime,
                    checkOutTime: a.checkOutTime,
                    checkInPhoto: a.checkInPhoto || null,
                    checkOutPhoto: a.checkOutPhoto || null,
                    nightShiftRefreshTime: configs.find((c) => c.roleId === a.user.roles?.[0]?.id)?.nightShiftRefreshTime || '00:00',
                }));
        } else if (filter === 'absent') {
            const approvedLeaves = await this.leaveRequestRepo.find({
                where: { status: 'Approved' },
            });
            staff = attendances
                .filter((a) => a.isAbsent && !approvedLeaves.some((l) => l.userId === a.user.id && l.startDate <= date && l.endDate >= date))
                .map((a) => ({
                    id: a.user.id,
                    attendanceId: a.id,
                    name: a.user.fullName || a.user.name,
                    roles: a.user.roles || [],
                    status: 'Absent',
                    isLate: false,
                    isNightShift: a.isNightShift,
                    location: a.location || a.user.location,
                    checkInTime: null,
                    checkOutTime: null,
                    checkInPhoto: null,
                    checkOutPhoto: null,
                    nightShiftRefreshTime: configs.find((c) => c.roleId === a.user.roles?.[0]?.id)?.nightShiftRefreshTime || '00:00',
                }));
        } else if (filter === 'night_shift') {
            staff = attendances
                .filter((a) => a.isNightShift)
                .map((a) => ({
                    id: a.user.id,
                    attendanceId: a.id,
                    name: a.user.fullName || a.user.name,
                    roles: a.user.roles || [],
                    status: a.isAbsent ? 'Absent' : (a.checkOutTime ? 'Completed' : (a.isLate ? 'Late' : 'Present')),
                    isLate: !!a.isLate,
                    isNightShift: true,
                    location: a.location || a.user.location,
                    checkInTime: a.checkInTime,
                    checkOutTime: a.checkOutTime,
                    checkInPhoto: a.checkInPhoto || null,
                    checkOutPhoto: a.checkOutPhoto || null,
                    nightShiftRefreshTime: configs.find((c) => c.roleId === a.user.roles?.[0]?.id)?.nightShiftRefreshTime || '00:00',
                }));
        } else if (filter === 'completed') {
            staff = attendances
                .filter((a) => a.checkOutTime)
                .map((a) => ({
                    id: a.user.id,
                    attendanceId: a.id,
                    name: a.user.fullName || a.user.name,
                    roles: a.user.roles || [],
                    status: a.isAutoCheckedOut ? 'AutoCheckedOut' : 'Completed',
                    isLate: !!a.isLate,
                    isNightShift: a.isNightShift,
                    isAutoCheckedOut: !!a.isAutoCheckedOut,
                    location: a.location || a.user.location,
                    checkInTime: a.checkInTime,
                    checkOutTime: a.checkOutTime,
                    checkInPhoto: a.checkInPhoto || null,
                    checkOutPhoto: a.checkOutPhoto || null,
                    nightShiftRefreshTime: configs.find((c) => c.roleId === a.user.roles?.[0]?.id)?.nightShiftRefreshTime || '00:00',
                }));
        } else if (filter === 'auto_checked_out') {
            staff = attendances
                .filter((a) => a.isAutoCheckedOut)
                .map((a) => ({
                    id: a.user.id,
                    attendanceId: a.id,
                    name: a.user.fullName || a.user.name,
                    roles: a.user.roles || [],
                    status: 'AutoCheckedOut',
                    isLate: !!a.isLate,
                    isNightShift: a.isNightShift,
                    isAutoCheckedOut: true,
                    location: a.location || a.user.location,
                    checkInTime: a.checkInTime,
                    checkOutTime: a.checkOutTime,
                    checkInPhoto: a.checkInPhoto || null,
                    checkOutPhoto: a.checkOutPhoto || null,
                    nightShiftRefreshTime: configs.find((c) => c.roleId === a.user.roles?.[0]?.id)?.nightShiftRefreshTime || '00:00',
                }));
        } else if (filter === 'not_marked') {
            const staffWithRecord = attendances.map((a) => a.user?.id || a.userId);
            staff = eligibleStaff
                .filter((u) => !staffWithRecord.includes(u.id))
                .map((u) => ({
                    id: u.id,
                    attendanceId: null,
                    name: u.fullName || u.name,
                    roles: u.roles || [],
                    status: 'NotMarked',
                    isLate: false,
                    isNightShift: false,
                    location: u.location,
                    checkInTime: null,
                    checkOutTime: null,
                    checkInPhoto: null,
                    checkOutPhoto: null,
                    nightShiftRefreshTime: configs.find((c) => c.roleId === u.roles?.[0]?.id)?.nightShiftRefreshTime || '00:00',
                }));
        } else {
            // 'all'
            staff = eligibleStaff.map((u) => {
                const attendance = attendances.find((a) => (a.user?.id || a.userId) === u.id);

                let status: 'Present' | 'Late' | 'Absent' | 'NotMarked' | 'Completed' | 'AutoCheckedOut' = noRecordStatus;

                if (attendance?.isAbsent) {
                    status = 'Absent';
                } else if (attendance?.checkInTime) {
                    status = attendance.isAutoCheckedOut
                        ? 'AutoCheckedOut'
                        : (attendance.checkOutTime ? 'Completed' : (attendance.isLate ? 'Late' : 'Present'));
                }

                return {
                    id: u.id,
                    attendanceId: attendance?.id ?? null,
                    name: u.fullName || u.name,
                    roles: u.roles || [],
                    status,
                    isLate: !!attendance?.isLate,
                    isNightShift: !!attendance?.isNightShift,
                    isAutoCheckedOut: !!attendance?.isAutoCheckedOut,
                    location: attendance?.location || u.location,
                    checkInTime: attendance?.checkInTime || null,
                    checkOutTime: attendance?.checkOutTime || null,
                    checkInPhoto: attendance?.checkInPhoto || null,
                    checkOutPhoto: attendance?.checkOutPhoto || null,
                    nightShiftRefreshTime: configs.find((c) => c.roleId === u.roles?.[0]?.id)?.nightShiftRefreshTime || '00:00',
                };
            });
        }

        const presentCount = attendances.filter((a) => a.checkInTime && !a.isAbsent).length;
        const lateCount = attendances.filter((a) => a.isLate).length;
        const absentCount = attendances.filter((a) => a.isAbsent).length;
        const nightShiftCount = attendances.filter((a) => a.isNightShift).length;
        const completedCount = attendances.filter((a) => a.checkOutTime).length;
        const autoCheckedOutCount = attendances.filter((a) => a.isAutoCheckedOut).length;

        return {
            total: staff.length,
            counts: {
                all: eligibleStaff.length,
                present: presentCount,
                late: lateCount,
                absent: absentCount,
                night_shift: nightShiftCount,
                completed: completedCount,
                auto_checked_out: autoCheckedOutCount,
            },
            staff,
        };
    }

    // ============================
    // CHECK IN
    // ============================

    async checkIn(
        file: Express.Multer.File | any,
        lat: number,
        lng: number,
        user: User,
    ) {
        const today = new Date().toLocaleDateString('en-CA', {
            timeZone: 'Asia/Kolkata',
        });

        const userWithRoles = await this.userRepo.findOne({
            where: { id: user.id },
            relations: { roles: true },
        });

        if (!userWithRoles) throw new ForbiddenException('User not found');

        const role = userWithRoles.roles?.[0];
        let config: AttendanceConfig | null = null;
        if (role) {
            const whereClause: any = { roleId: role.id };
            if (user.companyId) {
                whereClause.companyId = user.companyId;
            }
            config = await this.configRepo.findOne({ where: whereClause });
        }

        const refreshTime = config?.nightShiftRefreshTime || '00:00';
        const now = new Date();
        const istTimeStr = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });

        // Check refresh window if they had an uncompleted night shift yesterday
        if (istTimeStr < refreshTime) {
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yesterdayStr = yesterday.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

            const hadNightShift = await this.attendanceRepo.findOne({
                where: {
                    userId: user.id,
                    attendanceDate: yesterdayStr,
                    isNightShift: true,
                    checkOutTime: IsNull(),
                },
            });

            if (hadNightShift) {
                throw new BadRequestException(`New check-in only allowed after ${refreshTime}`);
            }
        }

        const existing = await this.attendanceRepo.findOne({
            where: {
                userId: user.id,
                attendanceDate: today,
            },
        });

        if (existing) {
            throw new BadRequestException('Attendance already recorded today');
        }

        // Geofencing verification
        const allowOutsideRadius = config?.allowOutsideRadius ?? (userWithRoles.location === 'Remote');
        const lateThreshold = config?.lateThreshold ?? 15;
        const tolerance = 25; // meters tolerance

        if (!allowOutsideRadius && config?.officeLat != null && config?.officeLng != null && lat && lng) {
            const distance = this.calculateDistance(lat, lng, Number(config.officeLat), Number(config.officeLng));
            const allowedDist = (config.allowedRadiusMeters || 300) + tolerance;
            if (distance > allowedDist) {
                throw new ForbiddenException(
                    `Outside allowed office radius (${Math.round(distance)}m > ${allowedDist}m)`,
                );
            }
        }

        // Late calculation
        let isLate = false;
        const shiftStartStr = userWithRoles.shiftStartTime || '09:00';
        const todayDate = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const shiftStart = new Date(`${todayDate}T${shiftStartStr}:00+05:30`);
        const lateCutoff = new Date(shiftStart.getTime() + lateThreshold * 60000);

        if (now > lateCutoff) {
            if (config && config.allowLateCheckIn === false) {
                throw new ForbiddenException('Check-in not allowed after late threshold');
            }
            isLate = true;
        }

        let photoUrl: string | null = null;
        if (file) {
            photoUrl = await saveLocalPhoto(file, 'attendance/checkin');
        }

        const attendance = this.attendanceRepo.create({
            userId: user.id,
            companyId: user.companyId,
            location: userWithRoles.location || 'Noida',
            attendanceDate: today,
            checkInTime: now,
            checkInLat: lat || 0,
            checkInLng: lng || 0,
            checkInPhoto: photoUrl || '',
            isLate,
        });

        const saved = await this.attendanceRepo.save(attendance);

        // Keep timesheet attendance_records table synced
        try {
            const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
            let tsRecord = await this.timesheetAttendanceRepo.findOne({
                where: { userId: user.id, date: today },
            });
            if (!tsRecord) {
                tsRecord = this.timesheetAttendanceRepo.create({
                    userId: user.id,
                    date: today,
                    checkInTime: timeStr,
                    checkOutTime: null,
                    attendedHours: 0,
                    status: isLate ? 'Late' : 'Present',
                });
            } else {
                tsRecord.checkInTime = timeStr;
                tsRecord.status = isLate ? 'Late' : 'Present';
            }
            await this.timesheetAttendanceRepo.save(tsRecord);
        } catch (err) {
            this.logger.warn(`Failed to sync timesheet attendance record: ${err}`);
        }

        this.logger.log(`[CheckIn] ${userWithRoles.fullName} checked in at ${now.toISOString()}`);
        return saved;
    }

    // ============================
    // CHECK OUT
    // ============================

    async checkOut(
        file: Express.Multer.File | any,
        lat: number,
        lng: number,
        user: User,
    ) {
        const today = new Date().toLocaleDateString('en-CA', {
            timeZone: 'Asia/Kolkata',
        });

        // 1. Try today's record first
        let attendance = await this.attendanceRepo.findOne({
            where: {
                userId: user.id,
                attendanceDate: today,
            },
        });

        // 2. If not found or already checked out, check yesterday's night shift
        if (!attendance || attendance.checkOutTime) {
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yesterdayStr = yesterday.toLocaleDateString('en-CA', {
                timeZone: 'Asia/Kolkata',
            });

            const nightShift = await this.attendanceRepo.findOne({
                where: {
                    userId: user.id,
                    attendanceDate: yesterdayStr,
                    isNightShift: true,
                    checkOutTime: IsNull(),
                },
            });

            if (nightShift) {
                attendance = nightShift;
            }
        }

        if (!attendance?.checkInTime) {
            throw new BadRequestException('Check-in not found');
        }

        if (attendance.checkOutTime) {
            throw new BadRequestException('Already checked out for this shift');
        }

        let photoUrl: string | null = null;
        if (file) {
            photoUrl = await saveLocalPhoto(file, 'attendance/checkout');
        }

        const now = new Date();
        attendance.checkOutTime = now;
        attendance.checkOutLat = lat || 0;
        attendance.checkOutLng = lng || 0;
        if (photoUrl) attendance.checkOutPhoto = photoUrl;

        // Calculate attended duration
        const durationHours = (now.getTime() - attendance.checkInTime.getTime()) / (1000 * 60 * 60);
        if (durationHours < 4.5 && durationHours >= 1) {
            attendance.isHalfDay = true;
        }

        const saved = await this.attendanceRepo.save(attendance);

        // Keep timesheet attendance_records table synced
        try {
            const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
            const tsRecord = await this.timesheetAttendanceRepo.findOne({
                where: { userId: user.id, date: attendance.attendanceDate },
            });
            if (tsRecord) {
                tsRecord.checkOutTime = timeStr;
                tsRecord.attendedHours = Number(durationHours.toFixed(2));
                tsRecord.status = durationHours >= 4.5 ? 'Present' : 'Half Day';
                await this.timesheetAttendanceRepo.save(tsRecord);
            }
        } catch (err) {
            this.logger.warn(`Failed to sync timesheet attendance record: ${err}`);
        }

        this.logger.log(`[CheckOut] ${user.fullName} checked out at ${now.toISOString()}`);
        return saved;
    }

    // =====================================================
    // ADMIN ACTION HANDLER
    // =====================================================

    async handleAction(id: string, action: string, user: User) {
        const attendance = await this.attendanceRepo.findOne({
            where: { id },
            relations: { user: true },
        });

        if (!attendance) {
            throw new BadRequestException('Attendance not found');
        }

        switch (action) {
            case 'delete': {
                await this.attendanceRepo.remove(attendance);
                // Also remove timesheet record if present
                await this.timesheetAttendanceRepo.delete({
                    userId: attendance.userId,
                    date: attendance.attendanceDate,
                }).catch(() => { });
                this.logger.log(`[Action] Attendance ${id} deleted by ${user.fullName}`);
                return { message: 'Attendance deleted' };
            }

            case 'override_late': {
                if (!attendance.isLate) {
                    throw new BadRequestException('This staff member is not marked as late');
                }
                attendance.isLate = false;
                const saved = await this.attendanceRepo.save(attendance);
                this.logger.log(`[Action] Attendance ${id} late overridden by ${user.fullName}`);
                return saved;
            }

            case 'mark_present': {
                attendance.isAbsent = false;
                attendance.isLate = false;
                attendance.isHalfDay = false;
                if (!attendance.checkInTime) {
                    attendance.checkInTime = new Date();
                }
                const saved = await this.attendanceRepo.save(attendance);
                this.logger.log(`[Action] Attendance ${id} marked present by ${user.fullName}`);
                return saved;
            }

            case 'mark_absent': {
                if (attendance.checkInTime && !attendance.isAbsent) {
                    throw new BadRequestException(
                        'Cannot mark a present staff member as absent. Delete or edit the record first.',
                    );
                }
                attendance.isAbsent = true;
                attendance.checkInTime = null;
                attendance.checkOutTime = null;
                attendance.isLate = false;
                attendance.isHalfDay = false;
                const saved = await this.attendanceRepo.save(attendance);
                this.logger.log(`[Action] Attendance ${id} marked absent by ${user.fullName}`);
                return saved;
            }

            case 'toggle_night': {
                attendance.isNightShift = !attendance.isNightShift;
                const saved = await this.attendanceRepo.save(attendance);
                this.logger.log(`[Action] Attendance ${id} night shift toggled to ${attendance.isNightShift} by ${user.fullName}`);
                return saved;
            }

            default:
                throw new BadRequestException('Invalid action');
        }
    }

    // =====================================================
    // MANUAL MARK ATTENDANCE
    // =====================================================

    async manualMark(body: any, admin: User) {
        const staff = await this.userRepo.findOne({
            where: { id: body.userId },
            relations: { roles: true },
        });

        if (!staff) throw new BadRequestException('Staff not found');

        let attendance = await this.attendanceRepo.findOne({
            where: {
                userId: staff.id,
                attendanceDate: body.date,
            },
        });

        if (!attendance) {
            attendance = this.attendanceRepo.create({
                userId: staff.id,
                companyId: staff.companyId,
                location: staff.location || 'Noida',
                attendanceDate: body.date,
            });
        }

        attendance.checkInTime = body.checkInTime
            ? new Date(`${body.date}T${body.checkInTime}:00+05:30`)
            : null;

        if (body.checkOutTime) {
            if (body.isNightShift && body.checkInTime && body.checkOutTime <= body.checkInTime) {
                const nextDay = new Date(body.date);
                nextDay.setDate(nextDay.getDate() + 1);
                const nextDayStr = nextDay.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                attendance.checkOutTime = new Date(`${nextDayStr}T${body.checkOutTime}:00+05:30`);
            } else {
                attendance.checkOutTime = new Date(`${body.date}T${body.checkOutTime}:00+05:30`);
            }
        } else {
            attendance.checkOutTime = null;
        }

        attendance.isAutoCheckedOut = false;
        attendance.isNightShift = !!body.isNightShift;

        if (body.checkInTime) {
            attendance.isAbsent = false;
        }

        // Recalculate isLate
        attendance.isLate = false;
        if (body.checkInTime && staff.shiftStartTime) {
            const role = staff.roles?.[0];
            let lateThreshold = 15;

            if (role) {
                const config = await this.configRepo.findOne({
                    where: { roleId: role.id },
                });
                if (config?.lateThreshold != null) {
                    lateThreshold = config.lateThreshold;
                }
            }

            const shiftStart = new Date(`${body.date}T${staff.shiftStartTime}:00+05:30`);
            const lateCutoff = new Date(shiftStart.getTime() + lateThreshold * 60000);
            const newCheckIn = new Date(`${body.date}T${body.checkInTime}:00+05:30`);

            if (newCheckIn > lateCutoff) {
                attendance.isLate = true;
            }
        }

        const saved = await this.attendanceRepo.save(attendance);

        // Keep timesheet attendance_records table synced
        try {
            let tsRecord = await this.timesheetAttendanceRepo.findOne({
                where: { userId: staff.id, date: body.date },
            });
            let durationHours = 0;
            if (attendance.checkInTime && attendance.checkOutTime) {
                durationHours = Number(
                    ((attendance.checkOutTime.getTime() - attendance.checkInTime.getTime()) / (1000 * 60 * 60)).toFixed(2),
                );
            }
            if (!tsRecord) {
                tsRecord = this.timesheetAttendanceRepo.create({
                    userId: staff.id,
                    date: body.date,
                    checkInTime: body.checkInTime || null,
                    checkOutTime: body.checkOutTime || null,
                    attendedHours: durationHours,
                    status: attendance.isLate ? 'Late' : (durationHours >= 4.5 ? 'Present' : 'Half Day'),
                });
            } else {
                tsRecord.checkInTime = body.checkInTime || null;
                tsRecord.checkOutTime = body.checkOutTime || null;
                tsRecord.attendedHours = durationHours;
                tsRecord.status = attendance.isLate ? 'Late' : (durationHours >= 4.5 ? 'Present' : 'Half Day');
            }
            await this.timesheetAttendanceRepo.save(tsRecord);
        } catch (err) {
            this.logger.warn(`Failed to sync timesheet attendance record: ${err}`);
        }

        this.logger.log(`[ManualMark] Attendance for ${staff.fullName} on ${body.date} updated by ${admin.fullName}`);
        return saved;
    }

    // =====================================================
    // MARK ABSENT
    // =====================================================

    async markAbsent(body: any, admin: User) {
        const staff = await this.userRepo.findOne({
            where: { id: body.userId },
        });

        if (!staff) throw new BadRequestException('Staff not found');

        let attendance = await this.attendanceRepo.findOne({
            where: {
                userId: staff.id,
                attendanceDate: body.date,
            },
        });

        if (attendance) {
            attendance.isAbsent = true;
            attendance.checkInTime = null;
            attendance.checkOutTime = null;
            attendance.isLate = false;
            attendance.isHalfDay = false;
        } else {
            attendance = this.attendanceRepo.create({
                userId: staff.id,
                companyId: staff.companyId,
                location: staff.location || 'Noida',
                attendanceDate: body.date,
                isAbsent: true,
            });
        }

        const saved = await this.attendanceRepo.save(attendance);

        // Keep timesheet attendance_records table synced
        try {
            let tsRecord = await this.timesheetAttendanceRepo.findOne({
                where: { userId: staff.id, date: body.date },
            });
            if (!tsRecord) {
                tsRecord = this.timesheetAttendanceRepo.create({
                    userId: staff.id,
                    date: body.date,
                    checkInTime: null,
                    checkOutTime: null,
                    attendedHours: 0,
                    status: 'Absent',
                });
            } else {
                tsRecord.checkInTime = null;
                tsRecord.checkOutTime = null;
                tsRecord.attendedHours = 0;
                tsRecord.status = 'Absent';
            }
            await this.timesheetAttendanceRepo.save(tsRecord);
        } catch (err) {
            this.logger.warn(`Failed to sync timesheet attendance record: ${err}`);
        }

        this.logger.log(`[MarkAbsent] ${staff.fullName} marked absent on ${body.date} by ${admin.fullName}`);
        return saved;
    }

    // ============================
    // DISTANCE CALCULATION
    // ============================

    private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371e3; // meters
        const φ1 = (lat1 * Math.PI) / 180;
        const φ2 = (lat2 * Math.PI) / 180;
        const Δφ = ((lat2 - lat1) * Math.PI) / 180;
        const Δλ = ((lon2 - lon1) * Math.PI) / 180;
        const a =
            Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    // ============================
    // GET ATTENDANCE BY ID
    // ============================

    async getAttendanceById(id: string, user: User) {
        const attendance = await this.attendanceRepo.findOne({
            where: { id },
            relations: { user: { roles: true } },
        });

        if (!attendance) {
            throw new BadRequestException('Attendance not found');
        }

        const role = attendance.user?.roles?.[0];
        let config: AttendanceConfig | null = null;
        if (role) {
            config = await this.configRepo.findOne({
                where: { roleId: role.id },
            });
        }

        return {
            ...attendance,
            nightShiftRefreshTime: config?.nightShiftRefreshTime || '00:00',
        };
    }

    // ============================
    // USER ANALYTICS
    // ============================

    async getUserAttendanceAnalytics(userId: string, admin: User, month?: string) {
        const now = new Date();

        let year: number;
        let mon: number;

        if (month) {
            const [y, m] = month.split('-').map(Number);
            year = y;
            mon = m - 1;
        } else {
            year = now.getFullYear();
            mon = now.getMonth();
        }

        const startOfMonth = new Date(year, mon, 1);
        const endOfMonth = new Date(year, mon + 1, 0);

        const targetUser = await this.userRepo.findOne({
            where: { id: userId },
            relations: { roles: true },
        });

        const userCreatedAt = targetUser?.createdAt ? new Date(targetUser.createdAt) : startOfMonth;
        const userJoinDateStr = userCreatedAt.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

        const records = await this.attendanceRepo.find({
            where: {
                userId,
                attendanceDate: Between(
                    startOfMonth.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
                    endOfMonth.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
                ),
            },
            relations: { user: true },
        });

        let daysWorked = 0;
        let lateDays = 0;
        let absents = 0;
        const overtime = 0;

        const calendar: {
            date: string;
            status: string;
            checkInTime: Date | null;
            checkOutTime: Date | null;
            checkInPhoto: string | null;
            checkOutPhoto: string | null;
            lat: number | null;
            lng: number | null;
            isNightShift: boolean;
            isLate: boolean;
        }[] = [];

        const todayIST = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

        const role = targetUser?.roles?.[0];
        let workingDays: number[] | null = null;
        if (role) {
            const config = await this.configRepo.findOne({
                where: { roleId: role.id },
            });
            workingDays = config?.workingDays || [1, 2, 3, 4, 5];
        }

        const approvedLeaves = await this.leaveRequestRepo.find({
            where: {
                userId,
                status: 'Approved',
            },
        });

        const d = new Date(startOfMonth);
        while (d <= endOfMonth) {
            const dateStr = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

            if (dateStr > todayIST) {
                d.setDate(d.getDate() + 1);
                continue;
            }

            if (dateStr < userJoinDateStr) {
                d.setDate(d.getDate() + 1);
                continue;
            }

            const r = records.find((rec) => rec.attendanceDate === dateStr);

            const istDate = new Date(dateStr + 'T12:00:00');
            const dayOfWeek = istDate.getDay();
            const isWorkingDay = workingDays ? workingDays.includes(dayOfWeek) : true;
            const isApprovedLeave = approvedLeaves.some((l) => l.startDate <= dateStr && l.endDate >= dateStr);

            let status: string;

            if (r?.checkInTime) {
                status = r.checkOutTime ? 'Completed' : (r.isLate ? 'Late' : 'Present');
                daysWorked++;
                if (r.isLate) lateDays++;
            } else if (isApprovedLeave) {
                status = 'On Leave';
            } else if (!isWorkingDay) {
                status = 'Off';
            } else if (r?.isAbsent) {
                status = 'Absent';
                absents++;
            } else {
                if (dateStr === todayIST) {
                    status = 'NotMarked';
                } else {
                    status = 'Absent';
                    absents++;
                }
            }

            calendar.push({
                date: dateStr,
                status,
                checkInTime: r?.checkInTime ?? null,
                checkOutTime: r?.checkOutTime ?? null,
                checkInPhoto: r?.checkInPhoto ?? null,
                checkOutPhoto: r?.checkOutPhoto ?? null,
                lat: r?.checkInLat ? Number(r.checkInLat) : null,
                lng: r?.checkInLng ? Number(r.checkInLng) : null,
                isNightShift: !!r?.isNightShift,
                isLate: !!r?.isLate,
            });

            d.setDate(d.getDate() + 1);
        }

        const todayRecord = records.find((r) => r.attendanceDate === todayIST);
        const todayDayOfWeek = new Date(todayIST + 'T12:00:00').getDay();
        const isWorkingDayToday = workingDays ? workingDays.includes(todayDayOfWeek) : true;

        const status = todayRecord?.checkInTime
            ? (todayRecord.checkOutTime ? 'Completed' : (todayRecord.isLate ? 'Late' : 'Present'))
            : (todayRecord?.isAbsent
                ? (isWorkingDayToday ? 'Absent' : 'Off')
                : (isWorkingDayToday ? 'NotMarked' : 'Off'));

        return {
            summary: { daysWorked, lateDays, overtime, absents, status },
            calendar,
        };
    }

    // ============================
    // MY HISTORY
    // ============================

    async getMyHistory(month: string, user: User) {
        const { calendar } = await this.getUserAttendanceAnalytics(user.id, user, month);

        return calendar.map((c) => ({
            attendanceDate: c.date,
            status: c.status,
            checkInTime: c.checkInTime,
            checkOutTime: c.checkOutTime,
            checkInPhoto: c.checkInPhoto,
            checkOutPhoto: c.checkOutPhoto,
            checkInLat: c.lat,
            checkInLng: c.lng,
            isNightShift: c.isNightShift,
            isAbsent: c.status === 'Absent',
            isLate: c.isLate,
        }));
    }

    // ============================
    // REPORT SUMMARY
    // ============================

    async getReportSummary(
        filters: {
            startDate: string;
            endDate: string;
            role?: string;
            staffId?: string;
            lateOnly?: boolean;
        },
        admin: User,
    ) {
        const { startDate, endDate, role, staffId, lateOnly } = filters;
        const todayIST = new Date().toLocaleDateString('en-CA', {
            timeZone: 'Asia/Kolkata',
        });

        const userQuery = this.userRepo.createQueryBuilder('user')
            .leftJoinAndSelect('user.roles', 'role')
            .where('user.isActive = :isActive', { isActive: true });

        if (admin.companyId) {
            userQuery.andWhere('user.companyId = :companyId', { companyId: admin.companyId });
        }
        if (staffId) {
            userQuery.andWhere('user.id = :staffId', { staffId });
        }
        if (role) {
            userQuery.andWhere('role.id = :roleId', { roleId: role });
        }

        const users = await userQuery.getMany();

        const attendanceQuery = this.attendanceRepo.createQueryBuilder('att')
            .leftJoinAndSelect('att.user', 'user')
            .leftJoinAndSelect('user.roles', 'role')
            .where('att.attendanceDate >= :startDate', { startDate })
            .andWhere('att.attendanceDate <= :endDate', { endDate });

        if (admin.companyId) {
            attendanceQuery.andWhere('att.companyId = :companyId', { companyId: admin.companyId });
        }
        if (staffId) {
            attendanceQuery.andWhere('user.id = :staffId', { staffId });
        }
        if (role) {
            attendanceQuery.andWhere('role.id = :roleId', { roleId: role });
        }

        const records = await attendanceQuery.getMany();

        const configs = await this.configRepo.find({
            where: admin.companyId ? { companyId: admin.companyId } : {},
            relations: { role: true },
        });

        // Build all dates in range
        const allDates: string[] = [];
        const cursor = new Date(startDate + 'T00:00:00');
        const endDay = new Date(endDate + 'T00:00:00');

        while (cursor <= endDay) {
            const dateStr = cursor.toLocaleDateString('en-CA', {
                timeZone: 'Asia/Kolkata',
            });
            if (dateStr <= todayIST) {
                allDates.push(dateStr);
            }
            cursor.setDate(cursor.getDate() + 1);
        }

        let grandTotalPresent = 0;
        let grandTotalAbsent = 0;
        let grandTotalLate = 0;
        let grandTotalHalfDay = 0;
        let grandTotalNightShifts = 0;
        let grandTotalAutoCheckOuts = 0;

        const allApprovedLeaves = await this.leaveRequestRepo.find({
            where: { status: 'Approved' },
        });

        const staffSummary = users.map((u) => {
            const userRecords = records.filter((r) => r.userId === u.id || r.user?.id === u.id);
            const userLeaves = allApprovedLeaves.filter((l) => l.userId === u.id);

            const userJoinDate = u.createdAt
                ? new Date(u.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
                : startDate;

            const eligibleDates = allDates.filter((d) => d >= userJoinDate);
            const userRole = u.roles?.[0];
            const config = userRole ? configs.find((c) => c.roleId === userRole.id) : undefined;
            const workingDays = config?.workingDays || [1, 2, 3, 4, 5];

            let presentDays = 0;
            let lateDays = 0;
            let absentDays = 0;
            let halfDays = 0;
            let nightShiftDays = 0;
            let autoCheckOutDays = 0;
            let totalMinutes = 0;
            let actualEligibleCount = 0;

            const matrix: Record<string, any> = {};

            for (const dateStr of eligibleDates) {
                const record = userRecords.find((r) => r.attendanceDate === dateStr);
                const dayOfWeek = new Date(dateStr + 'T12:00:00').getDay();
                const isWorkingDay = workingDays.includes(dayOfWeek);

                let status = 'Off';

                const approvedLeave = userLeaves.find((l) => l.startDate <= dateStr && l.endDate >= dateStr);
                if (approvedLeave && (!record || !record.checkInTime)) {
                    status = 'On Leave';
                    matrix[dateStr] = { status, checkIn: null, checkOut: null, workingHours: null };
                    continue;
                }

                if (!isWorkingDay && (!record || (!record.checkInTime && !record.isAbsent))) {
                    status = 'Off';
                    matrix[dateStr] = { status, checkIn: null, checkOut: null, workingHours: null };
                    continue;
                }

                actualEligibleCount++;

                if (!record) {
                    if (dateStr !== todayIST) {
                        absentDays++;
                        status = 'Absent';
                    } else {
                        status = 'NotMarked';
                    }
                } else if (record.isAbsent) {
                    absentDays++;
                    status = 'Absent';
                } else if (record.checkInTime) {
                    presentDays++;
                    if (record.isLate) lateDays++;
                    if (record.isHalfDay) halfDays++;
                    if (record.isNightShift) nightShiftDays++;
                    if (record.isAutoCheckedOut) autoCheckOutDays++;

                    if (record.isAutoCheckedOut) {
                        status = 'AutoCheckedOut';
                    } else {
                        status = record.isLate ? 'Late' : 'Present';
                        if (record.isHalfDay) status += ' (Half)';
                    }

                    if (record.checkInTime && record.checkOutTime) {
                        totalMinutes +=
                            (new Date(record.checkOutTime).getTime() -
                                new Date(record.checkInTime).getTime()) /
                            60000;
                    }
                } else {
                    if (dateStr !== todayIST) {
                        absentDays++;
                        status = 'Absent';
                    } else {
                        status = 'NotMarked';
                    }
                }

                let checkIn: string | null = null;
                let checkOut: string | null = null;
                let workingHours: number | null = null;

                if (record?.checkInTime) {
                    checkIn = new Date(record.checkInTime).toLocaleTimeString('en-US', {
                        timeZone: 'Asia/Kolkata',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                    });
                }
                if (record?.checkOutTime) {
                    checkOut = new Date(record.checkOutTime).toLocaleTimeString('en-US', {
                        timeZone: 'Asia/Kolkata',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                    });
                    if (record.checkInTime) {
                        workingHours = Number(
                            (
                                (new Date(record.checkOutTime).getTime() -
                                    new Date(record.checkInTime).getTime()) /
                                3600000
                            ).toFixed(1),
                        );
                    }
                }

                matrix[dateStr] = { status, checkIn, checkOut, workingHours };
            }

            grandTotalPresent += presentDays;
            grandTotalAbsent += absentDays;
            grandTotalLate += lateDays;
            grandTotalHalfDay += halfDays;
            grandTotalNightShifts += nightShiftDays;
            grandTotalAutoCheckOuts += autoCheckOutDays;

            return {
                id: u.id,
                name: u.fullName || u.name,
                roles: (u.roles || []).map((r) => r.name),
                joinDate: userJoinDate,
                eligibleDays: actualEligibleCount,
                presentDays,
                lateDays,
                absentDays,
                halfDays,
                nightShiftDays,
                autoCheckOutDays,
                totalWorkingMinutes: Math.floor(totalMinutes),
                attendanceRate:
                    actualEligibleCount > 0
                        ? Math.round((presentDays / actualEligibleCount) * 100)
                        : 0,
                matrix,
            };
        });

        const filteredStaff = lateOnly
            ? staffSummary.filter((s) => s.lateDays > 0)
            : staffSummary;

        return {
            meta: {
                startDate,
                endDate,
                totalDays: allDates.length,
                totalStaff: users.length,
            },
            totals: {
                present: grandTotalPresent,
                absent: grandTotalAbsent,
                late: grandTotalLate,
                halfDay: grandTotalHalfDay,
                nightShifts: grandTotalNightShifts,
                autoCheckOuts: grandTotalAutoCheckOuts,
            },
            staff: filteredStaff,
        };
    }

    // ============================
    // STAFF LIST FOR REPORT FILTERS
    // ============================

    async getStaffListForReport(admin: User) {
        const whereClause: any = { isActive: true };
        if (admin.companyId) {
            whereClause.companyId = admin.companyId;
        }

        const users = await this.userRepo.find({
            where: whereClause,
            relations: { roles: true },
            order: { fullName: 'ASC' },
        });

        return users.map((u) => ({
            id: u.id,
            name: u.fullName || u.name,
            roles: (u.roles || []).map((r) => ({ id: r.id, name: r.name })),
        }));
    }
}
