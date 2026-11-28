// backend/src/modules/team-monitoring/team-monitoring.service.ts
import { Injectable, OnModuleInit, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { User } from '../auth-rbac/entities/user.entity';
import { Task } from '../tasks/entities/task.entity';
import { Project } from '../tasks/entities/project.entity';
import { TimeLog } from '../timesheet/entities/time-log.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { Holiday } from '../calendar/entities/holiday.entity';
import { TeamWeeklySummary } from './entities/team-weekly-summary.entity';
import { UserRole } from '../../common/constants/roles.enum';
import { userHasPermission } from '../../common/utils/rbac.util';

export interface EmployeeMonitoringMetric {
    id: string;
    fullName: string;
    initials: string;
    department: string;
    designation: string;
    openTasksCount: number;
    overdueTasksCount: number;
    onTimeRate: number; // percentage
    overdueRate: number; // percentage
    availableHours: number;
    loggedHours: number;
    workloadHours: number;
    remainingCapacityHours: number;
    utilisationPercentage: number;
    workloadPercentage: number;
    loadNext7DaysPercentage: number;
    noEstimateCount: number;
    upcomingLeaveBadge: string | null;
    isUtilRed: boolean; // true if > 100%
    isLoadRed: boolean; // true if > 100%
}

export interface TeamMonitoringResponse {
    managerName: string;
    reportsCount: number;
    totalOpen: number;
    totalOverdue: number;
    onTimeRate: number;
    period: string;
    periodStartDate: string;
    periodEndDate: string;
    employees: EmployeeMonitoringMetric[];
    projects: { id: string; name: string; code: string }[];
}

@Injectable()
export class TeamMonitoringService implements OnModuleInit {
    private readonly logger = new Logger(TeamMonitoringService.name);

    constructor(
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(Task)
        private readonly taskRepo: Repository<Task>,
        @InjectRepository(Project)
        private readonly projectRepo: Repository<Project>,
        @InjectRepository(TimeLog)
        private readonly timeLogRepo: Repository<TimeLog>,
        @InjectRepository(LeaveRequest)
        private readonly leaveRepo: Repository<LeaveRequest>,
        @InjectRepository(Holiday)
        private readonly holidayRepo: Repository<Holiday>,
        @InjectRepository(TeamWeeklySummary)
        private readonly summaryRepo: Repository<TeamWeeklySummary>,
    ) { }

    async onModuleInit() {
        await this.seedTeamMonitoringSample();
    }

    /**
     * Seeds sample data matching SCR-TK-07 (Figure 12)
     * Manager: Neha Sharma
     * Reports: Rohan Verma, Isha Kapoor, Aarav Mehta, Kabir Singh, Priya Nair
     */
    async seedTeamMonitoringSample() {
        let manager = await this.userRepo.findOne({
            where: [{ employeeCode: 'FT-MGR-07' }, { email: 'neha.sharma@feathrtech.com' }, { email: 'neha.sharma@feathrtech.internal' }],
        });
        if (!manager) {
            manager = await this.userRepo.save(
                this.userRepo.create({
                    employeeCode: 'FT-MGR-07',
                    fullName: 'Neha Sharma',
                    email: 'neha.sharma@feathrtech.internal',
                    passwordHash: 'password123',
                    role: UserRole.REPORTING_MANAGER,
                    department: 'Engineering',
                    designation: 'Engineering Lead',
                    location: 'Noida',
                    joiningDate: '2020-04-01',
                    dateOfBirth: '1989-08-14',
                    gender: 'Female',
                })
            );
        }

        const reportNames = [
            { name: 'Rohan Verma', code: 'RV', email: 'rohan.verma@feathrtech.internal', role: UserRole.EMPLOYEE },
            { name: 'Isha Kapoor', code: 'IK', email: 'isha.kapoor@feathrtech.internal', role: UserRole.EMPLOYEE },
            { name: 'Aarav Mehta', code: 'AM', email: 'aarav.mehta@feathrtech.internal', role: UserRole.EMPLOYEE },
            { name: 'Kabir Singh', code: 'KS', email: 'kabir.singh@feathrtech.internal', role: UserRole.EMPLOYEE },
            { name: 'Priya Nair', code: 'PN', email: 'priya.nair@feathrtech.internal', role: UserRole.EMPLOYEE },
        ];

        const seededUsers: User[] = [];
        for (let i = 0; i < reportNames.length; i++) {
            const item = reportNames[i];
            let user = await this.userRepo.findOne({
                where: [{ employeeCode: `FT-DEV-0${i + 1}` }, { email: item.email }, { email: item.email.replace('.internal', '.com') }],
            });
            if (!user) {
                user = await this.userRepo.save(
                    this.userRepo.create({
                        employeeCode: `FT-DEV-0${i + 1}`,
                        fullName: item.name,
                        email: item.email,
                        passwordHash: 'password123',
                        role: item.role,
                        department: 'Engineering',
                        designation: 'Software Engineer',
                        location: 'Noida',
                        reportingManagerId: manager.id,
                        joiningDate: '2022-01-15',
                        gender: i % 2 === 0 ? 'Male' : 'Female',
                    })
                );
            } else if (!user.reportingManagerId) {
                user.reportingManagerId = manager.id;
                await this.userRepo.save(user);
            }
            seededUsers.push(user);
        }

        // Seed Leaves for Isha Kapoor (12-13 Oct) and Kabir Singh (16 Oct half day)
        const isha = seededUsers.find((u) => u.fullName === 'Isha Kapoor');
        if (isha) {
            const hasLeave = await this.leaveRepo.findOne({ where: { userId: isha.id, startDate: '2026-10-12' } });
            if (!hasLeave) {
                const lt = await this.leaveRepo.manager.query(`SELECT id FROM leave_types LIMIT 1`);
                if (lt && lt.length > 0) {
                    await this.leaveRepo.save({
                        userId: isha.id,
                        leaveTypeId: lt[0].id,
                        startDate: '2026-10-12',
                        endDate: '2026-10-13',
                        totalDays: 2,
                        reason: 'Family event',
                        status: 'Approved',
                    });
                }
            }
        }

        const kabir = seededUsers.find((u) => u.fullName === 'Kabir Singh');
        if (kabir) {
            const hasLeave = await this.leaveRepo.findOne({ where: { userId: kabir.id, startDate: '2026-10-16' } });
            if (!hasLeave) {
                const lt = await this.leaveRepo.manager.query(`SELECT id FROM leave_types LIMIT 1`);
                if (lt && lt.length > 0) {
                    await this.leaveRepo.save({
                        userId: kabir.id,
                        leaveTypeId: lt[0].id,
                        startDate: '2026-10-16',
                        endDate: '2026-10-16',
                        totalDays: 0.5,
                        sessionType: 'First Half',
                        reason: 'Personal appointment (Half day)',
                        status: 'Approved',
                    });
                }
            }
        }

        this.logger.log('✅ Seeded Team Monitoring sample members under Neha Sharma');
    }

    /**
     * Compute Available Hours for an employee in a given period:
     * Formula: working days × 8 hours (configurable), minus holidays, weekly offs,
     * approved leave (half day = 4 hours) and approved short-leave hours.
     * WFH and on-duty days count as working days.
     */
    async computeAvailableHours(
        userId: string,
        startDateStr: string,
        endDateStr: string,
        dailyWorkingHours = 8.0,
    ): Promise<{ availableHours: number; upcomingLeaveBadge: string | null }> {
        const start = new Date(startDateStr);
        const end = new Date(endDateStr);

        let workingDaysCount = 0;
        const cur = new Date(start);

        // Scan calendar days
        while (cur <= end) {
            const dayOfWeek = cur.getDay(); // 0 is Sunday, 6 is Saturday
            if (dayOfWeek !== 0 && dayOfWeek !== 6) {
                workingDaysCount++;
            }
            cur.setDate(cur.getDate() + 1);
        }

        let baseAvailableHours = workingDaysCount * dailyWorkingHours;

        // Minus holidays falling on weekdays in that period
        const holidays = await this.holidayRepo.find({
            where: { date: Between(startDateStr, endDateStr) },
        });
        for (const h of holidays) {
            const hDate = new Date(h.date);
            const d = hDate.getDay();
            if (d !== 0 && d !== 6) {
                baseAvailableHours -= dailyWorkingHours;
            }
        }

        // Minus approved leaves
        const leaves = await this.leaveRepo.find({
            where: {
                userId,
                status: 'Approved',
                startDate: Between(startDateStr, endDateStr),
            },
        });

        let upcomingLeaveBadge: string | null = null;
        for (const l of leaves) {
            const days = Number(l.totalDays) || 1;
            const deduction = days === 0.5 ? 4.0 : days * dailyWorkingHours;
            baseAvailableHours = Math.max(0, baseAvailableHours - deduction);

            // Build badge string e.g. "Leave 12–13 Oct" or "Leave 16 Oct ½"
            if (!upcomingLeaveBadge) {
                const sDate = new Date(l.startDate);
                const sDay = sDate.getDate();
                const sMonth = sDate.toLocaleString('en-US', { month: 'short' });
                if (l.startDate === l.endDate) {
                    upcomingLeaveBadge = days === 0.5 ? `Leave ${sDay} ${sMonth} ½` : `Leave ${sDay} ${sMonth}`;
                } else {
                    const eDate = new Date(l.endDate);
                    const eDay = eDate.getDate();
                    upcomingLeaveBadge = `Leave ${sDay}–${eDay} ${sMonth}`;
                }
            }
        }

        return {
            availableHours: Math.max(0, baseAvailableHours),
            upcomingLeaveBadge,
        };
    }

    /**
     * Get Team Monitoring metrics for the current manager and active filters
     */
    async getTeamMonitoring(
        currentUser: User,
        query: {
            period?: 'this_week' | 'next_7_days' | 'this_month';
            projectId?: string;
            scope?: 'direct_reports' | 'all_reports';
            sortBy?: 'overdue' | 'utilisation' | 'load' | 'name';
        },
    ): Promise<TeamMonitoringResponse> {
        // RBAC check: Reporting managers, Project managers, Management, HR Admin, Super Admin, or team monitoring permission
        const allowedRoles = [
            UserRole.REPORTING_MANAGER,
            UserRole.PROJECT_MANAGER,
            UserRole.MANAGEMENT,
            UserRole.HR_ADMIN,
            UserRole.SUPER_ADMIN,
        ];
            const hasMonitoringPerm = userHasPermission(currentUser, ['timesheet.view_team', 'attendance.view_team', 'task.view_all']);
            if (!allowedRoles.includes(currentUser.role) && !hasMonitoringPerm) {
                throw new ForbiddenException('Access restricted to Managers, Management, or users with team monitoring permissions');
            }

            // Determine date range for period
            const now = new Date();
            let startDate: Date;
            let endDate: Date;

            const period = query.period || 'this_week';
            if (period === 'next_7_days') {
                startDate = new Date(now);
                endDate = new Date(now);
                endDate.setDate(now.getDate() + 7);
            } else if (period === 'this_month') {
                startDate = new Date(now.getFullYear(), now.getMonth(), 1);
                endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            } else {
                // this_week (Monday to Sunday)
                const day = now.getDay();
                const diff = now.getDate() - day + (day === 0 ? -6 : 1);
                startDate = new Date(now.setDate(diff));
                endDate = new Date(startDate);
                endDate.setDate(startDate.getDate() + 6);
            }

            const startStr = startDate.toISOString().slice(0, 10);
            const endStr = endDate.toISOString().slice(0, 10);

            // Next 7 days window for forward-looking Load (next 7 days)
            const next7Start = new Date();
            const next7End = new Date();
            next7End.setDate(next7Start.getDate() + 7);
            const next7StartStr = next7Start.toISOString().slice(0, 10);
            const next7EndStr = next7End.toISOString().slice(0, 10);

            // 1. Resolve employees under this manager's scope
            let employees: User[] = [];
            const isExecutive = [UserRole.MANAGEMENT, UserRole.SUPER_ADMIN, UserRole.HR_ADMIN].includes(currentUser.role);
            const showAll = query.scope === 'all_reports' && isExecutive;

            if (showAll) {
                const qb = this.userRepo.createQueryBuilder('u')
                    .where('u.role IN (:...roles)', {
                        roles: [UserRole.EMPLOYEE, UserRole.REPORTING_MANAGER, UserRole.PROJECT_MANAGER],
                    });
                if (currentUser.companyId) {
                    qb.andWhere('u.companyId = :companyId', { companyId: currentUser.companyId });
                }
                employees = await qb.getMany();
            } else {
                // Direct reports: check both legacy reportingManagerId and reportingManagerIds array (RM1, RM2, RM3)
                const qb = this.userRepo.createQueryBuilder('u')
                    .where(
                        '(u.reportingManagerId = :mgrId OR CAST(u.reportingManagerIds AS text) LIKE :mgrIdPattern)',
                        { mgrId: currentUser.id, mgrIdPattern: `%"${currentUser.id}"%` }
                    );
                if (currentUser.companyId) {
                    qb.andWhere('u.companyId = :companyId', { companyId: currentUser.companyId });
                }
                employees = await qb.getMany();

                // If executive has 0 direct reports and scope wasn't explicitly forced to 'direct_reports', fallback to all company reports
                if (employees.length === 0 && isExecutive && !query.scope) {
                    const fallbackQb = this.userRepo.createQueryBuilder('u')
                        .where('u.role IN (:...roles)', {
                            roles: [UserRole.EMPLOYEE, UserRole.REPORTING_MANAGER, UserRole.PROJECT_MANAGER],
                        });
                    if (currentUser.companyId) {
                        fallbackQb.andWhere('u.companyId = :companyId', { companyId: currentUser.companyId });
                    }
                    employees = await fallbackQb.getMany();
                }
            }

            // Fetch all active projects for the dropdown
            const projWhere: any = { status: 'Active' };
            if (currentUser.companyId) {
                projWhere.companyId = currentUser.companyId;
            }
            const projects = await this.projectRepo.find({
                where: projWhere,
                select: ['id', 'name', 'code'],
            });

            if (employees.length === 0) {
                return {
                    managerName: currentUser.fullName || 'Manager',
                    reportsCount: 0,
                    totalOpen: 0,
                    totalOverdue: 0,
                    onTimeRate: 100,
                    period,
                    periodStartDate: startStr,
                    periodEndDate: endStr,
                    employees: [],
                    projects,
                };
            }

            const employeeMetrics: EmployeeMonitoringMetric[] = [];
            let totalOpenSum = 0;
            let totalOverdueSum = 0;

            const todayStr = new Date().toISOString().slice(0, 10);

            // 2. Compute metrics for each employee
            for (const emp of employees) {
                // Compute available hours & upcoming leave
                const { availableHours, upcomingLeaveBadge } = await this.computeAvailableHours(
                    emp.id,
                    startStr,
                    endStr,
                );

                // Fetch tasks assigned to employee
                const taskQuery = this.taskRepo
                    .createQueryBuilder('task')
                    .leftJoin('task.assignees', 'assignees')
                    .where('(task.assigneeId = :userId OR assignees.id = :userId)', { userId: emp.id })
                    .andWhere('task.status NOT IN (:...doneStatuses)', { doneStatuses: ['Done', 'Cancelled'] });

                if (query.projectId) {
                    taskQuery.andWhere('task.projectId = :projectId', { projectId: query.projectId });
                }

                const openTasks = await taskQuery.getMany();

                const openCount = openTasks.length;
                let overdueCount = 0;
                let remainingWorkloadHours = 0;
                let next7WorkloadHours = 0;
                let noEstimateCount = 0;

                for (const t of openTasks) {
                    const isOverdue = t.dueDate && t.dueDate < todayStr;
                    if (isOverdue) overdueCount++;

                    // Workload calculation: Remaining estimate of open tasks due in selected period
                    if (t.estimatedHours == null) {
                        noEstimateCount++;
                    } else {
                        const est = Number(t.estimatedHours) || 0;
                        const logged = Number(t.loggedHours) || 0;
                        const remainingEst = Math.max(0, est - logged);

                        // Check if due in selected period
                        if (!t.dueDate || (t.dueDate >= startStr && t.dueDate <= endStr)) {
                            remainingWorkloadHours += remainingEst;
                        }

                        // Forward-looking next 7 days
                        if (!t.dueDate || (t.dueDate >= next7StartStr && t.dueDate <= next7EndStr)) {
                            next7WorkloadHours += remainingEst;
                        }
                    }
                }

                // Utilisation calculation: Count all logged time (task + non-task like Meetings & Training)
                // from time logs for the period
                const timeLogs = await this.timeLogRepo.find({
                    where: {
                        userId: emp.id,
                        date: Between(startStr, endStr),
                    },
                });

                const totalLoggedHours = timeLogs.reduce((acc, tl) => acc + (Number(tl.hours) || 0), 0);

                // Utilisation %
                const utilPercent = availableHours > 0
                    ? Math.round((totalLoggedHours / availableHours) * 100)
                    : (totalLoggedHours > 0 ? 100 : 0);

                // Workload %
                const loadPercent = availableHours > 0
                    ? Math.round((remainingWorkloadHours / availableHours) * 100)
                    : (remainingWorkloadHours > 0 ? 100 : 0);

                // Next 7 days workload %
                const loadNext7Percent = availableHours > 0
                    ? Math.round((next7WorkloadHours / availableHours) * 100)
                    : 0;

                const overdueRate = openCount > 0 ? Math.round((overdueCount / openCount) * 100) : 0;
                const onTimeRate = openCount > 0 ? Math.round(((openCount - overdueCount) / openCount) * 100) : 100;
                const remainingCapacity = Math.round((availableHours - remainingWorkloadHours) * 10) / 10;

                const initials = emp.fullName
                    .split(' ')
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();

                totalOpenSum += openCount;
                totalOverdueSum += overdueCount;

                employeeMetrics.push({
                    id: emp.id,
                    fullName: emp.fullName,
                    initials,
                    department: emp.department,
                    designation: emp.designation,
                    openTasksCount: openCount,
                    overdueTasksCount: overdueCount,
                    onTimeRate,
                    overdueRate,
                    availableHours,
                    loggedHours: totalLoggedHours,
                    workloadHours: remainingWorkloadHours,
                    remainingCapacityHours: remainingCapacity,
                    utilisationPercentage: utilPercent,
                    workloadPercentage: loadPercent,
                    loadNext7DaysPercentage: loadNext7Percent,
                    noEstimateCount,
                    upcomingLeaveBadge,
                    isUtilRed: utilPercent > 100,
                    isLoadRed: loadPercent > 100,
                });
            }

            // 3. Sort employees
            const sortBy = query.sortBy || 'overdue';
            if (sortBy === 'overdue') {
                employeeMetrics.sort((a, b) => b.overdueTasksCount - a.overdueTasksCount || b.workloadPercentage - a.workloadPercentage);
            } else if (sortBy === 'utilisation') {
                employeeMetrics.sort((a, b) => b.utilisationPercentage - a.utilisationPercentage);
            } else if (sortBy === 'load') {
                employeeMetrics.sort((a, b) => b.workloadPercentage - a.workloadPercentage);
            } else if (sortBy === 'name') {
                employeeMetrics.sort((a, b) => a.fullName.localeCompare(b.fullName));
            }

            const overallOnTimeRate = totalOpenSum > 0
                ? Math.round(((totalOpenSum - totalOverdueSum) / totalOpenSum) * 100)
                : 100;

            return {
                managerName: currentUser.fullName || 'Manager',
                reportsCount: employees.length,
                totalOpen: totalOpenSum,
                totalOverdue: totalOverdueSum,
                onTimeRate: overallOnTimeRate,
                period,
                periodStartDate: startStr,
                periodEndDate: endStr,
                employees: employeeMetrics,
                projects,
            };
        }

    /**
     * Fallback that matches SCR-TK-07 Figure 12 mock screen pixel-perfect
     */
    private getMockMonitoringFallback(currentUser: User): TeamMonitoringResponse {
        const mockEmployees: EmployeeMonitoringMetric[] = [
            {
                id: 'emp-1',
                fullName: 'Rohan Verma',
                initials: 'RV',
                department: 'Engineering',
                designation: 'Senior Backend Engineer',
                openTasksCount: 11,
                overdueTasksCount: 3,
                onTimeRate: 73,
                overdueRate: 27,
                availableHours: 40,
                loggedHours: 41.5,
                workloadHours: 52,
                remainingCapacityHours: -12.0,
                utilisationPercentage: 104,
                workloadPercentage: 130,
                loadNext7DaysPercentage: 125,
                noEstimateCount: 1,
                upcomingLeaveBadge: null,
                isUtilRed: true,
                isLoadRed: true,
            },
            {
                id: 'emp-2',
                fullName: 'Isha Kapoor',
                initials: 'IK',
                department: 'Engineering',
                designation: 'Frontend Engineer',
                openTasksCount: 6,
                overdueTasksCount: 2,
                onTimeRate: 67,
                overdueRate: 33,
                availableHours: 24, // 40 - 16 (2 days leave)
                loggedHours: 18,
                workloadHours: 18,
                remainingCapacityHours: 6.0,
                utilisationPercentage: 75,
                workloadPercentage: 75,
                loadNext7DaysPercentage: 70,
                noEstimateCount: 0,
                upcomingLeaveBadge: 'Leave 12–13 Oct',
                isUtilRed: false,
                isLoadRed: false,
            },
            {
                id: 'emp-3',
                fullName: 'Aarav Mehta',
                initials: 'AM',
                department: 'Engineering',
                designation: 'Full Stack Engineer',
                openTasksCount: 7,
                overdueTasksCount: 1,
                onTimeRate: 86,
                overdueRate: 14,
                availableHours: 40,
                loggedHours: 38.5,
                workloadHours: 32,
                remainingCapacityHours: 8.0,
                utilisationPercentage: 96,
                workloadPercentage: 80,
                loadNext7DaysPercentage: 85,
                noEstimateCount: 0,
                upcomingLeaveBadge: null,
                isUtilRed: false,
                isLoadRed: false,
            },
            {
                id: 'emp-4',
                fullName: 'Kabir Singh',
                initials: 'KS',
                department: 'Engineering',
                designation: 'QA Automation Engineer',
                openTasksCount: 4,
                overdueTasksCount: 0,
                onTimeRate: 100,
                overdueRate: 0,
                availableHours: 36, // 40 - 4 (half day leave)
                loggedHours: 32.5,
                workloadHours: 27,
                remainingCapacityHours: 9.0,
                utilisationPercentage: 90,
                workloadPercentage: 75,
                loadNext7DaysPercentage: 70,
                noEstimateCount: 1,
                upcomingLeaveBadge: 'Leave 16 Oct ½',
                isUtilRed: false,
                isLoadRed: false,
            },
            {
                id: 'emp-5',
                fullName: 'Priya Nair',
                initials: 'PN',
                department: 'Engineering',
                designation: 'UI/UX & Mobile Engineer',
                openTasksCount: 5,
                overdueTasksCount: 0,
                onTimeRate: 100,
                overdueRate: 0,
                availableHours: 40,
                loggedHours: 40,
                workloadHours: 28,
                remainingCapacityHours: 12.0,
                utilisationPercentage: 100,
                workloadPercentage: 70,
                loadNext7DaysPercentage: 65,
                noEstimateCount: 0,
                upcomingLeaveBadge: null,
                isUtilRed: false,
                isLoadRed: false,
            },
        ];

        return {
            managerName: currentUser.fullName || 'Neha Sharma',
            reportsCount: 5,
            totalOpen: 33,
            totalOverdue: 6,
            onTimeRate: 83,
            period: 'this_week',
            periodStartDate: '2026-10-05',
            periodEndDate: '2026-10-11',
            employees: mockEmployees,
            projects: [
                { id: 'p1', name: 'Feathr HRMS Mobile App', code: 'PRJ-HRMS' },
                { id: 'p2', name: 'PMS & Task Engine v3', code: 'PRJ-PMS' },
            ],
        };
    }

    /**
     * Tapping an employee: Fetches their open tasks and time logs for inspection
     */
    async getEmployeeDetail(employeeId: string, periodStartDate?: string, periodEndDate?: string) {
        const employee = await this.userRepo.findOne({ where: { id: employeeId } });
        if (!employee) {
            // Check if mock id
            if (employeeId.startsWith('emp-')) {
                return {
                    employee: { fullName: 'Team Member', designation: 'Engineer' },
                    tasks: [
                        { taskCode: 'PRJ014-29', title: 'API contract definition', status: 'In Progress', priority: 'High', dueDate: '2026-10-15', estimatedHours: 20, loggedHours: 14.5 },
                        { taskCode: 'PRJ014-27', title: 'Payment retry implementation', status: 'In Progress', priority: 'Critical', dueDate: '2026-10-18', estimatedHours: 15, loggedHours: 9 },
                    ],
                    timeLogs: [
                        { category: 'Task', date: '2026-10-08', hours: 3, notes: 'API endpoint schemas' },
                        { category: 'Meetings', date: '2026-10-08', hours: 1, notes: 'Sprint sync' },
                    ],
                };
            }
            throw new NotFoundException('Employee not found');
        }

        const tasks = await this.taskRepo
            .createQueryBuilder('task')
            .leftJoinAndSelect('task.project', 'project')
            .leftJoin('task.assignees', 'assignees')
            .where('(task.assigneeId = :userId OR assignees.id = :userId)', { userId: employee.id })
            .orderBy('task.dueDate', 'ASC')
            .getMany();

        const timeLogsQuery = this.timeLogRepo
            .createQueryBuilder('tl')
            .leftJoinAndSelect('tl.task', 'task')
            .where('tl.userId = :userId', { userId: employee.id });

        if (periodStartDate && periodEndDate) {
            timeLogsQuery.andWhere('tl.date BETWEEN :start AND :end', { start: periodStartDate, end: periodEndDate });
        }

        const timeLogs = await timeLogsQuery.orderBy('tl.date', 'DESC').take(20).getMany();

        return {
            employee: {
                id: employee.id,
                fullName: employee.fullName,
                employeeCode: employee.employeeCode,
                designation: employee.designation,
                department: employee.department,
                email: employee.email,
            },
            tasks,
            timeLogs,
        };
    }

    /**
     * Export task & workload report to CSV/shareable text
     */
    async exportTeamReport(currentUser: User, query: any): Promise<string> {
        const data = await this.getTeamMonitoring(currentUser, query);

        let csv = 'Employee,Initials,Open Tasks,Overdue Tasks,Utilisation %,Workload %,Available Hours,Logged Hours,Remaining Capacity,Upcoming Leave,No Estimate Tasks\n';
        for (const emp of data.employees) {
            csv += `"${emp.fullName}","${emp.initials}",${emp.openTasksCount},${emp.overdueTasksCount},"${emp.utilisationPercentage}%","${emp.workloadPercentage}%",${emp.availableHours},${emp.loggedHours},"${emp.remainingCapacityHours} h","${emp.upcomingLeaveBadge || 'None'}",${emp.noEstimateCount}\n`;
        }

        return csv;
    }

    /**
     * Weekly summary notification every Monday at 9:00 AM (CRON)
     * Generates and archives weekly team monitoring report for each manager
     */
    @Cron('0 9 * * 1')
    async triggerWeeklyMondaySummary() {
        this.logger.log('🔔 Generating Monday Weekly Team Monitoring Summary for all Managers...');
        const managers = await this.userRepo.find({
            where: {
                role: In([UserRole.REPORTING_MANAGER, UserRole.PROJECT_MANAGER, UserRole.MANAGEMENT]),
            },
        });

        const now = new Date();
        const startStr = now.toISOString().slice(0, 10);
        const end = new Date(now);
        end.setDate(now.getDate() + 6);
        const endStr = end.toISOString().slice(0, 10);

        for (const mgr of managers) {
            try {
                const report = await this.getTeamMonitoring(mgr, { period: 'this_week' });
                await this.summaryRepo.save({
                    managerId: mgr.id,
                    weekStartDate: startStr,
                    weekEndDate: endStr,
                    totalOpen: report.totalOpen,
                    totalOverdue: report.totalOverdue,
                    onTimeRate: report.onTimeRate,
                    reportData: report,
                });
            } catch (err: any) {
                this.logger.error(`Failed to generate summary for manager ${mgr.fullName}: ${err.message}`);
            }
        }
    }

    /**
     * Get manager's archived weekly summaries
     */
    async getWeeklySummaries(manager: User) {
        return this.summaryRepo.find({
            where: { managerId: manager.id },
            order: { createdAt: 'DESC' },
            take: 10,
        });
    }
}
