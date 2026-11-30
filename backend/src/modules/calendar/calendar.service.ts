import { Injectable, OnModuleInit, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Holiday } from './entities/holiday.entity';
import { userHasPermission } from '../../common/utils/rbac.util';

@Injectable()
export class CalendarService implements OnModuleInit {
    constructor(
        @InjectRepository(LeaveRequest) private leaveRequestRepo: Repository<LeaveRequest>,
        @InjectRepository(User) private userRepo: Repository<User>,
        @InjectRepository(Holiday) private holidayRepo: Repository<Holiday>,
    ) { }

    async onModuleInit() {
        // Seed default 2026 Company Holidays if none exist
        const count = await this.holidayRepo.count();
        if (count === 0) {
            await this.holidayRepo.save([
                { name: 'Republic Day', date: '2026-01-26', type: 'Holiday', isMandatory: true },
                { name: 'Maha Shivratri', date: '2026-02-15', type: 'Holiday', isMandatory: true },
                { name: 'Holi', date: '2026-03-04', type: 'Holiday', isMandatory: true },
                { name: 'Id-ul-Fitr', date: '2026-03-21', type: 'Holiday', isMandatory: true },
                { name: 'Good Friday', date: '2026-04-03', type: 'Holiday', isMandatory: true },
                { name: 'Ambedkar Jayanti', date: '2026-04-14', type: 'Optional Holiday', isMandatory: false },
                { name: 'Labour Day / May Day', date: '2026-05-01', type: 'Holiday', isMandatory: true },
                { name: 'Independence Day', date: '2026-08-15', type: 'Holiday', isMandatory: true },
                { name: 'Gandhi Jayanti', date: '2026-10-02', type: 'Holiday', isMandatory: true },
                { name: 'Dussehra (Vijay Dashami)', date: '2026-10-20', type: 'Holiday', isMandatory: true },
                { name: 'Diwali (Deepavali)', date: '2026-11-08', type: 'Holiday', isMandatory: true },
                { name: 'Govardhan Puja', date: '2026-11-09', type: 'Optional Holiday', isMandatory: false },
                { name: 'Bhai Dooj', date: '2026-11-11', type: 'Optional Holiday', isMandatory: false },
                { name: 'Guru Nanak Jayanti', date: '2026-11-24', type: 'Holiday', isMandatory: true },
                { name: 'Christmas Day', date: '2026-12-25', type: 'Holiday', isMandatory: true },
            ]);
            console.log('✅ Seeded default 2026 Company Holidays & Optional Offs');
        }
    }

    // Admin-Only: Add a Company Off, Holiday, Birthday or Celebration
    async addHoliday(admin: User | string, dto: { name: string; date: string; type?: string; description?: string; isMandatory?: boolean }) {
        if (!dto.name || !dto.name.trim()) {
            throw new BadRequestException('Title is mandatory');
        }
        if (!dto.date) {
            throw new BadRequestException('Date is mandatory');
        }

        const validTypes = ['Holiday', 'Optional Holiday', 'Event', 'Celebration', 'Birthday', 'Anniversary'];
        const type = validTypes.includes(dto.type || '') ? dto.type! : 'Holiday';

        const adminId = typeof admin === 'string' ? admin : admin.id;
        const companyId = typeof admin === 'object' && admin ? admin.companyId : null;

        const holiday = this.holidayRepo.create({
            name: dto.name.trim(),
            date: dto.date,
            type,
            isMandatory: dto.isMandatory !== false,
            description: dto.description || null,
            createdBy: adminId,
            companyId,
        });

        const saved = await this.holidayRepo.save(holiday);
        return {
            message: `${type} '${saved.name}' created successfully`,
            holiday: saved,
        };
    }

    // Admin-Only: Delete an Off or Celebration
    async deleteHoliday(id: string) {
        const item = await this.holidayRepo.findOne({ where: { id } });
        if (!item) throw new NotFoundException('Event / Holiday / Off not found');
        await this.holidayRepo.delete(id);
        return { message: `'${item.name}' deleted successfully` };
    }

    // Admin-Only: Copy company offs from previous year into target year
    async copyLastYearOffs(admin: User, targetYear?: number, sourceYear?: number) {
        const currentYear = new Date().getFullYear();
        const effectiveTargetYear = targetYear ? Number(targetYear) : currentYear;
        const effectiveSourceYear = sourceYear ? Number(sourceYear) : effectiveTargetYear - 1;

        // 1. Fetch holidays/offs from sourceYear
        const sourceStart = `${effectiveSourceYear}-01-01`;
        const sourceEnd = `${effectiveSourceYear}-12-31`;

        const whereClause: any = {
            date: Between(sourceStart, sourceEnd),
        };
        if (admin.companyId) {
            whereClause.companyId = admin.companyId;
        }

        const lastYearHolidays = await this.holidayRepo.find({
            where: whereClause,
            order: { date: 'ASC' },
        });

        // 2. If no last year list exists, return clear indicator and message
        if (lastYearHolidays.length === 0) {
            return {
                success: false,
                message: `No company offs found for last year (${effectiveSourceYear}) to copy.`,
                copiedCount: 0,
                sourceYear: effectiveSourceYear,
                targetYear: effectiveTargetYear,
            };
        }

        // 3. Fetch existing holidays in targetYear to prevent duplicates
        const targetStart = `${effectiveTargetYear}-01-01`;
        const targetEnd = `${effectiveTargetYear}-12-31`;
        const targetWhereClause: any = {
            date: Between(targetStart, targetEnd),
        };
        if (admin.companyId) {
            targetWhereClause.companyId = admin.companyId;
        }
        const existingTargetHolidays = await this.holidayRepo.find({
            where: targetWhereClause,
        });

        const existingKeys = new Set(
            existingTargetHolidays.map((h) => `${h.name.trim().toLowerCase()}_${h.date}`)
        );
        const existingNames = new Set(
            existingTargetHolidays.map((h) => h.name.trim().toLowerCase())
        );

        const holidaysToCreate: Partial<Holiday>[] = [];
        let skippedCount = 0;

        for (const item of lastYearHolidays) {
            const dateParts = item.date.split('-');
            if (dateParts.length !== 3) continue;
            const month = dateParts[1];
            let day = dateParts[2];

            // Leap year safety check for Feb 29
            if (month === '02' && day === '29') {
                const isLeap = (effectiveTargetYear % 4 === 0 && effectiveTargetYear % 100 !== 0) || (effectiveTargetYear % 400 === 0);
                if (!isLeap) {
                    day = '28';
                }
            }

            const newDate = `${effectiveTargetYear}-${month}-${day}`;
            const key = `${item.name.trim().toLowerCase()}_${newDate}`;

            // Skip if duplicate exists
            if (existingKeys.has(key) || existingNames.has(item.name.trim().toLowerCase())) {
                skippedCount++;
                continue;
            }

            holidaysToCreate.push({
                name: item.name.trim(),
                date: newDate,
                type: item.type || 'Holiday',
                isMandatory: item.isMandatory !== false,
                description: item.description || null,
                createdBy: admin.id,
                companyId: admin.companyId || null,
            });
        }

        if (holidaysToCreate.length === 0) {
            return {
                success: true,
                message: `All ${lastYearHolidays.length} company off(s) from ${effectiveSourceYear} already exist in ${effectiveTargetYear}.`,
                copiedCount: 0,
                skippedCount,
                sourceYear: effectiveSourceYear,
                targetYear: effectiveTargetYear,
            };
        }

        const saved = await this.holidayRepo.save(holidaysToCreate);

        return {
            success: true,
            message: `Successfully copied ${saved.length} company off(s) from ${effectiveSourceYear} into ${effectiveTargetYear}.`,
            copiedCount: saved.length,
            skippedCount,
            sourceYear: effectiveSourceYear,
            targetYear: effectiveTargetYear,
            holidays: saved,
        };
    }

    // Get all holidays in date range (or all if omitted)
    async getHolidays(startDate?: string, endDate?: string, currentUser?: User) {
        const whereClause: any = {};
        if (currentUser?.companyId) {
            whereClause.companyId = currentUser.companyId;
        }
        if (startDate && endDate) {
            whereClause.date = Between(startDate, endDate);
        }
        return this.holidayRepo.find({
            where: whereClause,
            order: { date: 'ASC' },
        });
    }

    // Unified SCR-CA-01 Company Calendar aggregation
    async getCompanyCalendar(currentUser: User, startDate: string, endDate: string, department?: string) {
        // 1. Fetch holidays / company offs / celebrations
        const allItems = await this.getHolidays(startDate, endDate, currentUser);
        const holidays = allItems.filter(h => ['Holiday', 'Optional Holiday', 'Event'].includes(h.type));
        const customCelebrations = allItems.filter(h => ['Celebration', 'Birthday', 'Anniversary'].includes(h.type));

        // 2. Fetch team leaves in range
        const leaves = await this.getTeamLeaveCalendar(currentUser, startDate, endDate, department);

        // 3. Fetch birthdays and anniversaries from users
        const userWhere: any = { isActive: true };
        if (currentUser.companyId) {
            userWhere.companyId = currentUser.companyId;
        }
        const allUsers = await this.userRepo.find({
            where: userWhere,
            select: ['id', 'fullName', 'department', 'designation', 'dateOfBirth', 'joiningDate', 'showBirthday', 'showAnniversary'],
        });

        const celebrations: any[] = [];
        const startYr = parseInt(startDate.slice(0, 4), 10) || new Date().getFullYear();
        const endYr = parseInt(endDate.slice(0, 4), 10) || startYr;

        allUsers.forEach((u) => {
            if (u.dateOfBirth && u.showBirthday !== false) {
                const rawDob = (u.dateOfBirth as any) instanceof Date ? (u.dateOfBirth as any).toISOString().slice(0, 10) : String(u.dateOfBirth).slice(0, 10);
                const parts = rawDob.split('-');
                if (parts.length === 3) {
                    const bMonth = parts[1].padStart(2, '0');
                    const bDay = parts[2].padStart(2, '0');
                    for (let yr = startYr; yr <= endYr; yr++) {
                        const targetDate = `${yr}-${bMonth}-${bDay}`;
                        if (targetDate >= startDate && targetDate <= endDate) {
                            celebrations.push({
                                id: `bday-${u.id}-${targetDate}`,
                                userId: u.id,
                                title: `🎂 ${u.fullName}'s Birthday`,
                                employeeName: u.fullName,
                                department: u.department,
                                date: targetDate,
                                type: 'Birthday',
                            });
                        }
                    }
                }
            }

            if (u.joiningDate && u.showAnniversary !== false) {
                const rawJoin = (u.joiningDate as any) instanceof Date ? (u.joiningDate as any).toISOString().slice(0, 10) : String(u.joiningDate).slice(0, 10);
                const parts = rawJoin.split('-');
                if (parts.length === 3) {
                    const joinYear = parseInt(parts[0], 10);
                    const jMonth = parts[1].padStart(2, '0');
                    const jDay = parts[2].padStart(2, '0');
                    for (let yr = startYr; yr <= endYr; yr++) {
                        const targetDate = `${yr}-${jMonth}-${jDay}`;
                        const yearsAtCompany = yr - joinYear;
                        if (yearsAtCompany > 0 && targetDate >= startDate && targetDate <= endDate) {
                            celebrations.push({
                                id: `anniv-${u.id}-${targetDate}`,
                                userId: u.id,
                                title: `🎉 ${u.fullName}'s ${yearsAtCompany} Year Work Anniversary`,
                                employeeName: u.fullName,
                                department: u.department,
                                date: targetDate,
                                type: 'Anniversary',
                            });
                        }
                    }
                }
            }
        });

        // Add custom celebrations declared by HR/Super Admin
        customCelebrations.forEach((item) => {
            celebrations.push({
                id: item.id,
                userId: item.createdBy,
                title: item.type === 'Birthday' && !item.name.includes('🎂')
                    ? `🎂 ${item.name}`
                    : item.type === 'Anniversary' && !item.name.includes('🎉')
                        ? `🎉 ${item.name}`
                        : item.name,
                employeeName: item.description || item.name,
                department: 'FeathrTech',
                date: item.date,
                type: item.type,
                description: item.description,
            });
        });

        return {
            holidays,
            leaves,
            celebrations,
        };
    }

    async getTeamLeaveCalendar(currentUser: User, startDate: string, endDate: string, department?: string, status?: string) {
        // 1. Determine which user IDs are visible based on role & filters
        let targetUserIds: string[] = [];

        const isHrOrAdmin = ['HR Admin', 'Super Admin', 'Management'].includes(currentUser.role) || userHasPermission(currentUser, 'leave.view_all');
        const isManager = ['Reporting Manager', 'Project Manager'].includes(currentUser.role) || userHasPermission(currentUser, 'leave.view_team');

        if (isHrOrAdmin) {
            const userQuery: any = department ? { department, isActive: true } : { isActive: true };
            if (currentUser.companyId) {
                userQuery.companyId = currentUser.companyId;
            }
            const users = await this.userRepo.find({ where: userQuery, select: ['id'] });
            targetUserIds = users.map(u => u.id);
        } else if (isManager) {
            // Reporting Manager sees direct reports + self
            const directReports = await this.userRepo.find({
                where: [{ reportingManagerId: currentUser.id, isActive: true }, { id: currentUser.id, isActive: true }],
                select: ['id'],
            });
            targetUserIds = directReports.map(u => u.id);
        } else {
            // Employee sees peers in same team/manager + self
            const peers = await this.userRepo.find({
                where: currentUser.reportingManagerId
                    ? [{ reportingManagerId: currentUser.reportingManagerId, isActive: true }, { id: currentUser.id, isActive: true }]
                    : [{ department: currentUser.department, isActive: true }, { id: currentUser.id, isActive: true }],
                select: ['id'],
            });
            targetUserIds = peers.map(u => u.id);
        }

        if (targetUserIds.length === 0) return [];

        // 2. Fetch leave requests within the date range for these users
        const queryBuilder = this.leaveRequestRepo.createQueryBuilder('leave')
            .leftJoinAndSelect('leave.user', 'user')
            .leftJoinAndSelect('leave.leaveType', 'leaveType')
            .where('leave.userId IN (:...targetUserIds)', { targetUserIds })
            .andWhere('leave.startDate <= :endDate', { endDate })
            .andWhere('leave.endDate >= :startDate', { startDate });

        if (status) {
            queryBuilder.andWhere('leave.status = :status', { status });
        } else {
            // Default: Show Approved, Pending, and Pending HR leaves on the calendar
            queryBuilder.andWhere('leave.status IN (:...statuses)', { statuses: ['Approved', 'Pending', 'Pending HR'] });
        }

        const leaveRequests = await queryBuilder.getMany();

        // 3. Format into structured list with full employee metadata
        return leaveRequests.map(leave => ({
            id: leave.id,
            userId: leave.user?.id,
            employeeName: leave.user?.fullName || 'Employee',
            employeeCode: leave.user?.employeeCode,
            department: leave.user?.department,
            designation: leave.user?.designation,
            leaveTypeCode: leave.leaveType?.code,
            leaveTypeName: leave.leaveType?.name,
            startDate: leave.startDate,
            endDate: leave.endDate,
            totalDays: leave.totalDays,
            sessionType: leave.sessionType, // 'Full Day', 'First Half', 'Second Half'
            status: leave.status, // 'Approved', 'Pending', 'Pending HR'
            reason: leave.reason,
        }));
    }

    // 4. List active company members for celebration planning
    async getMembers(currentUser: User) {
        const userWhere: any = { isActive: true };
        if (currentUser.companyId) {
            userWhere.companyId = currentUser.companyId;
        }
        return this.userRepo.find({
            where: userWhere,
            select: ['id', 'fullName', 'employeeCode', 'department', 'designation', 'dateOfBirth', 'joiningDate', 'showBirthday', 'showAnniversary'],
            order: { fullName: 'ASC' },
        });
    }
}
