// backend/src/modules/timesheet/timesheet.service.ts
import { Injectable, OnModuleInit, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { TimeLog } from './entities/time-log.entity';
import { AttendanceRecord } from './entities/attendance-record.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Task } from '../tasks/entities/task.entity';
import { LogTimeDto } from './dto/log-time.dto';
import { Holiday } from '../calendar/entities/holiday.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { Attendance } from '../attendance/attendance.entity';
import { UserRole } from '../../common/constants/roles.enum';
import { isSuperAdminUser } from '../../common/utils/rbac.util';

@Injectable()
export class TimesheetService implements OnModuleInit {
    constructor(
        @InjectRepository(TimeLog)
        private readonly timeLogRepo: Repository<TimeLog>,
        @InjectRepository(AttendanceRecord)
        private readonly attendanceRepo: Repository<AttendanceRecord>,
        @InjectRepository(Attendance)
        private readonly mainAttendanceRepo: Repository<Attendance>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(Task)
        private readonly taskRepo: Repository<Task>,
        @InjectRepository(Holiday)
        private readonly holidayRepo: Repository<Holiday>,
        @InjectRepository(LeaveRequest)
        private readonly leaveRepo: Repository<LeaveRequest>,
    ) { }

    async onModuleInit() {
        await this.seedSampleTimesheetData();
    }

    /**
     * Seeds initial mock data corresponding to Section 7.6 (SCR-TK-06 Figure 12)
     * Week: 05 - 11 Oct 2026
     */
    async seedSampleTimesheetData() {
        const count = await this.timeLogRepo.count();
        if (count > 0) return;

        const allUsers = await this.userRepo.find();
        if (allUsers.length === 0) return;

        const primaryUser = allUsers[0]; // e.g. Aarav Mehta / employee.01

        // 1. Ensure sample tasks exist matching the screenshot
        let task1 = await this.taskRepo.findOne({ where: { taskCode: 'PRJ014-29' } });
        if (!task1) {
            task1 = await this.taskRepo.save({
                taskCode: 'PRJ014-29',
                title: 'API contract',
                description: 'API contract definition for external client portal integration.',
                status: 'In Progress',
                priority: 'High',
                assigneeId: primaryUser.id,
                assignees: [primaryUser],
                watchers: [],
                reporterId: primaryUser.id,
                dueDate: '2026-10-15',
                estimatedHours: 20,
                loggedHours: 14.5,
            });
        }

        let task2 = await this.taskRepo.findOne({ where: { taskCode: 'PRJ014-27' } });
        if (!task2) {
            task2 = await this.taskRepo.save({
                taskCode: 'PRJ014-27',
                title: 'Payment retry',
                description: 'Implement exponential backoff retry logic for failed payment webhooks.',
                status: 'In Progress',
                priority: 'Critical',
                assigneeId: primaryUser.id,
                assignees: [primaryUser],
                watchers: [],
                reporterId: primaryUser.id,
                dueDate: '2026-10-18',
                estimatedHours: 15,
                loggedHours: 9,
            });
        }

        let task3 = await this.taskRepo.findOne({ where: { taskCode: 'HR-12' } });
        if (!task3) {
            task3 = await this.taskRepo.save({
                taskCode: 'HR-12',
                title: 'Onboarding list',
                description: 'Prepare checklist and asset provisioning for incoming engineering cohort.',
                status: 'To Do',
                priority: 'Medium',
                assigneeId: primaryUser.id,
                assignees: [primaryUser],
                watchers: [],
                reporterId: primaryUser.id,
                dueDate: '2026-10-22',
                estimatedHours: 8,
                loggedHours: 3.5,
            });
        }

        // 2. Seed Attendance records for the week 2026-10-05 to 2026-10-11
        // Mon 05: 8.5, Tue 06: 8.0, Wed 07: 8.5, Thu 08: 8.0, Fri 09: 5.5
        const attendanceData = [
            { date: '2026-10-05', attendedHours: 8.5, checkIn: '09:00', checkOut: '17:30' },
            { date: '2026-10-06', attendedHours: 8.0, checkIn: '09:15', checkOut: '17:15' },
            { date: '2026-10-07', attendedHours: 8.5, checkIn: '09:00', checkOut: '17:30' },
            { date: '2026-10-08', attendedHours: 8.0, checkIn: '09:30', checkOut: '17:30' },
            { date: '2026-10-09', attendedHours: 5.5, checkIn: '10:00', checkOut: '15:30' },
        ];

        for (const att of attendanceData) {
            const exists = await this.attendanceRepo.findOne({
                where: { userId: primaryUser.id, date: att.date },
            });
            if (!exists) {
                await this.attendanceRepo.save({
                    userId: primaryUser.id,
                    date: att.date,
                    attendedHours: att.attendedHours,
                    checkInTime: att.checkIn,
                    checkOutTime: att.checkOut,
                    status: 'Present',
                });
            }
        }

        // 3. Seed exact TimeLog matrix from SCR-TK-06 Figure 12
        // PRJ014-29: Mon 3, Tue 2.5, Wed 4, Thu 3, Fri 2
        // PRJ014-27: Mon 2, Tue 3, Thu 2.5, Fri 1.5
        // HR-12: Tue 1, Wed 1, Fri 1.5
        // Meetings: Mon 1.5, Tue 1, Wed 1.5, Thu 1, Fri 1.5
        // Training: Wed 1, Thu 1
        const sampleLogs: { taskId?: string; category: string; date: string; hours: number }[] = [
            // PRJ014-29 API contract
            { taskId: task1.id, category: 'Task', date: '2026-10-05', hours: 3 },
            { taskId: task1.id, category: 'Task', date: '2026-10-06', hours: 2.5 },
            { taskId: task1.id, category: 'Task', date: '2026-10-07', hours: 4 },
            { taskId: task1.id, category: 'Task', date: '2026-10-08', hours: 3 },
            { taskId: task1.id, category: 'Task', date: '2026-10-09', hours: 2 },

            // PRJ014-27 Payment retry
            { taskId: task2.id, category: 'Task', date: '2026-10-05', hours: 2 },
            { taskId: task2.id, category: 'Task', date: '2026-10-06', hours: 3 },
            { taskId: task2.id, category: 'Task', date: '2026-10-08', hours: 2.5 },
            { taskId: task2.id, category: 'Task', date: '2026-10-09', hours: 1.5 },

            // HR-12 Onboarding list
            { taskId: task3.id, category: 'Task', date: '2026-10-06', hours: 1 },
            { taskId: task3.id, category: 'Task', date: '2026-10-07', hours: 1 },
            { taskId: task3.id, category: 'Task', date: '2026-10-09', hours: 1.5 },

            // Meetings
            { category: 'Meetings', date: '2026-10-05', hours: 1.5 },
            { category: 'Meetings', date: '2026-10-06', hours: 1 },
            { category: 'Meetings', date: '2026-10-07', hours: 1.5 },
            { category: 'Meetings', date: '2026-10-08', hours: 1 },
            { category: 'Meetings', date: '2026-10-09', hours: 1.5 },

            // Training
            { category: 'Training', date: '2026-10-07', hours: 1 },
            { category: 'Training', date: '2026-10-08', hours: 1 },
        ];

        for (const log of sampleLogs) {
            await this.timeLogRepo.save({
                userId: primaryUser.id,
                taskId: log.taskId || null,
                category: log.category,
                date: log.date,
                hours: log.hours,
                notes: 'Seeded timesheet log',
            });
        }

        console.log('✅ Seeded default Timesheet data (SCR-TK-06 Figure 12)');
    }

    /**
     * Parse YYYY-MM-DD cleanly at midday to prevent any DST/timezone shifts
     */
    private parseDateYMD(dateStr?: string): Date {
        if (!dateStr) return new Date();
        const parts = dateStr.split('-');
        if (parts.length === 3) {
            const y = Number(parts[0]);
            const m = Number(parts[1]) - 1;
            const d = Number(parts[2]);
            if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
                return new Date(y, m, d, 12, 0, 0);
            }
        }
        const parsed = new Date(dateStr);
        return isNaN(parsed.getTime()) ? new Date() : parsed;
    }

    /**
     * Get start of week (Monday) for a given date
     */
    private getMonday(d: Date): Date {
        const date = new Date(d);
        const day = date.getDay();
        const diff = date.getDate() - day + (day === 0 ? -6 : 1);
        const mon = new Date(date.setDate(diff));
        mon.setHours(12, 0, 0, 0);
        return mon;
    }

    /**
     * Format Date to YYYY-MM-DD
     */
    private formatDate(d: Date): string {
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    /**
     * Returns the full weekly timesheet matrix for the logged-in user
     */
    async getWeeklyTimesheet(user: User, targetWeekDate?: string) {
        // Defaults to current week (today) if not passed
        const baseDate = this.parseDateYMD(targetWeekDate);
        const monday = this.getMonday(baseDate);
        const days: { date: string; dayShort: string; dayNumber: string; fullDay: string }[] = [];
        const dayNames = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
        const fullDayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

        for (let i = 0; i < 7; i++) {
            const cur = new Date(monday);
            cur.setDate(monday.getDate() + i);
            const dateStr = this.formatDate(cur);
            const dayNum = String(cur.getDate()).padStart(2, '0');
            days.push({
                date: dateStr,
                dayShort: dayNames[i],
                dayNumber: dayNum,
                fullDay: fullDayNames[i],
            });
        }

        const startDateStr = days[0].date;
        const endDateStr = days[6].date;

        // Calculate following Monday (Week locks date)
        const nextMonday = new Date(monday);
        nextMonday.setDate(monday.getDate() + 7);
        const nextMondayDate = nextMonday.getDate();
        const weekLocksLabel = `Mon ${String(nextMondayDate).padStart(2, '0')}`;

        // Check if locked: week is locked if current date is strictly after following Monday 23:59:59
        const now = new Date();
        const lockDeadline = new Date(nextMonday);
        lockDeadline.setHours(23, 59, 59, 999);
        const isLocked = now > lockDeadline;

        // 1. Fetch time logs for user in date range
        const logs = await this.timeLogRepo.find({
            where: {
                userId: user.id,
                date: Between(startDateStr, endDateStr),
            },
            relations: ['task'],
        });

        // 2. Fetch attendance records for this user in date range from both tables
        const [attendanceRecords, mainAttendances] = await Promise.all([
            this.attendanceRepo.find({
                where: {
                    userId: user.id,
                    date: Between(startDateStr, endDateStr),
                },
            }),
            this.mainAttendanceRepo.find({
                where: {
                    userId: user.id,
                    attendanceDate: Between(startDateStr, endDateStr),
                },
            }),
        ]);

        // 3. Fetch leaves & holidays for conflict detection
        const userLeaves = await this.leaveRepo.find({
            where: {
                userId: user.id,
                status: In(['Approved', 'Pending', 'Pending HR']),
            },
        });
        const holidays = await this.holidayRepo.find();

        // Map daily attendance (strictly 0 if no check-in)
        const attendanceMap = new Map<string, number>();
        const todayStr = this.getTodayDateStr();

        // Cross-reference primary attendance table
        for (const ma of mainAttendances) {
            if (!ma.checkInTime || ma.isAbsent) {
                attendanceMap.set(ma.attendanceDate, 0);
                continue;
            }
            let hrs = 0;
            if (ma.checkOutTime) {
                const durationMs = new Date(ma.checkOutTime).getTime() - new Date(ma.checkInTime).getTime();
                hrs = Math.max(0, Number((durationMs / (1000 * 60 * 60)).toFixed(2)));
            } else if (ma.attendanceDate === todayStr) {
                const durationMs = Date.now() - new Date(ma.checkInTime).getTime();
                hrs = Math.max(0, Number((durationMs / (1000 * 60 * 60)).toFixed(2)));
            }
            attendanceMap.set(ma.attendanceDate, hrs);
        }

        // Cross-reference timesheet attendance records table
        for (const att of attendanceRecords) {
            if (!att.checkInTime || att.status === 'Absent') {
                if (!attendanceMap.has(att.date)) {
                    attendanceMap.set(att.date, 0);
                }
                continue;
            }
            let hours = Number(att.attendedHours) || 0;
            if (att.date === todayStr && att.checkInTime && !att.checkOutTime) {
                const { attendedHours: liveHours } = this.calculateDuration(att.checkInTime);
                hours = liveHours;
            }
            const existing = attendanceMap.get(att.date) || 0;
            attendanceMap.set(att.date, Math.max(existing, hours));
        }

        // Group logs by item: tasks and non-task categories
        const taskMap = new Map<string, { id: string; code: string; title: string; hours: number[] }>();
        const categoryMap = new Map<string, { category: string; hours: number[] }>();

        // Ensure default categories Meetings and Training are present in list
        categoryMap.set('Meetings', { category: 'Meetings', hours: [0, 0, 0, 0, 0, 0, 0] });
        categoryMap.set('Training', { category: 'Training', hours: [0, 0, 0, 0, 0, 0, 0] });

        // Also fetch user's active/pending tasks so user can log directly
        const activeTasks = await this.getActiveTasksForUser(user);
        for (const t of activeTasks) {
            taskMap.set(t.id, {
                id: t.id,
                code: t.taskCode,
                title: t.title,
                hours: [0, 0, 0, 0, 0, 0, 0],
            });
        }

        // Fill recorded hours into matrix
        for (const log of logs) {
            const dayIndex = days.findIndex((d) => d.date === log.date);
            if (dayIndex === -1) continue;
            const hrs = Number(log.hours);

            if (log.taskId && log.task) {
                if (!taskMap.has(log.taskId)) {
                    taskMap.set(log.taskId, {
                        id: log.taskId,
                        code: log.task.taskCode,
                        title: log.task.title,
                        hours: [0, 0, 0, 0, 0, 0, 0],
                    });
                }
                const entry = taskMap.get(log.taskId)!;
                entry.hours[dayIndex] += hrs;
            } else {
                const cat = log.category || 'Meetings';
                if (!categoryMap.has(cat)) {
                    categoryMap.set(cat, { category: cat, hours: [0, 0, 0, 0, 0, 0, 0] });
                }
                const entry = categoryMap.get(cat)!;
                entry.hours[dayIndex] += hrs;
            }
        }

        // Compute daily totals & warnings
        const dailyLoggedTotals = [0, 0, 0, 0, 0, 0, 0];
        const dailyAttendedTotals = [0, 0, 0, 0, 0, 0, 0];
        const dayWarnings: string[] = [];
        const dayFlags: {
            date: string;
            isOverAttended: boolean;
            isOnLeave: boolean;
            isHoliday: boolean;
        }[] = [];

        for (let i = 0; i < 7; i++) {
            const dateStr = days[i].date;
            // Sum logged hours for day i
            for (const t of taskMap.values()) {
                dailyLoggedTotals[i] += t.hours[i];
            }
            for (const c of categoryMap.values()) {
                dailyLoggedTotals[i] += c.hours[i];
            }

            // Attended hours (strictly 0 if no check-in recorded)
            const attendedHrs = attendanceMap.get(dateStr) || 0;
            dailyAttendedTotals[i] = attendedHrs;

            // Check if on leave
            const onLeave = userLeaves.some((l) => l.startDate <= dateStr && l.endDate >= dateStr);
            // Check if holiday
            const isHol = holidays.some((h) => h.date === dateStr);

            const isOverAttended = dailyLoggedTotals[i] > dailyAttendedTotals[i];

            dayFlags.push({
                date: dateStr,
                isOverAttended,
                isOnLeave: onLeave,
                isHoliday: isHol,
            });

            if (isOverAttended) {
                if (dailyAttendedTotals[i] === 0) {
                    dayWarnings.push(
                        `${days[i].fullDay} ${days[i].dayNumber}: ${dailyLoggedTotals[i]} h logged but no check-in recorded (0 h attended).`
                    );
                } else {
                    dayWarnings.push(
                        `${days[i].fullDay} ${days[i].dayNumber}: ${dailyLoggedTotals[i]} h logged but only ${dailyAttendedTotals[i]} h attended. Please review.`
                    );
                }
            }
            if (dailyLoggedTotals[i] > 0 && onLeave) {
                dayWarnings.push(
                    `${days[i].fullDay} ${days[i].dayNumber}: Hours logged on an approved leave day.`
                );
            }
            if (dailyLoggedTotals[i] > 0 && isHol) {
                dayWarnings.push(
                    `${days[i].fullDay} ${days[i].dayNumber}: Hours logged on a company holiday.`
                );
            }
        }

        const totalLogged = dailyLoggedTotals.reduce((a, b) => a + b, 0);
        const totalAttended = dailyAttendedTotals.reduce((a, b) => a + b, 0);

        // Filter task rows that have hours or are active
        const taskRows = Array.from(taskMap.values()).filter(
            (t) => t.hours.some((h) => h > 0) || activeTasks.some((at) => at.id === t.id)
        );

        const categoryRows = Array.from(categoryMap.values());

        // Header label e.g. "05 - 11 Oct 2026"
        const startMonthName = monday.toLocaleString('en-US', { month: 'short' });
        const startYear = monday.getFullYear();
        const weekLabel = `${days[0].dayNumber} - ${days[6].dayNumber} ${startMonthName} ${startYear}`;

        return {
            weekLabel,
            isCurrentWeek: this.formatDate(monday) === this.formatDate(this.getMonday(new Date())),
            weekStartDate: startDateStr,
            weekEndDate: endDateStr,
            weekLocksLabel,
            isLocked,
            totalLogged,
            totalAttended,
            days: days.map((d, idx) => ({
                ...d,
                logged: dailyLoggedTotals[idx],
                attended: dailyAttendedTotals[idx],
                isOverAttended: dayFlags[idx].isOverAttended,
                isOnLeave: dayFlags[idx].isOnLeave,
                isHoliday: dayFlags[idx].isHoliday,
            })),
            taskRows,
            categoryRows,
            dailyLoggedTotals,
            dailyAttendedTotals,
            warnings: dayWarnings,
        };
    }

    /**
     * Retrieve active & pending tasks available for an employee to log time against
     */
    async getActiveTasksForUser(user: User): Promise<Task[]> {
        const tasks = await this.taskRepo
            .createQueryBuilder('task')
            .leftJoinAndSelect('task.assignees', 'assignees')
            .leftJoinAndSelect('task.project', 'project')
            .leftJoin('task.subtasks', 'subtask')
            .where('task.status IN (:...statuses)', { statuses: ['To Do', 'In Progress', 'In Review', 'Blocked'] })
            .andWhere('(task.assigneeId = :userId OR assignees.id = :userId OR subtask.assigneeId = :userId)', { userId: user.id })
            .orderBy('task.updatedAt', 'DESC')
            .getMany();

        return tasks;
    }

    /**
     * Log time spent on an active or pending task or non-task category
     */
    async logTime(user: User, dto: LogTimeDto): Promise<TimeLog> {
        // 1. Validate quarter-hour increment (0.25, 0.5, 0.75, 1.0, etc.)
        const remainder = Math.round((dto.hours % 0.25) * 100) / 100;
        if (remainder !== 0 && remainder !== 0.25) {
            throw new BadRequestException('Logged hours must be in quarter-hour increments (e.g. 0.25, 0.5, 1.25, 2.0)');
        }

        // 2. Validate week lock (locks following Monday 23:59:59)
        const logDate = this.parseDateYMD(dto.date);
        const monday = this.getMonday(logDate);
        const lockDeadline = new Date(monday);
        lockDeadline.setDate(monday.getDate() + 7);
        lockDeadline.setHours(23, 59, 59, 999);

        const now = new Date();
        // If current date is past the lock deadline, modifications are locked
        if (now > lockDeadline) {
            throw new ForbiddenException(
                `Timesheet for the week of ${this.formatDate(monday)} locked on Mon ${String(lockDeadline.getDate()).padStart(2, '0')}. Contact HR Admin for adjustments.`
            );
        }

        let targetTask: Task | null = null;
        if (dto.taskId) {
            targetTask = await this.taskRepo.findOne({
                where: { id: dto.taskId },
                relations: ['assignees', 'subtasks'],
            });
            if (!targetTask) {
                throw new NotFoundException('Selected task not found');
            }

            // Verify user is assigned to this task or subtask (or Super Admin)
            const isAssignee = targetTask.assigneeId === user.id ||
                targetTask.assignees?.some(a => a.id === user.id) ||
                targetTask.subtasks?.some(st => st.assigneeId === user.id);

                if (!isAssignee && !isSuperAdminUser(user)) {
                    throw new ForbiddenException('You can only log time for tasks assigned to you.');
                }
            }

            // 3. Save TimeLog
            const timeLog = this.timeLogRepo.create({
                userId: user.id,
                taskId: targetTask?.id || null,
                category: targetTask ? 'Task' : (dto.category || 'Meetings'),
                date: dto.date,
                hours: dto.hours,
                notes: dto.notes || null,
            });

            const saved = await this.timeLogRepo.save(timeLog);

            // 4. Increment task logged_hours if logged against a task
            if (targetTask) {
                const currentLogged = Number(targetTask.loggedHours) || 0;
                targetTask.loggedHours = currentLogged + Number(dto.hours);
                await this.taskRepo.save(targetTask);
            }

            return saved;
        }

    /**
     * Delete a time log entry and recalculate task logged_hours
     */
    async deleteTimeLog(user: User, logId: string) {
            const log = await this.timeLogRepo.findOne({
                where: { id: logId, userId: user.id },
                relations: ['task'],
            });

            if (!log) {
                throw new NotFoundException('Time log entry not found or unauthorized');
            }

            if (log.task) {
                const current = Number(log.task.loggedHours) || 0;
                log.task.loggedHours = Math.max(0, current - Number(log.hours));
                await this.taskRepo.save(log.task);
            }

            await this.timeLogRepo.remove(log);
            return { message: 'Time log deleted successfully' };
        }

    /**
     * Helper to get today's date formatted as YYYY-MM-DD
     */
    private getTodayDateStr(): string {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    /**
     * Helper to get current local time formatted as HH:mm
     */
    private getCurrentTimeStr(): string {
        const d = new Date();
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
    }

    /**
     * Calculate elapsed duration string e.g. "6h 10m so far" or "Just now"
     */
    private calculateDuration(checkInStr: string, checkOutStr?: string | null): { durationText: string; attendedHours: number } {
        const [inH, inM] = checkInStr.split(':').map(Number);
        const inMinutes = inH * 60 + inM;

        let outMinutes: number;
        if (checkOutStr) {
            const [outH, outM] = checkOutStr.split(':').map(Number);
            outMinutes = outH * 60 + outM;
        } else {
            const now = new Date();
            outMinutes = now.getHours() * 60 + now.getMinutes();
        }

        const diffMinutes = Math.max(0, outMinutes - inMinutes);
        const hours = Math.floor(diffMinutes / 60);
        const mins = diffMinutes % 60;
        const attendedHours = Math.round((diffMinutes / 60) * 100) / 100;

        if (diffMinutes < 1) {
            return { durationText: 'Just now', attendedHours: 0 };
        }
        if (checkOutStr) {
            return { durationText: `${hours}h ${mins}m completed`, attendedHours };
        }
        return { durationText: `${hours}h ${mins}m so far`, attendedHours };
    }

    /**
     * Get attendance record for today for the logged-in user
     */
    async getTodayAttendance(user: User) {
        const todayStr = this.getTodayDateStr();
        const record = await this.attendanceRepo.findOne({
            where: { userId: user.id, date: todayStr },
        });

        if (!record || !record.checkInTime) {
            return {
                date: todayStr,
                isCheckedIn: false,
                isCompleted: false,
                canCheckIn: true,
                checkInTime: null,
                checkOutTime: null,
                attendedHours: 0,
                durationText: 'Tap to start your work timer',
                status: 'Not Checked In',
            };
        }

        const isCompleted = !!record.checkOutTime;
        const isCheckedIn = !isCompleted;
        const { durationText, attendedHours } = this.calculateDuration(
            record.checkInTime,
            record.checkOutTime,
        );

        return {
            id: record.id,
            date: record.date,
            isCheckedIn,
            isCompleted,
            canCheckIn: !isCompleted,
            checkInTime: record.checkInTime,
            checkOutTime: record.checkOutTime,
            attendedHours: isCompleted ? Number(record.attendedHours) : attendedHours,
            durationText: isCompleted ? `Shift completed (${durationText})` : durationText,
            status: record.status || (isCompleted ? 'Present' : 'Active'),
        };
    }

    /**
     * Check in for today
     */
    async checkIn(user: User) {
        const todayStr = this.getTodayDateStr();
        const timeStr = this.getCurrentTimeStr();

        let record = await this.attendanceRepo.findOne({
            where: { userId: user.id, date: todayStr },
        });

        if (record && record.checkInTime && !record.checkOutTime) {
            const { durationText, attendedHours } = this.calculateDuration(record.checkInTime);
            return {
                message: `Already checked in at ${record.checkInTime}`,
                record: {
                    id: record.id,
                    date: record.date,
                    isCheckedIn: true,
                    isCompleted: false,
                    canCheckIn: false,
                    checkInTime: record.checkInTime,
                    checkOutTime: null,
                    attendedHours,
                    durationText,
                    status: record.status || 'Active',
                },
            };
        }

        // Once checked out, user can only check in again on the next day
        if (record && record.checkOutTime) {
            throw new BadRequestException('You have already checked out for today. You can only check in again on the next day.');
        }

        if (!record) {
            record = this.attendanceRepo.create({
                userId: user.id,
                date: todayStr,
                checkInTime: timeStr,
                checkOutTime: null,
                attendedHours: 0,
                status: 'Present',
            });
        } else {
            record.checkInTime = timeStr;
            record.checkOutTime = null;
            record.attendedHours = 0;
            record.status = 'Present';
        }

        const saved = await this.attendanceRepo.save(record);

        return {
            message: `Checked in successfully at ${timeStr}`,
            record: {
                id: saved.id,
                date: saved.date,
                isCheckedIn: true,
                isCompleted: false,
                canCheckIn: false,
                checkInTime: saved.checkInTime,
                checkOutTime: null,
                attendedHours: 0,
                durationText: 'Just now',
                status: 'Active',
            },
        };
    }

    /**
     * Check out for today
     */
    async checkOut(user: User) {
        const todayStr = this.getTodayDateStr();
        const timeStr = this.getCurrentTimeStr();

        const record = await this.attendanceRepo.findOne({
            where: { userId: user.id, date: todayStr },
        });

        if (!record || !record.checkInTime) {
            throw new BadRequestException('You have not checked in today.');
        }

        if (record.checkOutTime) {
            throw new BadRequestException('You have already checked out for today. You can only check in again on the next day.');
        }

        record.checkOutTime = timeStr;
        const { durationText, attendedHours } = this.calculateDuration(
            record.checkInTime,
            record.checkOutTime,
        );

        record.attendedHours = attendedHours;
        record.status = attendedHours >= 4.5 ? 'Present' : 'Half Day';

        const saved = await this.attendanceRepo.save(record);

        return {
            message: `Checked out successfully at ${timeStr}. Total attended: ${attendedHours} hrs`,
            record: {
                id: saved.id,
                date: saved.date,
                isCheckedIn: false,
                isCompleted: true,
                canCheckIn: false,
                checkInTime: saved.checkInTime,
                checkOutTime: saved.checkOutTime,
                attendedHours: Number(saved.attendedHours),
                durationText,
                status: saved.status,
            },
        };
    }
}

