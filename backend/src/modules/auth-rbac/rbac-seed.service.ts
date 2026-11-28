// backend/src/modules/auth-rbac/rbac-seed.service.ts
import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Permission } from './entities/permission.entity';
import { Role } from './entities/role.entity';
import { User } from './entities/user.entity';

export interface PermissionDefinition {
    key: string;
    module: string;
    action: string;
    description: string;
}

export const SYSTEM_PERMISSIONS: PermissionDefinition[] = [
    // ==========================================
    // 1. TASKS
    // ==========================================
    { key: 'task.create', module: 'tasks', action: 'create', description: 'Create new project tasks and deliverables' },
    { key: 'task.view_assigned', module: 'tasks', action: 'view_assigned', description: 'View tasks assigned to or created by self' },
    { key: 'task.view_all', module: 'tasks', action: 'view_all', description: 'View all company-wide tasks on Kanban boards' },
    { key: 'task.edit_assigned', module: 'tasks', action: 'edit_assigned', description: 'Move status or update assigned task progress' },
    { key: 'task.edit_all', module: 'tasks', action: 'edit_all', description: 'Edit any task details, priority, and dates' },
    { key: 'task.assign', module: 'tasks', action: 'assign', description: 'Assign tasks to team members' },
    { key: 'task.review', module: 'tasks', action: 'review', description: 'Review completed deliverables and mark Done' },
    { key: 'task.delete', module: 'tasks', action: 'delete', description: 'Delete tasks from board' },

    // ==========================================
    // 2. LEAVES
    // ==========================================
    { key: 'leave.apply', module: 'leaves', action: 'apply', description: 'Apply for self leaves' },
    { key: 'leave.cancel_own', module: 'leaves', action: 'cancel_own', description: 'Cancel own pending or approved leaves' },
    { key: 'leave.view_own', module: 'leaves', action: 'view_own', description: 'View own leave balances and request history' },
    { key: 'leave.view_team', module: 'leaves', action: 'view_team', description: 'View direct team leave requests and schedule' },
    { key: 'leave.view_all', module: 'leaves', action: 'view_all', description: 'View organization-wide leave requests and logs' },
    { key: 'leave.approve_manager', module: 'leaves', action: 'approve_manager', description: 'L1 Manager review: approve or reject team leaves' },
    { key: 'leave.approve_hr', module: 'leaves', action: 'approve_hr', description: 'L2 HR review: final sign-off for leave approvals' },
    { key: 'leave.return', module: 'leaves', action: 'return', description: 'Return leave request to employee for clarification' },
    { key: 'leave.manage_types', module: 'leaves', action: 'manage_types', description: 'Create, edit, and delete company leave types' },
    { key: 'leave.adjust_balance', module: 'leaves', action: 'adjust_balance', description: 'Manually adjust, credit, or debit user quotas' },

    // ==========================================
    // 3. ATTENDANCE
    // ==========================================
    { key: 'attendance.checkin', module: 'attendance', action: 'checkin', description: 'Clock in / start daily work timer' },
    { key: 'attendance.checkout', module: 'attendance', action: 'checkout', description: 'Clock out / end daily work shift' },
    { key: 'attendance.view_own', module: 'attendance', action: 'view_own', description: 'View self attendance history and hours' },
    { key: 'attendance.view_team', module: 'attendance', action: 'view_team', description: 'View team members daily attendance status' },
    { key: 'attendance.view_all', module: 'attendance', action: 'view_all', description: 'View organization-wide attendance & anomalies' },
    { key: 'attendance.edit_record', module: 'attendance', action: 'edit_record', description: 'Edit or adjust staff attendance record' },
    { key: 'attendance.delete_record', module: 'attendance', action: 'delete_record', description: 'Delete staff attendance record' },
    { key: 'attendance.override_late', module: 'attendance', action: 'override_late', description: 'Override late attendance status' },
    { key: 'attendance.mark_present', module: 'attendance', action: 'mark_present', description: 'Manually mark staff present' },
    { key: 'attendance.mark_absent', module: 'attendance', action: 'mark_absent', description: 'Manually mark staff absent' },
    { key: 'attendance.manual_mark', module: 'attendance', action: 'manual_mark', description: 'Manually record in/out attendance times' },
    { key: 'attendance.report_view', module: 'attendance', action: 'report_view', description: 'View attendance analytics and export reports' },
    { key: 'settings.attendance_view', module: 'settings', action: 'attendance_view', description: 'View attendance geofencing and shift policies' },
    { key: 'settings.attendance_edit', module: 'settings', action: 'attendance_edit', description: 'Configure attendance geofencing and shift policies' },

    // ==========================================
    // 4. TIMESHEETS
    // ==========================================
    { key: 'timesheet.log', module: 'timesheets', action: 'log', description: 'Log hours worked on tasks or categories' },
    { key: 'timesheet.view_own', module: 'timesheets', action: 'view_own', description: 'View self weekly timesheet matrix' },
    { key: 'timesheet.view_team', module: 'timesheets', action: 'view_team', description: 'View and audit team member timesheets' },
    { key: 'timesheet.export', module: 'timesheets', action: 'export', description: 'Export timesheet workload reports' },

    // ==========================================
    // 5. PROJECTS
    // ==========================================
    { key: 'project.create', module: 'projects', action: 'create', description: 'Create new client projects' },
    { key: 'project.view_all', module: 'projects', action: 'view_all', description: 'View all active and archived projects' },
    { key: 'project.edit', module: 'projects', action: 'edit', description: 'Edit project scope, status, and deliverables' },
    { key: 'project.assign_members', module: 'projects', action: 'assign_members', description: 'Assign employees and managers to projects' },
    { key: 'project.delete', module: 'projects', action: 'delete', description: 'Delete or archive project records' },

    // ==========================================
    // 6. USERS & DIRECTORY
    // ==========================================
    { key: 'user.create', module: 'users', action: 'create', description: 'Provision new employee user accounts' },
    { key: 'user.view_directory', module: 'users', action: 'view_directory', description: 'View employee company directory and profiles' },
    { key: 'user.edit_profile', module: 'users', action: 'edit_profile', description: 'Edit employee organizational HR details' },
    { key: 'user.edit_permissions', module: 'users', action: 'edit_permissions', description: 'Edit and customize granular permissions for user accounts' },
    { key: 'user.edit_password', module: 'users', action: 'edit_password', description: 'Reset or update passwords for employee accounts' },
    { key: 'user.deactivate', module: 'users', action: 'deactivate', description: 'Activate or deactivate employee accounts' },

    // ==========================================
    // 7. ROLES & PERMISSIONS
    // ==========================================
    { key: 'role.view', module: 'roles', action: 'view', description: 'View system and custom roles' },
    { key: 'role.create', module: 'roles', action: 'create', description: 'Create new custom company roles' },
    { key: 'role.edit', module: 'roles', action: 'edit', description: 'Edit role title, description, and permissions' },
    { key: 'role.delete', module: 'roles', action: 'delete', description: 'Delete custom roles' },
    { key: 'role.assign_permissions', module: 'roles', action: 'assign_permissions', description: 'Update permissions linked to a role' },
    { key: 'role.assign_to_user', module: 'roles', action: 'assign_to_user', description: 'Assign roles to user accounts' },

    // ==========================================
    // 8. AUDIT & CALENDAR
    // ==========================================
    { key: 'audit.view', module: 'audit', action: 'view', description: 'View security audit trails and change logs' },
    { key: 'calendar.manage_holidays', module: 'calendar', action: 'manage_holidays', description: 'Create and update company holiday schedule' },
];

export const DEFAULT_ROLE_PERMISSIONS_MAP: Record<string, string[]> = {
    'Super Admin': SYSTEM_PERMISSIONS.map(p => p.key), // All permissions

    'HR Admin': [
        'user.create', 'user.view_directory', 'user.edit_profile', 'user.deactivate',
        'leave.apply', 'leave.cancel_own', 'leave.view_own', 'leave.view_all',
        'leave.approve_hr', 'leave.return', 'leave.manage_types', 'leave.adjust_balance',
        'attendance.checkin', 'attendance.checkout', 'attendance.view_own', 'attendance.view_all',
        'attendance.edit_record', 'attendance.delete_record', 'attendance.override_late', 'attendance.mark_present',
        'attendance.mark_absent', 'attendance.manual_mark', 'attendance.report_view',
        'settings.attendance_view', 'settings.attendance_edit',
        'timesheet.log', 'timesheet.view_own', 'timesheet.view_team', 'timesheet.export',
        'project.view_all', 'task.view_all', 'task.view_assigned', 'task.create',
        'role.view', 'role.assign_to_user', 'audit.view', 'calendar.manage_holidays',
    ],

    'Management': [
        'project.view_all', 'task.view_all', 'task.view_assigned',
        'leave.view_all', 'leave.view_own', 'leave.apply', 'leave.cancel_own', 'leave.view_team', 'leave.approve_manager', 'leave.return',
        'attendance.view_all', 'attendance.view_own', 'attendance.checkin', 'attendance.checkout',
        'timesheet.view_team', 'timesheet.view_own', 'timesheet.log', 'timesheet.export',
        'user.view_directory', 'audit.view',
    ],

    'Project Manager': [
        'project.create', 'project.edit', 'project.view_all', 'project.assign_members',
        'task.create', 'task.view_all', 'task.view_assigned', 'task.edit_assigned', 'task.edit_all', 'task.assign', 'task.review',
        'leave.apply', 'leave.cancel_own', 'leave.view_own', 'leave.view_team', 'leave.approve_manager', 'leave.return',
        'attendance.checkin', 'attendance.checkout', 'attendance.view_own', 'attendance.view_team',
        'timesheet.log', 'timesheet.view_own', 'timesheet.view_team',
        'user.view_directory',
    ],

    'Reporting Manager': [
        'leave.apply', 'leave.cancel_own', 'leave.view_own', 'leave.view_team', 'leave.approve_manager', 'leave.return',
        'attendance.checkin', 'attendance.checkout', 'attendance.view_own', 'attendance.view_team',
        'timesheet.log', 'timesheet.view_own', 'timesheet.view_team',
        'task.create', 'task.view_assigned', 'task.edit_assigned', 'task.assign',
        'project.create', 'project.edit', 'project.assign_members', 'project.view_all',
        'user.view_directory',
    ],

    'Employee': [
        'task.view_assigned', 'task.edit_assigned',
        'leave.apply', 'leave.cancel_own', 'leave.view_own',
        'attendance.checkin', 'attendance.checkout', 'attendance.view_own',
        'timesheet.log', 'timesheet.view_own',
        'user.view_directory',
    ],
};

@Injectable()
export class RbacSeedService implements OnModuleInit {
    private readonly logger = new Logger(RbacSeedService.name);

    constructor(
        @InjectRepository(Permission)
        private readonly permissionRepo: Repository<Permission>,

        @InjectRepository(Role)
        private readonly roleRepo: Repository<Role>,

        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
    ) { }

    async onModuleInit() {
        await this.seedPermissions();
        await this.seedDefaultRoles();
        await this.migrateExistingUsers();
    }

    /**
     * Seed 35+ permissions idempotently.
     */
    async seedPermissions() {
        for (const def of SYSTEM_PERMISSIONS) {
            const exists = await this.permissionRepo.findOne({ where: { key: def.key } });
            if (!exists) {
                await this.permissionRepo.save(
                    this.permissionRepo.create({
                        key: def.key,
                        module: def.module,
                        action: def.action,
                        description: def.description,
                    })
                );
            }
        }
        this.logger.log(`✅ Verified ${SYSTEM_PERMISSIONS.length} granular permissions seeded.`);
    }

    /**
     * Seed the 6 default system roles (Super Admin, HR Admin, etc.)
     * SAFE SEEDING RULE:
     * - If role doesn't exist: create it with default permissions.
     * - If role exists:
     *   - Super Admin: always grant all permissions (including newly introduced ones).
     *   - Other roles: DO NOT overwrite custom permission edits made by Super Admin.
     */
    async seedDefaultRoles() {
        const allPermissions = await this.permissionRepo.find();
        const permMap = new Map(allPermissions.map(p => [p.key, p]));

        const defaultRoles = [
            { name: 'Super Admin', slug: 'super_admin', description: 'Full system administrator with unrestricted access' },
            { name: 'HR Admin', slug: 'hr_admin', description: 'Human resources administrator for leaves, users, and compliance' },
            { name: 'Management', slug: 'management', description: 'Executive oversight for project workloads and reports' },
            { name: 'Project Manager', slug: 'project_manager', description: 'Manages project deliverables, sprints, and task assignments' },
            { name: 'Reporting Manager', slug: 'reporting_manager', description: 'Team lead reviewing attendance and approving team leaves' },
            { name: 'Employee', slug: 'employee', description: 'Staff member managing assigned tasks, attendance, and leaves' },
        ];

        for (const defRole of defaultRoles) {
            let role = await this.roleRepo.findOne({
                where: { name: defRole.name },
                relations: { permissions: true },
            });

            const initialPermKeys = DEFAULT_ROLE_PERMISSIONS_MAP[defRole.name] || [];
            const rolePermissions = initialPermKeys
                .map(k => permMap.get(k))
                .filter((p): p is Permission => !!p);

            if (!role) {
                // New Role Creation
                role = this.roleRepo.create({
                    name: defRole.name,
                    slug: defRole.slug,
                    description: defRole.description,
                    isSystem: true,
                    isActive: true,
                    permissions: defRole.name === 'Super Admin' ? allPermissions : rolePermissions,
                });
                await this.roleRepo.save(role);
                this.logger.log(`Created default system role: ${defRole.name}`);
            } else {
                // Role already exists
                let needsUpdate = false;
                if (!role.isSystem) {
                    role.isSystem = true;
                    needsUpdate = true;
                }

                // Super Admin always receives ALL permissions automatically (Suggestion 2 & 8)
                if (role.name === 'Super Admin') {
                    if (role.permissions.length !== allPermissions.length) {
                        role.permissions = allPermissions;
                        needsUpdate = true;
                        this.logger.log(`Updated Super Admin with all ${allPermissions.length} permissions.`);
                    }
                }

                if (role.name === 'Reporting Manager') {
                    const currentKeys = new Set((role.permissions || []).map(p => p.key));
                    const missing = rolePermissions.filter(p => !currentKeys.has(p.key));
                    if (missing.length > 0) {
                        role.permissions = [...(role.permissions || []), ...missing];
                        needsUpdate = true;
                        this.logger.log(`Updated Reporting Manager with permissions: ${missing.map(p => p.key).join(', ')}`);
                    }
                }

                if (needsUpdate) {
                    await this.roleRepo.save(role);
                }
            }
        }
        this.logger.log(`✅ Default system roles verified.`);
    }

    /**
     * Migrate existing users:
     * Reads legacy user.role string and assigns the corresponding Role into user_roles
     * if the user currently has no roles assigned.
     * Prevents any existing users from losing access or encountering 403 Forbidden.
     */
    async migrateExistingUsers() {
        const users = await this.userRepo.find({
            relations: { roles: true },
        });

        const allRoles = await this.roleRepo.find();
        const roleMap = new Map(allRoles.map(r => [r.name.toLowerCase().trim(), r]));

        let migratedCount = 0;
        for (const user of users) {
            if (!user.roles || user.roles.length === 0) {
                const userRoleStr = String(user.role || 'Employee').toLowerCase().trim();
                const targetRole = roleMap.get(userRoleStr) || roleMap.get('employee');

                if (targetRole) {
                    user.roles = [targetRole];
                    await this.userRepo.save(user);
                    migratedCount++;
                }
            }
        }

        if (migratedCount > 0) {
            this.logger.log(`✅ Migrated ${migratedCount} existing users to user_roles junction table.`);
        } else {
            this.logger.log(`✅ All ${users.length} users have valid role assignments.`);
        }
    }
}
