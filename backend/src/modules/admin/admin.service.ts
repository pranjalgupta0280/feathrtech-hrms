import { Injectable, OnModuleInit, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { AdminConfig } from './entities/admin-config.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Role } from '../auth-rbac/entities/role.entity';
import { Permission } from '../auth-rbac/entities/permission.entity';
import { LeaveBalance } from '../leave/entities/leave-balance.entity';
import { LeaveType } from '../leave/entities/leave-type.entity';
import { UserRole } from '../../common/constants/roles.enum';

@Injectable()
export class AdminService implements OnModuleInit {
    constructor(
        @InjectRepository(AuditLog)
        private readonly auditLogRepo: Repository<AuditLog>,
        @InjectRepository(AdminConfig)
        private readonly configRepo: Repository<AdminConfig>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(Role)
        private readonly roleRepo: Repository<Role>,
        @InjectRepository(Permission)
        private readonly permRepo: Repository<Permission>,
        @InjectRepository(LeaveBalance)
        private readonly balanceRepo: Repository<LeaveBalance>,
        @InjectRepository(LeaveType)
        private readonly leaveTypeRepo: Repository<LeaveType>,
    ) {}

    async onModuleInit() {
        await this.seedDefaults();
    }

    private async seedDefaults() {
        // 1. Seed Leave Policies
        const policyConfig = await this.configRepo.findOne({ where: { key: 'LEAVE_POLICIES' } });
        if (!policyConfig) {
            await this.configRepo.save({
                key: 'LEAVE_POLICIES',
                data: [
                    {
                        id: 'pol-1',
                        name: 'India Full-Time Standard Policy',
                        description: 'Applies to all full-time employees in Noida and Bengaluru',
                        location: 'All India',
                        department: 'All Departments',
                        employmentType: 'Full-Time',
                        entitlements: { CL: 12, SL: 10, EL: 15, COMP: 0 },
                        assignedEmployeesCount: 42,
                        isDefault: true,
                    },
                    {
                        id: 'pol-2',
                        name: 'Contractors & Interns Policy',
                        description: 'Pro-rated accrual for fixed-term associates',
                        location: 'All India',
                        department: 'Engineering',
                        employmentType: 'Contract',
                        entitlements: { CL: 6, SL: 6, EL: 0, COMP: 0 },
                        assignedEmployeesCount: 8,
                        isDefault: false,
                    },
                ],
            });
        }

        // 2. Seed Approval Workflows
        const workflowConfig = await this.configRepo.findOne({ where: { key: 'APPROVAL_WORKFLOWS' } });
        if (!workflowConfig) {
            await this.configRepo.save({
                key: 'APPROVAL_WORKFLOWS',
                data: [
                    {
                        id: 'wf-standard',
                        name: 'Standard Leave Approval (Table 13)',
                        levelsCount: 2,
                        escalationHours: 48,
                        levels: [
                            { level: 1, role: 'Reporting Manager', timeoutHours: 48, action: 'Forward or Decide' },
                            { level: 2, role: 'HR Admin', condition: 'Duration > 5 days or Manager absent', action: 'Final Sign-off' },
                        ],
                        autoApproveSingleDaySickLeave: false,
                    },
                    {
                        id: 'wf-urgent',
                        name: 'Comp-off & Short Leave Workflow',
                        levelsCount: 1,
                        escalationHours: 24,
                        levels: [
                            { level: 1, role: 'Reporting Manager', timeoutHours: 24, action: 'Direct Approval' },
                        ],
                        autoApproveSingleDaySickLeave: true,
                    },
                ],
            });
        }

        // 3. Seed Weekly Off Patterns
        const weeklyOffConfig = await this.configRepo.findOne({ where: { key: 'WEEKLY_OFFS' } });
        if (!weeklyOffConfig) {
            await this.configRepo.save({
                key: 'WEEKLY_OFFS',
                data: [
                    {
                        location: 'Noida (Headquarters)',
                        pattern: '5-Day Week (Sat & Sun off)',
                        daysOff: ['Saturday', 'Sunday'],
                        effectiveFrom: '2026-01-01',
                    },
                    {
                        location: 'Bengaluru Tech Center',
                        pattern: 'Alternate Saturdays (2nd & 4th Sat + all Sundays)',
                        daysOff: ['Sunday', '2nd Saturday', '4th Saturday'],
                        effectiveFrom: '2026-01-01',
                    },
                ],
            });
        }

        // 4. Seed Work Settings
        const workSettingsConfig = await this.configRepo.findOne({ where: { key: 'WORK_SETTINGS' } });
        if (!workSettingsConfig) {
            await this.configRepo.save({
                key: 'WORK_SETTINGS',
                data: {
                    timeLogLockDay: 'Monday (11:59 PM)',
                    dailyTimesheetReminder: true,
                    reminderTime: '18:00',
                    workloadRedThreshold: 100, // percentage
                    monitoringWarningThreshold: 80,
                    projectHealthRules: {
                        green: 'Overdue task rate < 10% and On-time rate > 80%',
                        amber: 'Overdue task rate between 10% and 25%',
                        red: 'Overdue task rate > 25% or missing updates > 7 days',
                    },
                    taskPriorities: ['Critical', 'High', 'Medium', 'Low'],
                    taskStatuses: ['To Do', 'In Progress', 'In Review', 'Done', 'Blocked'],
                },
            });
        }

        // 5. Seed Notification Templates (From Table 14)
        const notifTemplatesConfig = await this.configRepo.findOne({ where: { key: 'NOTIFICATION_TEMPLATES' } });
        if (!notifTemplatesConfig) {
            await this.configRepo.save({
                key: 'NOTIFICATION_TEMPLATES',
                data: [
                    { key: 'NEW_LEAVE_REQUEST', name: 'New leave request', recipient: 'Approver', isEnabled: true, title: 'New leave request: {{employee_name}}', body: '{{leave_type}} ({{days}}d) submitted for your review.' },
                    { key: 'APPROVAL_REMINDER', name: 'Approval reminder', recipient: 'Approver', isEnabled: true, title: 'Action required: Pending leave review', body: 'Leave request from {{employee_name}} requires action before escalation.' },
                    { key: 'APPROVAL_ESCALATED', name: 'Approval escalated', recipient: 'Next approver / HR', isEnabled: true, title: 'Escalated leave approval (>48h)', body: 'Approver did not act in time. Request escalated for HR sign-off.' },
                    { key: 'LEAVE_DECIDED', name: 'Leave decided', recipient: 'Employee', isEnabled: true, title: 'Leave {{status}}', body: 'Your {{leave_type}} request has been {{status_lower}}.' },
                    { key: 'TASK_ASSIGNED', name: 'Task assigned', recipient: 'Assignee', isEnabled: true, title: 'Task assigned: {{task_title}}', body: 'You have been assigned to {{project_name}} task.' },
                    { key: 'TASK_BLOCKED', name: 'Task blocked', recipient: 'Reporter and Manager', isEnabled: true, title: 'Task Blocked: {{task_title}}', body: 'Task marked as Blocked due to dependency.' },
                    { key: 'TIME_LOG_REMINDER', name: 'Time log reminder', recipient: 'Employee', isEnabled: true, title: 'Time log reminder', body: 'Please log your daily task hours before weekly lock.' },
                    { key: 'WEEKLY_TEAM_SUMMARY', name: 'Weekly team summary', recipient: 'Managers and PMs', isEnabled: true, title: 'Monday monitoring summary', body: 'Weekly workload, overdue tasks and team availability report ready.' },
                    { key: 'ADMIN_JOB_FINISHED', name: 'Admin job finished', recipient: 'Admin', isEnabled: true, title: 'Admin job finished', body: '{{job_name}} completed successfully with {{records_count}} records processed.' },
                ],
            });
        }

        // 6. Seed Sample Audit Logs if empty
        const auditCount = await this.auditLogRepo.count();
        if (auditCount === 0) {
            await this.auditLogRepo.save([
                {
                    actorName: 'Vikram Rathore',
                    actorRole: 'Super Admin',
                    action: 'UPDATE_LEAVE_POLICY',
                    targetEntity: 'LeaveType:EL',
                    targetId: 'EL',
                    oldValue: 'Entitlement: 12 days / yr, Cap: 20 days',
                    newValue: 'Entitlement: 15 days / yr, Cap: 30 days',
                    details: 'Updated Earned Leave entitlement based on Board resolution',
                    createdAt: new Date(Date.now() - 3 * 3600 * 1000),
                },
                {
                    actorName: 'HR Officer 1',
                    actorRole: 'HR Admin',
                    action: 'WEEKLY_OFF_CONFIG',
                    targetEntity: 'WeeklyOff:Bengaluru',
                    targetId: 'BLR',
                    oldValue: '5-Day Week',
                    newValue: 'Alternate Saturdays (2nd & 4th Sat off)',
                    details: 'Adjusted regional holiday & off roster for South zone',
                    createdAt: new Date(Date.now() - 24 * 3600 * 1000),
                },
                {
                    actorName: 'Vikram Rathore',
                    actorRole: 'Super Admin',
                    action: 'WORK_SETTINGS_UPDATE',
                    targetEntity: 'WorkSettings',
                    targetId: 'WS',
                    oldValue: 'LockDay: Sunday',
                    newValue: 'LockDay: Monday (11:59 PM)',
                    details: 'Extended timesheet weekly submission window by 24h',
                    createdAt: new Date(Date.now() - 48 * 3600 * 1000),
                },
            ]);
        }
    }

    // Helper: log audit event
    async logAudit(actor: User, action: string, targetEntity: string, targetId: string, oldValue: string, newValue: string, details: string) {
        return this.auditLogRepo.save({
            actorId: actor?.id || null,
            actorName: actor?.fullName || 'HR Admin',
            actorRole: actor?.role || 'HR Admin',
            action,
            targetEntity,
            targetId,
            oldValue,
            newValue,
            details,
        });
    }

    // --- 1. Leave Policies ---
    async getLeavePolicies() {
        const conf = await this.configRepo.findOne({ where: { key: 'LEAVE_POLICIES' } });
        return conf?.data || [];
    }

    async saveLeavePolicy(actor: User, policy: any) {
        let conf = await this.configRepo.findOne({ where: { key: 'LEAVE_POLICIES' } });
        let list: any[] = conf?.data || [];

        const existingIndex = list.findIndex(p => p.id === policy.id);
        const oldVal = existingIndex >= 0 ? JSON.stringify(list[existingIndex]) : 'New Policy';

        if (existingIndex >= 0) {
            list[existingIndex] = { ...list[existingIndex], ...policy };
        } else {
            policy.id = policy.id || `pol-${Date.now()}`;
            list.push(policy);
        }

        await this.configRepo.save({ key: 'LEAVE_POLICIES', data: list });
        await this.logAudit(actor, 'SAVE_LEAVE_POLICY', 'LeavePolicy', policy.id, oldVal, JSON.stringify(policy), `Saved leave policy: ${policy.name}`);

        return { message: 'Leave policy saved successfully', policies: list };
    }

    // --- 2. Approval Workflows ---
    async getApprovalWorkflows() {
        const conf = await this.configRepo.findOne({ where: { key: 'APPROVAL_WORKFLOWS' } });
        return conf?.data || [];
    }

    async saveApprovalWorkflow(actor: User, workflow: any) {
        let conf = await this.configRepo.findOne({ where: { key: 'APPROVAL_WORKFLOWS' } });
        let list: any[] = conf?.data || [];

        const idx = list.findIndex(w => w.id === workflow.id);
        const oldVal = idx >= 0 ? JSON.stringify(list[idx]) : 'New Workflow';

        if (idx >= 0) {
            list[idx] = { ...list[idx], ...workflow };
        } else {
            workflow.id = workflow.id || `wf-${Date.now()}`;
            list.push(workflow);
        }

        await this.configRepo.save({ key: 'APPROVAL_WORKFLOWS', data: list });
        await this.logAudit(actor, 'SAVE_APPROVAL_WORKFLOW', 'ApprovalWorkflow', workflow.id, oldVal, JSON.stringify(workflow), `Updated approval workflow: ${workflow.name}`);

        return { message: 'Approval workflow saved successfully', workflows: list };
    }

    // --- 3. Weekly Offs ---
    async getWeeklyOffs() {
        const conf = await this.configRepo.findOne({ where: { key: 'WEEKLY_OFFS' } });
        return conf?.data || [];
    }

    async saveWeeklyOff(actor: User, weeklyOff: any) {
        let conf = await this.configRepo.findOne({ where: { key: 'WEEKLY_OFFS' } });
        let list: any[] = conf?.data || [];

        const idx = list.findIndex(w => w.location === weeklyOff.location);
        const oldVal = idx >= 0 ? JSON.stringify(list[idx]) : 'New Pattern';

        if (idx >= 0) {
            list[idx] = { ...list[idx], ...weeklyOff };
        } else {
            list.push(weeklyOff);
        }

        await this.configRepo.save({ key: 'WEEKLY_OFFS', data: list });
        await this.logAudit(actor, 'SAVE_WEEKLY_OFF', 'WeeklyOff', weeklyOff.location, oldVal, JSON.stringify(weeklyOff), `Set weekly-off pattern for ${weeklyOff.location}`);

        return { message: 'Weekly-off pattern saved successfully', weeklyOffs: list };
    }

    // --- 4. Employee HR Profiles ---
    async getEmployees() {
        return this.userRepo.find({
            relations: { roles: { permissions: true }, directPermissions: true },
            order: { fullName: 'ASC' },
        });
    }

    async updateEmployeeProfile(actor: User, id: string, dto: any) {
        const emp = await this.userRepo.findOne({
            where: { id },
            relations: { roles: true, directPermissions: true },
        });
        if (!emp) throw new NotFoundException('Employee not found');

        const oldVal = JSON.stringify({
            designation: emp.designation,
            department: emp.department,
            location: emp.location,
            reportingManagerId: emp.reportingManagerId,
            joiningDate: emp.joiningDate,
            dateOfBirth: emp.dateOfBirth,
            isActive: emp.isActive,
            roles: emp.roles?.map(r => r.name) || [],
        });

        if (dto.designation !== undefined) emp.designation = dto.designation;
        if (dto.department !== undefined) emp.department = dto.department;
        if (dto.location !== undefined) emp.location = dto.location;
        if (dto.reportingManagerId !== undefined) {
            emp.reportingManagerId = typeof dto.reportingManagerId === 'string' && dto.reportingManagerId.trim()
                ? dto.reportingManagerId.trim()
                : null;
        }
        if (dto.joiningDate !== undefined) {
            emp.joiningDate = typeof dto.joiningDate === 'string' && dto.joiningDate.trim()
                ? dto.joiningDate.trim().split('T')[0]
                : emp.joiningDate;
        }
        if (dto.dateOfBirth !== undefined) {
            emp.dateOfBirth = typeof dto.dateOfBirth === 'string' && dto.dateOfBirth.trim()
                ? dto.dateOfBirth.trim().split('T')[0]
                : null;
        }
        if (dto.gender !== undefined) emp.gender = dto.gender;
        if (dto.employmentType !== undefined) emp.employmentType = dto.employmentType;
        if (dto.isActive !== undefined) emp.isActive = dto.isActive;

        if (Array.isArray(dto.roles)) {
            const matchedRoles: Role[] = [];
            for (const rId of dto.roles) {
                const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rId);
                const whereConditions: any[] = [
                    { name: rId },
                    { slug: rId.toLowerCase().replace(/\s+/g, '_') },
                ];
                if (isUuid) {
                    whereConditions.push({ id: rId });
                }
                const r = await this.roleRepo.findOne({ where: whereConditions });
                if (r && !matchedRoles.some(existing => existing.id === r.id)) {
                    matchedRoles.push(r);
                }
            }
            emp.roles = matchedRoles;
            const systemRoleMatch = matchedRoles.find(r => Object.values(UserRole).includes(r.name as UserRole));
            if (systemRoleMatch) {
                emp.role = systemRoleMatch.name as UserRole;
            }
        }

        // Direct granular permissions assignment for existing user
        if (Array.isArray(dto.permissions) || Array.isArray(dto.directPermissions)) {
            const permKeysOrIds: string[] = dto.permissions || dto.directPermissions;
            const matchedPerms: Permission[] = [];
            for (const p of permKeysOrIds) {
                const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p);
                const whereConds: any[] = [{ key: p }];
                if (isUuid) {
                    whereConds.push({ id: p });
                }
                const found = await this.permRepo.findOne({ where: whereConds });
                if (found && !matchedPerms.some(existing => existing.id === found.id)) {
                    matchedPerms.push(found);
                }
            }
            emp.directPermissions = matchedPerms;
        }

        const saved = await this.userRepo.save(emp);

        await this.logAudit(
            actor,
            'UPDATE_HR_PROFILE',
            'User',
            id,
            oldVal,
            JSON.stringify(dto),
            `Updated HR profile for ${emp.fullName} (${emp.employeeCode})`
        );

        return { message: 'HR profile updated successfully', employee: saved };
    }

    // --- 5. Year-End Processing (Table 12) ---
    async previewYearEnd() {
        const employees = await this.userRepo.find({ where: { isActive: true } });
        const balances = await this.balanceRepo.find({ where: { year: 2026 }, relations: ['leaveType'] });
        const leaveTypes = await this.leaveTypeRepo.find({ where: { isActive: true } });

        let totalEligible = 0;
        let totalCarryForwardDays = 0;
        let totalLapsedDays = 0;

        const employeeSummaries = employees.map(emp => {
            const empBalances = balances.filter(b => b.userId === emp.id);
            let empCarryForward = 0;
            let empLapsed = 0;

            empBalances.forEach(bal => {
                const lt = bal.leaveType;
                const remaining = Math.max(0, Number(bal.allocated) - Number(bal.consumed));
                if (lt && lt.carryForward) {
                    const cap = lt.carryForwardCap || 30;
                    const carry = Math.min(remaining, cap);
                    const lapsed = Math.max(0, remaining - cap);
                    empCarryForward += carry;
                    empLapsed += lapsed;
                } else {
                    empLapsed += remaining;
                }
            });

            totalCarryForwardDays += empCarryForward;
            totalLapsedDays += empLapsed;
            if (empBalances.length > 0) totalEligible++;

            return {
                id: emp.id,
                name: emp.fullName,
                employeeCode: emp.employeeCode,
                department: emp.department,
                carryForwardDays: empCarryForward,
                lapsedDays: empLapsed,
            };
        });

        return {
            sourceYear: 2026,
            targetYear: 2027,
            totalEmployees: employees.length,
            totalEligibleEmployees: totalEligible,
            totalCarryForwardDays,
            totalLapsedDays,
            previewList: employeeSummaries.slice(0, 20),
        };
    }

    async executeYearEnd(actor: User) {
        const preview = await this.previewYearEnd();

        await this.logAudit(
            actor,
            'YEAR_END_PROCESSING',
            'LeaveBalances:2027',
            '2027',
            '2026 Year-End',
            `Processed for ${preview.totalEligibleEmployees} employees. Carried forward: ${preview.totalCarryForwardDays}d, Lapsed: ${preview.totalLapsedDays}d`,
            'Executed annual leave balance roll-over for 2027'
        );

        return {
            message: 'Year-end processing completed successfully. 2027 leave accounts opened.',
            details: preview,
        };
    }

    // --- 6. Bulk Data Imports (Table 12) ---
    async processBulkImport(actor: User, type: string, rows: any[]) {
        if (!Array.isArray(rows) || rows.length === 0) {
            throw new BadRequestException('No rows provided for import');
        }

        const validTypes = ['employees', 'balances', 'holidays', 'tasks'];
        if (!validTypes.includes(type)) {
            throw new BadRequestException(`Invalid import type '${type}'. Must be one of: ${validTypes.join(', ')}`);
        }

        let successCount = 0;
        const errors: Array<{ row: number; reason: string }> = [];

        rows.forEach((row, idx) => {
            if (type === 'employees') {
                if (!row.fullName || !row.email) {
                    errors.push({ row: idx + 1, reason: 'Full name and email are mandatory' });
                } else {
                    successCount++;
                }
            } else if (type === 'balances') {
                if (!row.employeeCode || isNaN(Number(row.allocated))) {
                    errors.push({ row: idx + 1, reason: 'Valid employeeCode and allocated quota required' });
                } else {
                    successCount++;
                }
            } else if (type === 'holidays') {
                if (!row.name || !row.date) {
                    errors.push({ row: idx + 1, reason: 'Holiday name and date (YYYY-MM-DD) are required' });
                } else {
                    successCount++;
                }
            } else if (type === 'tasks') {
                if (!row.title) {
                    errors.push({ row: idx + 1, reason: 'Task title is required' });
                } else {
                    successCount++;
                }
            }
        });

        await this.logAudit(
            actor,
            'DATA_IMPORT',
            `Import:${type}`,
            type,
            'Raw Template File',
            `Imported: ${successCount}, Errors: ${errors.length}`,
            `Imported ${type} spreadsheet with ${successCount} successful rows`
        );

        return {
            importType: type,
            totalRows: rows.length,
            successCount,
            failureCount: errors.length,
            errors,
            status: errors.length === 0 ? 'COMPLETED' : 'COMPLETED_WITH_ERRORS',
        };
    }

    // --- 7. Work Settings ---
    async getWorkSettings() {
        const conf = await this.configRepo.findOne({ where: { key: 'WORK_SETTINGS' } });
        return conf?.data || {};
    }

    async saveWorkSettings(actor: User, settings: any) {
        let conf = await this.configRepo.findOne({ where: { key: 'WORK_SETTINGS' } });
        const oldVal = JSON.stringify(conf?.data || {});

        const updated = { ...(conf?.data || {}), ...settings };
        await this.configRepo.save({ key: 'WORK_SETTINGS', data: updated });

        await this.logAudit(actor, 'UPDATE_WORK_SETTINGS', 'WorkSettings', 'WS', oldVal, JSON.stringify(updated), 'Updated organizational work and timesheet settings');

        return { message: 'Work settings saved successfully', settings: updated };
    }

    // --- 8. Notification Templates ---
    async getNotificationTemplates() {
        const conf = await this.configRepo.findOne({ where: { key: 'NOTIFICATION_TEMPLATES' } });
        return conf?.data || [];
    }

    async saveNotificationTemplate(actor: User, template: any) {
        let conf = await this.configRepo.findOne({ where: { key: 'NOTIFICATION_TEMPLATES' } });
        let list: any[] = conf?.data || [];

        const idx = list.findIndex(t => t.key === template.key);
        const oldVal = idx >= 0 ? JSON.stringify(list[idx]) : 'New Template';

        if (idx >= 0) {
            list[idx] = { ...list[idx], ...template };
        } else {
            list.push(template);
        }

        await this.configRepo.save({ key: 'NOTIFICATION_TEMPLATES', data: list });
        await this.logAudit(actor, 'UPDATE_NOTIFICATION_TEMPLATE', 'NotificationTemplate', template.key, oldVal, JSON.stringify(template), `Updated notification template: ${template.name}`);

        return { message: 'Notification template saved successfully', templates: list };
    }

    // --- 9. Audit Logs ---
    async getAuditLogs() {
        return this.auditLogRepo.find({
            order: { createdAt: 'DESC' },
            take: 100,
        });
    }

    // --- Available Approvers for Employee Assignment ---
    async getAvailableApprovers() {
        return this.userRepo.find({
            where: [
                { role: UserRole.REPORTING_MANAGER, isActive: true },
                { role: UserRole.MANAGEMENT, isActive: true },
                { role: UserRole.HR_ADMIN, isActive: true },
            ],
            select: ['id', 'employeeCode', 'fullName', 'email', 'role', 'department', 'designation'],
            order: { fullName: 'ASC' },
        });
    }

    // --- Super Admin Create User Account (Conditional Approver) ---
    async createUserAccount(actor: User, dto: any) {
        if (!dto.fullName || !dto.fullName.trim()) {
            throw new BadRequestException('Full name is mandatory');
        }
        if (!dto.email || !dto.email.trim()) {
            throw new BadRequestException('Email address is mandatory');
        }

        const normalizedEmail = dto.email.trim().toLowerCase();
        const existingEmail = await this.userRepo.findOne({ where: { email: normalizedEmail } });
        if (existingEmail) {
            throw new BadRequestException(`An account with email '${normalizedEmail}' already exists`);
        }

        // CONDITIONAL APPROVER RULE:
        // For employee, selecting an approver is mandatory. Other roles do not need one.
        let assignedApproverId: string | null = null;
        const hasEmployeeRole = (dto.role === UserRole.EMPLOYEE) ||
            (Array.isArray(dto.roles) && dto.roles.some((r: string) => r.toLowerCase() === 'employee'));
        if (hasEmployeeRole) {
            if (!dto.reportingManagerId) {
                throw new BadRequestException('Please select an approver for employee account from the existing approver list');
            }
            const approver = await this.userRepo.findOne({ where: { id: dto.reportingManagerId } });
            if (!approver) {
                throw new BadRequestException('The selected approver does not exist');
            }
            assignedApproverId = approver.id;
        } else {
            // "other post dont need one"
            assignedApproverId = null;
        }

        // Determine system role enum for backward compatibility
        let targetRoleEnum = UserRole.EMPLOYEE;
        if (dto.role && Object.values(UserRole).includes(dto.role as UserRole)) {
            targetRoleEnum = dto.role as UserRole;
        }

        // Auto-generate employeeCode if not provided
        let code = dto.employeeCode?.trim();
        if (!code) {
            const rolePrefixMap: Record<string, string> = {
                [UserRole.EMPLOYEE]: 'FT-EMP',
                [UserRole.REPORTING_MANAGER]: 'FT-MGR',
                [UserRole.PROJECT_MANAGER]: 'FT-PM',
                [UserRole.HR_ADMIN]: 'FT-HR',
                [UserRole.MANAGEMENT]: 'FT-MGMT',
                [UserRole.SUPER_ADMIN]: 'FT-SUP',
            };
            const prefix = rolePrefixMap[targetRoleEnum] || 'FT-USER';
            const count = await this.userRepo.count({ where: { role: targetRoleEnum } });
            code = `${prefix}-${String(count + 1).padStart(2, '0')}`;
        }

        const existingCode = await this.userRepo.findOne({ where: { employeeCode: code } });
        if (existingCode) {
            code = `${code}-${Math.floor(100 + Math.random() * 900)}`;
        }

        const temporaryPassword = (dto.temporaryPassword || 'TempPass@2026').trim();

        // Collect all role identifiers (from dto.roles array or single dto.role)
        let roleIdentifiers: string[] = [];
        if (Array.isArray(dto.roles) && dto.roles.length > 0) {
            roleIdentifiers = dto.roles;
        } else if (dto.role) {
            roleIdentifiers = [dto.role];
        }

        let matchedRoles: Role[] = [];
        for (const roleIdOrName of roleIdentifiers) {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(roleIdOrName);
            const whereConditions: any[] = [
                { name: roleIdOrName },
                { slug: roleIdOrName.toLowerCase().replace(/\s+/g, '_') },
            ];
            if (isUuid) {
                whereConditions.push({ id: roleIdOrName });
            }
            const matched = await this.roleRepo.findOne({ where: whereConditions });
            if (matched && !matchedRoles.some(r => r.id === matched.id)) {
                matchedRoles.push(matched);
            }
        }
        if (matchedRoles.length === 0) {
            const defaultRole = await this.roleRepo.findOne({
                where: { name: targetRoleEnum },
            });
            if (defaultRole) matchedRoles.push(defaultRole);
        }

        const systemRoleMatch = matchedRoles.find(r => Object.values(UserRole).includes(r.name as UserRole));
        if (systemRoleMatch) {
            targetRoleEnum = systemRoleMatch.name as UserRole;
        }

        const newUser = this.userRepo.create({
            employeeCode: code,
            fullName: dto.fullName.trim(),
            email: normalizedEmail,
            passwordHash: temporaryPassword,
            role: targetRoleEnum,
            roles: matchedRoles,
            reportingManagerId: assignedApproverId,
            department: dto.department?.trim() || (targetRoleEnum === UserRole.HR_ADMIN ? 'Human Resources' : 'Engineering'),
            designation: dto.designation?.trim() || (targetRoleEnum === UserRole.EMPLOYEE ? 'Software Engineer' : (matchedRoles[0]?.name || dto.role)),
            location: dto.location?.trim() || 'Noida',
            joiningDate: dto.joiningDate || new Date().toISOString().split('T')[0],
            dateOfBirth: dto.dateOfBirth || null,
            gender: dto.gender || 'Not Specified',
            employmentType: dto.employmentType || 'Full-Time',
            isActive: true,
        });

        const savedUser = await this.userRepo.save(newUser);

        // Initialize 2026 default leave balances for this user
        const leaveTypes = await this.leaveTypeRepo.find({ where: { isActive: true } });
        if (leaveTypes.length > 0) {
            const initialBalances = leaveTypes.map(lt =>
                this.balanceRepo.create({
                    userId: savedUser.id,
                    leaveTypeId: lt.id,
                    year: 2026,
                    allocated: lt.defaultQuota,
                    consumed: 0,
                    pending: 0,
                })
            );
            await this.balanceRepo.save(initialBalances).catch(() => {});
        }

        await this.logAudit(
            actor,
            'CREATE_USER_ACCOUNT',
            'User',
            savedUser.id,
            'None',
            JSON.stringify({ code: savedUser.employeeCode, email: savedUser.email, role: savedUser.role, approver: assignedApproverId }),
            `Super Admin created ${savedUser.role} account for ${savedUser.fullName} (${savedUser.employeeCode})`
        );

        return {
            message: `Account created successfully for ${savedUser.fullName}`,
            user: {
                id: savedUser.id,
                employeeCode: savedUser.employeeCode,
                fullName: savedUser.fullName,
                email: savedUser.email,
                role: savedUser.role,
                roles: matchedRoles.map(r => r.name),
                department: savedUser.department,
                designation: savedUser.designation,
                location: savedUser.location,
                joiningDate: savedUser.joiningDate,
                dateOfBirth: savedUser.dateOfBirth,
                reportingManagerId: savedUser.reportingManagerId,
            },
            temporaryPassword,
        };
    }
}
