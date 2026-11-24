import { Injectable, OnModuleInit, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Holiday } from './entities/holiday.entity';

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

    // Get all holidays in date range (or all if omitted)
    async getHolidays(startDate ?: string, endDate ?: string, currentUser ?: User) {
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
    async getCompanyCalendar(currentUser: User, startDate: string, endDate: string, department ?: string) {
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
                    const [startYear, startMonthStr] = startDate.split('-');
                    const monthNum = parseInt(startMonthStr, 10); // 1-12

                    allUsers.forEach((u) => {
                        if (u.dateOfBirth && u.showBirthday !== false) {
                            const parts = u.dateOfBirth.split('-');
                            if (parts.length === 3 && parseInt(parts[1], 10) === monthNum) {
                                const dayStr = parts[2].padStart(2, '0');
                                celebrations.push({
                                    id: `bday-${u.id}-${dayStr}`,
                                    userId: u.id,
                                    title: `🎂 ${u.fullName}'s Birthday`,
                                    employeeName: u.fullName,
                                    department: u.department,
                                    date: `${startYear}-${startMonthStr}-${dayStr}`,
                                    type: 'Birthday',
                                });
                            }
                        }

                        if (u.joiningDate && u.showAnniversary !== false) {
                            const parts = u.joiningDate.split('-');
                            if (parts.length === 3 && parseInt(parts[1], 10) === monthNum) {
                                const joinYear = parseInt(parts[0], 10);
                                const currentYr = parseInt(startYear, 10);
                                const yearsAtCompany = currentYr - joinYear;
                                if (yearsAtCompany > 0) {
                                    const dayStr = parts[2].padStart(2, '0');
                                    celebrations.push({
                                        id: `anniv-${u.id}-${dayStr}`,
                                        userId: u.id,
                                        title: `🎉 ${u.fullName}'s ${yearsAtCompany} Year Work Anniversary`,
                                        employeeName: u.fullName,
                                        department: u.department,
                                        date: `${startYear}-${startMonthStr}-${dayStr}`,
                                        type: 'Anniversary',
                                    });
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

    async getTeamLeaveCalendar(currentUser: User, startDate: string, endDate: string, department ?: string, status ?: string) {
                    // 1. Determine which user IDs are visible based on role & filters
                    let targetUserIds: string[] = [];

                    const isHrOrAdmin = ['HR Admin', 'Super Admin', 'Management'].includes(currentUser.role);
                    const isManager = ['Reporting Manager', 'Project Manager'].includes(currentUser.role);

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
            }
