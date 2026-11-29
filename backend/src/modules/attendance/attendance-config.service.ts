import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AttendanceConfig } from './attendance-config.entity';
import { Role } from '../auth-rbac/entities/role.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { AuditCategory, AuditSeverity } from '../audit/entities/audit-log.entity';

@Injectable()
export class AttendanceConfigService {
    constructor(
        @InjectRepository(AttendanceConfig)
        private repo: Repository<AttendanceConfig>,

        @InjectRepository(Role)
        private roleRepo: Repository<Role>,

        @InjectRepository(User)
        private userRepo: Repository<User>,

        private readonly auditService: AuditService,
    ) { }

    /*
    ============================
    GET MY CONFIG (staff-safe)
    ============================
    */
    async getMyConfig(user: User) {
        const fullUser = await this.userRepo.findOne({
            where: { id: user.id },
            relations: { roles: true },
        });

        const role = fullUser?.roles?.[0] || user.roles?.[0];
        let baseConfig: any;

        if (!role) {
            baseConfig = {
                allowOutsideRadius: true,
                lateThreshold: 15,
                allowLateCheckIn: true,
                checkoutReminder1: null,
                checkoutReminder2: null,
                nightShiftRefreshTime: '00:00',
                autoCheckoutTime: null,
                workingDays: [1, 2, 3, 4, 5],
                officeLat: null,
                officeLng: null,
                allowedRadiusMeters: 300,
            };
        } else {
            baseConfig = await this.getConfig(role.id, user);
        }

        return {
            ...baseConfig,
            shiftStartTime: fullUser?.shiftStartTime || user.shiftStartTime || '09:00',
        };
    }

    /*
    ============================
    GET OVERVIEW (roles, employees & configs)
    ============================
    */
    async getOverview(currentUser: User) {
        const roles = await this.roleRepo.find({ order: { name: 'ASC' } });
        const whereClause: any = {};
        if (currentUser.companyId) {
            whereClause.companyId = currentUser.companyId;
        }
        const configs = await this.repo.find({
            where: whereClause,
            relations: { role: true },
        });

        const users = await this.userRepo.find({
            where: { ...whereClause, isActive: true },
            order: { fullName: 'ASC' },
            select: ['id', 'fullName', 'employeeCode', 'department', 'designation', 'shiftStartTime'],
        });

        const defaultShift = '09:00';
        return {
            roles: roles.map((r) => ({ id: r.id, name: r.name, slug: r.slug })),
            defaultShiftStartTime: defaultShift,
            employees: users.map((u) => ({
                id: u.id,
                name: u.fullName,
                employeeCode: u.employeeCode,
                department: u.department,
                designation: u.designation,
                shiftStartTime: u.shiftStartTime || defaultShift,
                hasCustomShift: Boolean(u.shiftStartTime && u.shiftStartTime !== defaultShift),
            })),
            configs,
        };
    }

    /*
    ============================
    GET ROLE CONFIG
    ============================
    */
    async getConfig(roleId: string, currentUser: User) {
        const whereClause: any = { roleId };
        if (currentUser.companyId) {
            whereClause.companyId = currentUser.companyId;
        }

        const config = await this.repo.findOne({
            where: whereClause,
            relations: { role: true },
        });

        if (!config) {
            return {
                roleId,
                allowOutsideRadius: true,
                lateThreshold: 15,
                allowLateCheckIn: true,
                checkoutReminder1: null,
                checkoutReminder2: null,
                autoCheckoutTime: null,
                workingDays: [1, 2, 3, 4, 5],
                officeLat: null,
                officeLng: null,
                allowedRadiusMeters: 300,
            };
        }

        return {
            ...config,
        };
    }

    /*
    ============================
    CREATE / UPDATE CONFIG
    ============================
    */
    async saveConfig(
        data: {
            roleId?: string;
            targetScope?: 'all' | 'custom';
            userIds?: string[];
            shiftStartTime?: string;
            allowOutsideRadius?: boolean;
            lateThreshold?: number;
            allowLateCheckIn?: boolean;
            checkoutReminder1?: string | null;
            checkoutReminder2?: string | null;
            autoCheckoutTime?: string | null;
            workingDays?: number[];
            officeLat?: number | null;
            officeLng?: number | null;
            allowedRadiusMeters?: number;
        },
        currentUser: User,
    ) {
        // 1. If specific userIds are provided, update their individual shift start time
        if (Array.isArray(data.userIds) && data.userIds.length > 0 && data.shiftStartTime) {
            for (const uid of data.userIds) {
                await this.userRepo.update({ id: uid }, { shiftStartTime: data.shiftStartTime });
            }
        } else if (data.targetScope === 'all' && data.shiftStartTime) {
            const userWhere: any = { isActive: true };
            if (currentUser.companyId) userWhere.companyId = currentUser.companyId;
            await this.userRepo.update(userWhere, { shiftStartTime: data.shiftStartTime });
        }

        // 2. Save company/role config
        const effectiveRoleId = data.roleId || 'all';
        if (effectiveRoleId === 'all') {
            const roles = await this.roleRepo.find();
            const results = [];
            for (const r of roles) {
                const res = await this.saveSingleRoleConfig({ ...data, roleId: r.id }, currentUser);
                results.push(res);
            }
            return {
                message: data.targetScope === 'custom'
                    ? `Attendance configuration updated for ${data.userIds?.length || 0} selected employees`
                    : 'Attendance configuration updated for all employees',
                updatedCount: results.length,
            };
        }

        return this.saveSingleRoleConfig({ ...data, roleId: effectiveRoleId }, currentUser);
    }

    private async saveSingleRoleConfig(
        data: any,
        currentUser: User,
    ) {
        const role = await this.roleRepo.findOne({
            where: { id: data.roleId },
        });

        if (!role) {
            throw new NotFoundException('Role not found');
        }

        const whereClause: any = { roleId: role.id };
        if (currentUser.companyId) {
            whereClause.companyId = currentUser.companyId;
        }

        let config = await this.repo.findOne({ where: whereClause });

        if (!config) {
            config = this.repo.create({
                roleId: role.id,
                companyId: currentUser.companyId,
            });
        }

        if (data.allowOutsideRadius !== undefined) config.allowOutsideRadius = data.allowOutsideRadius;
        if (data.lateThreshold !== undefined) config.lateThreshold = data.lateThreshold;
        if (data.allowLateCheckIn !== undefined) config.allowLateCheckIn = data.allowLateCheckIn;
        if (data.checkoutReminder1 !== undefined) config.checkoutReminder1 = data.checkoutReminder1;
        if (data.checkoutReminder2 !== undefined) config.checkoutReminder2 = data.checkoutReminder2;
        if (data.autoCheckoutTime !== undefined) config.autoCheckoutTime = data.autoCheckoutTime;
        if (data.workingDays !== undefined) config.workingDays = data.workingDays;
        if (data.officeLat !== undefined) config.officeLat = data.officeLat;
        if (data.officeLng !== undefined) config.officeLng = data.officeLng;
        if (data.allowedRadiusMeters !== undefined) config.allowedRadiusMeters = data.allowedRadiusMeters;

        const savedConfig = await this.repo.save(config);

        this.auditService.log({
            companyId: currentUser.companyId,
            user: currentUser,
            category: AuditCategory.SETTINGS,
            action: 'SETTINGS_CHANGED',
            entityType: 'AttendanceSettings',
            entityId: savedConfig.id,
            summary: `Attendance & shift configuration updated by ${currentUser.fullName || 'Admin'}`,
            details: {
                shiftStartTime: data.shiftStartTime,
                allowedRadiusMeters: data.allowedRadiusMeters,
                officeLat: data.officeLat,
                officeLng: data.officeLng,
                targetScope: data.targetScope,
            },
            severity: AuditSeverity.WARNING,
        });

        return savedConfig;
    }

    /*
    ============================
    GET ALL CONFIGS FOR COMPANY
    ============================
    */
    async getAllConfigsForCompany(companyId?: string | null): Promise<AttendanceConfig[]> {
        const whereClause: any = {};
        if (companyId) {
            whereClause.companyId = companyId;
        }
        return this.repo.find({
            where: whereClause,
            relations: { role: true },
        });
    }
}
