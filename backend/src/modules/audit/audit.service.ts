// backend/src/modules/audit/audit.service.ts
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog, AuditCategory, AuditSeverity } from './entities/audit-log.entity';
import { AuditSetting } from './entities/audit-setting.entity';
import { QueryAuditDto } from './dto/query-audit.dto';
import { UpdateAuditSettingDto } from './dto/update-audit-setting.dto';

export interface CreateAuditLogParams {
    companyId?: string | null;
    user?: {
        id?: string;
        fullName?: string;
        name?: string;
        email?: string;
        role?: string;
    } | null;
    userId?: string | null;
    userName?: string;
    userEmail?: string | null;
    userRole?: string | null;
    category: AuditCategory;
    action: string;
    entityType: string;
    entityId?: string | null;
    summary: string;
    details?: any;
    severity?: AuditSeverity;
}

@Injectable()
export class AuditService implements OnModuleInit {
    private readonly logger = new Logger(AuditService.name);

    constructor(
        @InjectRepository(AuditLog)
        private readonly auditLogRepo: Repository<AuditLog>,
        @InjectRepository(AuditSetting)
        private readonly auditSettingRepo: Repository<AuditSetting>,
    ) { }

    async onModuleInit() {
        // Automatically check if multi-category audit logs exist, if not seed realistic initial sample logs
        try {
            const leaveCount = await this.auditLogRepo.count({ where: { category: AuditCategory.LEAVE } });
            if (leaveCount === 0) {
                await this.seedSampleLogs();
            }
        } catch (e: any) {
            this.logger.warn(`Could not seed initial audit logs: ${e.message}`);
        }
    }

    /**
     * Records an audit event asynchronously
     */
    async log(params: CreateAuditLogParams): Promise<AuditLog | null> {
        try {
            // Check settings to see if this category is enabled
            if (params.companyId) {
                const setting = await this.getSettings(params.companyId);
                if (setting) {
                    if (params.category === AuditCategory.TASK && !setting.trackTasks) return null;
                    if (params.category === AuditCategory.ATTENDANCE && !setting.trackAttendance) return null;
                    if (params.category === AuditCategory.TIMESHEET && !setting.trackTimesheets) return null;
                    if (params.category === AuditCategory.PROJECT && !setting.trackProjects) return null;
                    if (params.category === AuditCategory.SETTINGS && !setting.trackSettings) return null;
                    if (params.category === AuditCategory.LEAVE && !setting.trackLeaves) return null;
                    if (params.category === AuditCategory.USER && !setting.trackUserManagement) return null;
                }
            }

            const userName = params.userName || params.user?.fullName || params.user?.name || 'System / Automated';
            const userEmail = params.userEmail || params.user?.email || null;
            const userRole = params.userRole || params.user?.role || 'System';
            const userId = params.userId || params.user?.id || null;

            const entry = this.auditLogRepo.create({
                companyId: params.companyId || null,
                userId,
                userName,
                userEmail,
                userRole,
                category: params.category,
                action: params.action,
                entityType: params.entityType,
                entityId: params.entityId || null,
                summary: params.summary,
                details: params.details || null,
                severity: params.severity || AuditSeverity.INFO,
            });

            return await this.auditLogRepo.save(entry);
        } catch (err: any) {
            this.logger.error(`Failed to record audit log: ${err.message}`, err.stack);
            return null;
        }
    }

    /**
     * Query audit logs with rich filtering & tab category counts
     */
    async getLogs(companyId?: string, query?: QueryAuditDto) {
        const page = query?.page && query.page > 0 ? query.page : 1;
        const limit = query?.limit && query.limit > 0 ? query.limit : 50;
        const skip = (page - 1) * limit;

        const qb = this.auditLogRepo.createQueryBuilder('log');

        if (companyId) {
            qb.andWhere('(log.companyId = :companyId OR log.companyId IS NULL)', { companyId });
        }

        if (query?.category && query.category !== AuditCategory.ALL) {
            qb.andWhere('log.category = :category', { category: query.category });
        }

        if (query?.severity) {
            qb.andWhere('log.severity = :severity', { severity: query.severity });
        }

        if (query?.search && query.search.trim()) {
            const s = `%${query.search.trim().toLowerCase()}%`;
            qb.andWhere(
                '(LOWER(log.summary) LIKE :search OR LOWER(log.userName) LIKE :search OR LOWER(log.action) LIKE :search OR LOWER(log.entityType) LIKE :search OR LOWER(log.entityId) LIKE :search)',
                { search: s }
            );
        }

        if (query?.startDate) {
            qb.andWhere('log.createdAt >= :startDate', { startDate: new Date(query.startDate) });
        }

        if (query?.endDate) {
            qb.andWhere('log.createdAt <= :endDate', { endDate: new Date(query.endDate) });
        }

        qb.orderBy('log.createdAt', 'DESC');
        qb.skip(skip).take(limit);

        const [logs, total] = await qb.getManyAndCount();

        // Calculate category breakdown counts for tab badges
        const countQb = this.auditLogRepo.createQueryBuilder('log');
        if (companyId) {
            countQb.andWhere('(log.companyId = :companyId OR log.companyId IS NULL)', { companyId });
        }
        countQb.select('log.category', 'category').addSelect('COUNT(log.id)', 'count').groupBy('log.category');
        const rawCounts = await countQb.getRawMany();

        const categoryCounts: Record<string, number> = {
            ALL: 0,
            TASK: 0,
            ATTENDANCE: 0,
            TIMESHEET: 0,
            PROJECT: 0,
            SETTINGS: 0,
            LEAVE: 0,
            USER: 0,
        };

        let grandTotal = 0;
        for (const item of rawCounts) {
            const count = parseInt(item.count, 10);
            grandTotal += count;
            if (categoryCounts[item.category] !== undefined) {
                categoryCounts[item.category] = count;
            }
        }
        categoryCounts.ALL = grandTotal;

        return {
            logs,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            categoryCounts,
        };
    }

    /**
     * Retrieve audit configuration for a company
     */
    async getSettings(companyId?: string | null): Promise<AuditSetting> {
        let setting = await this.auditSettingRepo.findOne({
            where: { companyId: companyId || undefined },
        });

        if (!setting) {
            setting = this.auditSettingRepo.create({
                companyId: companyId || null,
                retentionDays: 90,
                trackTasks: true,
                trackAttendance: true,
                trackTimesheets: true,
                trackProjects: true,
                trackSettings: true,
                trackLeaves: true,
                trackUserManagement: true,
                notifyCriticalEvents: true,
            });
            setting = await this.auditSettingRepo.save(setting);
        }

        return setting;
    }

    /**
     * Update audit configuration
     */
    async updateSettings(
        companyId: string | null,
        dto: UpdateAuditSettingDto,
        user?: any,
    ): Promise<AuditSetting> {
        let setting = await this.getSettings(companyId);

        const oldValues = { ...setting };

        Object.assign(setting, dto);
        setting = await this.auditSettingRepo.save(setting);

        // Record an audit log for the setting change!
        await this.log({
            companyId,
            user,
            category: AuditCategory.SETTINGS,
            action: 'SETTINGS_CHANGED',
            entityType: 'AuditSetting',
            entityId: setting.id,
            summary: `Audit Configuration updated: retention set to ${setting.retentionDays} days`,
            details: {
                old: oldValues,
                new: setting,
            },
            severity: AuditSeverity.WARNING,
        });

        return setting;
    }

    /**
     * Export logs as raw JSON / CSV friendly list
     */
    async exportLogs(companyId?: string, query?: QueryAuditDto) {
        const result = await this.getLogs(companyId, { ...query, limit: 1000, page: 1 });
        return result.logs.map((l) => ({
            id: l.id,
            timestamp: l.createdAt,
            category: l.category,
            severity: l.severity,
            action: l.action,
            summary: l.summary,
            userName: l.userName,
            userEmail: l.userEmail,
            userRole: l.userRole,
            entityType: l.entityType,
            entityId: l.entityId,
            details: l.details,
        }));
    }

    /**
     * Seeds rich, realistic initial audit logs across all 7 categories
     */
    async seedSampleLogs(companyId?: string | null) {
        const now = new Date();
        const minutesAgo = (mins: number) => new Date(now.getTime() - mins * 60 * 1000);
        const hoursAgo = (hrs: number) => new Date(now.getTime() - hrs * 3600 * 1000);
        const daysAgo = (days: number) => new Date(now.getTime() - days * 86400 * 1000);

        const samples = [
            {
                category: AuditCategory.SETTINGS,
                severity: AuditSeverity.CRITICAL,
                action: 'SETTINGS_CHANGED',
                entityType: 'AttendanceSettings',
                entityId: 'cfg-att-01',
                userName: 'Vikram Rathore',
                userEmail: 'vikram.superadmin@feathrtech.com',
                userRole: 'Super Admin',
                summary: 'Attendance shift start timing modified from 09:30 AM to 09:00 AM',
                details: { field: 'shiftStartTime', oldValue: '09:30', newValue: '09:00', affectedScope: 'Company Default' },
                createdAt: minutesAgo(18),
            },
            {
                category: AuditCategory.TASK,
                severity: AuditSeverity.INFO,
                action: 'TASK_COMPLETED',
                entityType: 'Task',
                entityId: 'TSK-104',
                userName: 'Aarav Mehta',
                userEmail: 'aarav.mehta@feathrtech.com',
                userRole: 'Lead Developer',
                summary: 'Task [TSK-104] completed: "Deploy Payment Gateway Integration"',
                details: { taskCode: 'TSK-104', projectName: 'Client Portal Revamp', previousStatus: 'In Progress', newStatus: 'Done', loggedHours: 14.5 },
                createdAt: minutesAgo(42),
            },
            {
                category: AuditCategory.LEAVE,
                severity: AuditSeverity.WARNING,
                action: 'BALANCE_ADJUSTED',
                entityType: 'LeaveBalance',
                entityId: 'adj-8821',
                userName: 'Ananya Sharma',
                userEmail: 'ananya.hr@feathrtech.com',
                userRole: 'HR Admin',
                summary: 'Credited +2.0 days Casual Leave (CL) to Rohan Verma (Compensatory off weekend deployment)',
                details: { targetEmployee: 'Rohan Verma', leaveType: 'Casual Leave (CL)', delta: '+2.0', adjustmentType: 'Credit', reason: 'Weekend production deployment support' },
                createdAt: hoursAgo(2),
            },
            {
                category: AuditCategory.LEAVE,
                severity: AuditSeverity.INFO,
                action: 'LEAVE_APPLIED',
                entityType: 'LeaveRequest',
                entityId: 'req-lv-104',
                userName: 'Rohan Verma',
                userEmail: 'rohan.verma@feathrtech.com',
                userRole: 'Software Engineer',
                summary: 'Applied for 3.0 days Casual Leave (2026-12-02 to 2026-12-04)',
                details: { applicant: 'Rohan Verma', leaveType: 'Casual Leave', startDate: '2026-12-02', endDate: '2026-12-04', totalDays: 3.0, reason: 'Family gathering in hometown' },
                createdAt: hoursAgo(5),
            },
            {
                category: AuditCategory.LEAVE,
                severity: AuditSeverity.INFO,
                action: 'LEAVE_APPROVED',
                entityType: 'LeaveRequest',
                entityId: 'req-lv-098',
                userName: 'Neha Sharma',
                userEmail: 'neha.sharma@feathrtech.com',
                userRole: 'Reporting Manager',
                summary: 'Manager Approved 2.0 days Sick Leave for Priya Nair',
                details: { applicant: 'Priya Nair', approver: 'Neha Sharma', leaveType: 'Sick Leave', totalDays: 2.0, comments: 'Medical certificate reviewed & verified' },
                createdAt: hoursAgo(9),
            },
            {
                category: AuditCategory.LEAVE,
                severity: AuditSeverity.WARNING,
                action: 'LEAVE_REJECTED',
                entityType: 'LeaveRequest',
                entityId: 'req-lv-091',
                userName: 'Neha Sharma',
                userEmail: 'neha.sharma@feathrtech.com',
                userRole: 'Reporting Manager',
                summary: 'Manager Rejected 4.0 days Paid Leave request for Amit Saxena',
                details: { applicant: 'Amit Saxena', leaveType: 'Paid Leave', totalDays: 4.0, reason: 'Critical sprint delivery milestone overlapping with requested period' },
                createdAt: daysAgo(1),
            },
            {
                category: AuditCategory.LEAVE,
                severity: AuditSeverity.INFO,
                action: 'LEAVE_CANCELLED',
                entityType: 'LeaveRequest',
                entityId: 'req-lv-087',
                userName: 'Kavita Joshi',
                userEmail: 'kavita.joshi@feathrtech.com',
                userRole: 'Frontend Engineer',
                summary: 'Employee cancelled approved 1.0 day Casual Leave; balance restored to quota',
                details: { applicant: 'Kavita Joshi', leaveType: 'Casual Leave', totalDays: 1.0, refundedDays: 1.0 },
                createdAt: daysAgo(2),
            },
            {
                category: AuditCategory.LEAVE,
                severity: AuditSeverity.INFO,
                action: 'LEAVE_TYPE_CREATED',
                entityType: 'LeaveType',
                entityId: 'lt-pcl-01',
                userName: 'Vikram Rathore',
                userEmail: 'vikram.superadmin@feathrtech.com',
                userRole: 'Super Admin',
                summary: 'Created new leave policy type: "Parental Care Leave" (PCL - 5 days/year)',
                details: { code: 'PCL', name: 'Parental Care Leave', daysPerYear: 5.0, isPaid: true, carryForwardLimit: 2 },
                createdAt: daysAgo(3),
            },
            {
                category: AuditCategory.PROJECT,
                severity: AuditSeverity.INFO,
                action: 'PROJECT_CREATED',
                entityType: 'Project',
                entityId: 'PRJ-017',
                userName: 'Neha Sharma',
                userEmail: 'neha.sharma@feathrtech.com',
                userRole: 'Project Manager',
                summary: 'New Project initiated: "Trial 1 - ERP & Cloud Migration" (Budget: 650 hrs)',
                details: { projectCode: 'PRJ-017', client: 'Trial 1', department: 'Engineering', budgetHours: 650, targetDate: '2026-12-15' },
                createdAt: hoursAgo(4),
            },
            {
                category: AuditCategory.ATTENDANCE,
                severity: AuditSeverity.WARNING,
                action: 'GEOFENCE_UPDATED',
                entityType: 'OfficeLocation',
                entityId: 'loc-hq-01',
                userName: 'Vikram Rathore',
                userEmail: 'vikram.superadmin@feathrtech.com',
                userRole: 'Super Admin',
                summary: 'Office geofence radius updated to 100 meters for Headquarters',
                details: { latitude: 28.614168, longitude: 77.356107, radius: '100m', previousRadius: '200m' },
                createdAt: hoursAgo(7),
            },
            {
                category: AuditCategory.TIMESHEET,
                severity: AuditSeverity.INFO,
                action: 'TIMESHEET_APPROVED',
                entityType: 'Timesheet',
                entityId: 'ts-w47-priya',
                userName: 'Neha Sharma',
                userEmail: 'neha.sharma@feathrtech.com',
                userRole: 'Reporting Manager',
                summary: 'Weekly timesheet approved for Priya Nair (Week 47: 40.0 hrs logged)',
                details: { employee: 'Priya Nair', weekNumber: 47, totalLogged: 40.0, billableHours: 36.0 },
                createdAt: hoursAgo(15),
            },
            {
                category: AuditCategory.SETTINGS,
                severity: AuditSeverity.WARNING,
                action: 'SETTINGS_CHANGED',
                entityType: 'TaskWorkflowSettings',
                entityId: 'cfg-tsk-01',
                userName: 'Vikram Rathore',
                userEmail: 'vikram.superadmin@feathrtech.com',
                userRole: 'Super Admin',
                summary: 'Maximum assignees per task rule updated from 3 to 5 team members',
                details: { rule: 'maxAssigneesPerTask', oldValue: 3, newValue: 5 },
                createdAt: daysAgo(1),
            },
            {
                category: AuditCategory.USER,
                severity: AuditSeverity.INFO,
                action: 'USER_CREATED',
                entityType: 'User',
                entityId: 'usr-kavita-09',
                userName: 'Ananya Sharma',
                userEmail: 'ananya.hr@feathrtech.com',
                userRole: 'HR Admin',
                summary: 'New user account created: Kavita Joshi (Frontend Engineer - FT-ENG-09)',
                details: { employeeCode: 'FT-ENG-09', role: 'Employee', department: 'Engineering', joiningDate: '2026-11-28' },
                createdAt: daysAgo(2),
            },
            {
                category: AuditCategory.TASK,
                severity: AuditSeverity.INFO,
                action: 'TASK_CREATED',
                entityType: 'Task',
                entityId: 'TSK-109',
                userName: 'Neha Sharma',
                userEmail: 'neha.sharma@feathrtech.com',
                userRole: 'Project Manager',
                summary: 'New task created: [TSK-109] "API security header audit & rate limiting"',
                details: { priority: 'High', estimatedHours: 8, dueDate: '2026-12-05' },
                createdAt: daysAgo(2),
            },
        ];

        for (const s of samples) {
            const entry = this.auditLogRepo.create({
                companyId: companyId || null,
                userName: s.userName,
                userEmail: s.userEmail,
                userRole: s.userRole,
                category: s.category,
                action: s.action,
                entityType: s.entityType,
                entityId: s.entityId,
                summary: s.summary,
                details: s.details,
                severity: s.severity,
                createdAt: s.createdAt,
            });
            await this.auditLogRepo.save(entry);
        }

        this.logger.log(`Seeded ${samples.length} realistic initial audit records.`);
    }
}
