// backend/src/modules/leave/leave.service.ts
import { Injectable, BadRequestException, NotFoundException, OnModuleInit, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull } from 'typeorm';
import { LeaveType } from './entities/leave-type.entity';
import { LeaveBalance } from './entities/leave-balance.entity';
import { LeaveRequest } from './entities/leave-request.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { ApplyLeaveDto } from './dto/apply-leave.dto';
import { AdjustBalanceDto, AdminApplyLeaveDto } from './dto/admin-leave.dto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CompOffRequest } from './entities/comp-off-request.entity';
import { LeaveLedger } from './entities/leave-ledger.entity';
import { UserRole } from '../../common/constants/roles.enum';
import { userHasPermission, isSuperAdminUser } from '../../common/utils/rbac.util';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateLeaveTypeDto } from '../leave/dto/create-leave-type.dto';
import { CompanyLeavePolicy } from './entities/company-leave-policy.entity';
import { SaveLeavePolicyDto } from './dto/save-leave-policy.dto';
import { Attendance } from '../attendance/attendance.entity';
import { AuditService } from '../audit/audit.service';
import { AuditCategory, AuditSeverity } from '../audit/entities/audit-log.entity';
import * as fs from 'fs';
import { saveLocalPhoto } from '../../common/utils/file-upload.util';
const pdf = require('pdf-parse');

@Injectable()
export class LeaveService implements OnModuleInit {
    constructor(
        @InjectRepository(LeaveType) private leaveTypeRepo: Repository<LeaveType>,
        @InjectRepository(LeaveBalance) private leaveBalanceRepo: Repository<LeaveBalance>,
        @InjectRepository(LeaveRequest) private leaveRequestRepo: Repository<LeaveRequest>,
        @InjectRepository(CompanyLeavePolicy) private policyRepo: Repository<CompanyLeavePolicy>,
        @InjectRepository(User) private userRepo: Repository<User>,
        @InjectRepository(Attendance) private attendanceRepo: Repository<Attendance>,
        @InjectRepository(LeaveLedger) private ledgerRepo: Repository<LeaveLedger>,
        private readonly notificationsService: NotificationsService,
        private readonly auditService: AuditService,
    ) { }

    /**
     * Reconciles attendance records for an approved leave request.
     * Removes any 'isAbsent' records created by the midnight cron for the leave dates
     * so backdated/approved leave is never counted as an absentee.
     */
    async reconcileAttendanceForApprovedLeave(req: LeaveRequest) {
        try {
            const start = new Date(req.startDate + 'T00:00:00Z');
            const end = new Date(req.endDate + 'T00:00:00Z');
            const cur = new Date(start);
            while (cur <= end) {
                const dateStr = cur.toISOString().split('T')[0];
                const existing = await this.attendanceRepo.findOne({
                    where: { userId: req.userId, attendanceDate: dateStr },
                });
                if (existing) {
                    if (existing.isAbsent) {
                        // Delete the absent placeholder created by the cron
                        await this.attendanceRepo.remove(existing);
                    } else {
                        // Unset isAbsent flag if checked in
                        existing.isAbsent = false;
                        await this.attendanceRepo.save(existing);
                    }
                }
                cur.setDate(cur.getDate() + 1);
            }
        } catch (err) {
            console.error('[LeaveService] Error reconciling attendance for approved leave:', err);
        }
    }

    async onModuleInit() {
        // Seed default leave types if empty
        const count = await this.leaveTypeRepo.count();
        if (count === 0) {
            await this.leaveTypeRepo.save([
                { code: 'CL', name: 'Casual Leave', defaultQuota: 12, requiresAttachment: false },
                { code: 'SL', name: 'Sick Leave', defaultQuota: 10, requiresAttachment: true },
                { code: 'EL', name: 'Earned Leave', defaultQuota: 15, requiresAttachment: false },
                { code: 'COMP', name: 'Comp-Off', defaultQuota: 0, requiresAttachment: false },
            ]);
            console.log('✅ Seeded default FeathrTech Leave Types (CL, SL, EL, COMP)');
        }
    }

    async getBalances(userOrId: User | string) {
        let userId: string;
        let companyId: string | null = null;
        if (typeof userOrId === 'string') {
            userId = userOrId;
            const u = await this.userRepo.findOne({ where: { id: userId } });
            companyId = u?.companyId || null;
        } else {
            userId = userOrId.id;
            companyId = userOrId.companyId || null;
        }

        const ltWhere: any = { isActive: true };
        if (companyId) {
            ltWhere.companyId = companyId;
        }
        const leaveTypes = await this.leaveTypeRepo.find({ where: ltWhere });
        let balances = await this.leaveBalanceRepo.find({ where: { userId, year: 2026 }, relations: ['leaveType'] });

        // Auto-seed missing leave types for this user ONLY if leave types exist for their company
        const existingTypeIds = new Set(balances.map((b) => b.leaveTypeId));
        const missingTypes = leaveTypes.filter((lt) => !existingTypeIds.has(lt.id));

        if (missingTypes.length > 0) {
            const newBalances = missingTypes.map((lt) =>
                this.leaveBalanceRepo.create({
                    userId,
                    leaveTypeId: lt.id,
                    year: 2026,
                    allocated: lt.defaultQuota,
                    consumed: 0,
                    pending: 0,
                }),
            );
            await this.leaveBalanceRepo.save(newBalances);
            balances = await this.leaveBalanceRepo.find({ where: { userId, year: 2026 }, relations: ['leaveType'] });
        }

        // Only include balances for active leave types belonging to this user's company
        balances = balances.filter((b) => b.leaveType && b.leaveType.isActive && (!companyId || b.leaveType.companyId === companyId));

        return balances.map((b) => {
            const allocated = Number(b.allocated) || 0;
            const consumed = Number(b.consumed) || 0;
            const pending = Number(b.pending) || 0;
            const available = allocated - consumed - pending;

            return {
                id: b.id,
                leaveTypeId: b.leaveTypeId,
                leaveTypeCode: b.leaveType?.code || 'LEAVE',
                leaveTypeName: b.leaveType?.name || 'Leave',
                leaveType: b.leaveType ? {
                    id: b.leaveType.id,
                    code: b.leaveType.code,
                    name: b.leaveType.name,
                } : undefined,
                allocated,
                consumed,
                pending,
                available,
                // Aliases for compatibility with all screens
                quotaDays: allocated,
                usedDays: consumed,
                pendingDays: pending,
                remainingDays: available,
                availableDays: available,
            };
        });
    }
    async getLeaveTypes(currentUser?: User) {
        const whereClause: any = { isActive: true };
        if (currentUser?.companyId) {
            whereClause.companyId = currentUser.companyId;
        }
        return this.leaveTypeRepo.find({ where: whereClause, order: { code: 'ASC' } });
    }

    async getLeaveTypeById(id: string) {
        let lt: LeaveType | null = null;
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        if (isUuid) {
            lt = await this.leaveTypeRepo.findOne({ where: { id } });
        }
        if (!lt) {
            lt = await this.leaveTypeRepo.findOne({ where: { code: id.toUpperCase() } });
        }
        if (!lt) {
            lt = await this.leaveTypeRepo
                .createQueryBuilder('lt')
                .where('LOWER(lt.code) = LOWER(:code)', { code: id })
                .getOne();
        }
        if (!lt) {
            lt = await this.leaveTypeRepo
                .createQueryBuilder('lt')
                .where('LOWER(lt.name) = LOWER(:name)', { name: id })
                .getOne();
        }
        // If still not found and id is 'EL', re-create Earned Leave or fallback to first active
        if (!lt && id.toUpperCase() === 'EL') {
            lt = await this.leaveTypeRepo.findOne({ where: { name: 'Earned Leave' } });
            if (!lt) {
                lt = await this.leaveTypeRepo.save({
                    code: 'EL',
                    name: 'Earned Leave',
                    defaultQuota: 15,
                    requiresAttachment: false,
                    isActive: true,
                });
            }
        }
        if (!lt) {
            throw new NotFoundException(`Leave type '${id}' not found`);
        }
        return lt;
    }

    async updateLeaveType(id: string, dto: any) {
        const lt = await this.getLeaveTypeById(id);
        Object.assign(lt, dto);
        if (dto.entitlement !== undefined) {
            lt.defaultQuota = dto.entitlement;
        }
        if (dto.documentRequired !== undefined) {
            lt.requiresAttachment = dto.documentRequired;
        }
        return this.leaveTypeRepo.save(lt);
    }

    // --- LEAVE SETTINGS OVERVIEW & BATCH SAVE ---
    async getLeaveSettingsOverview(currentUser?: User) {
        const whereClause: any = { isActive: true };
        if (currentUser?.companyId) {
            whereClause.companyId = currentUser.companyId;
        }

        const leaveTypes = await this.leaveTypeRepo.find({
            where: whereClause,
            order: { code: 'ASC' },
        });

        const usersWhere: any = { isActive: true };
        if (currentUser?.companyId) {
            usersWhere.companyId = currentUser.companyId;
        }

        const users = await this.userRepo.find({
            where: usersWhere,
            order: { fullName: 'ASC' },
            select: ['id', 'fullName', 'employeeCode', 'department', 'designation'],
        });

        const currentYear = new Date().getFullYear();
        const balances = await this.leaveBalanceRepo.find({
            where: { year: currentYear },
            relations: { leaveType: true },
        });

        const userBalanceMap: Record<string, Record<string, number>> = {};
        for (const b of balances) {
            if (!userBalanceMap[b.userId]) userBalanceMap[b.userId] = {};
            const code = b.leaveType?.code || b.leaveTypeId;
            userBalanceMap[b.userId][code] = Number(b.allocated);
        }

        const defaultQuotas: Record<string, number> = {};
        for (const lt of leaveTypes) {
            defaultQuotas[lt.code] = Number(lt.defaultQuota ?? lt.entitlement ?? 0);
        }

        const employees = users.map((u) => {
            const rawQuotas = userBalanceMap[u.id] || {};
            const userQuotas: Record<string, number> = {};
            const customQuotas: Record<string, boolean> = {};

            for (const lt of leaveTypes) {
                const def = defaultQuotas[lt.code] ?? 0;
                if (rawQuotas[lt.code] !== undefined) {
                    userQuotas[lt.code] = rawQuotas[lt.code];
                    customQuotas[lt.code] = rawQuotas[lt.code] !== def;
                } else if (rawQuotas[lt.id] !== undefined) {
                    userQuotas[lt.code] = rawQuotas[lt.id];
                    customQuotas[lt.code] = rawQuotas[lt.id] !== def;
                } else {
                    userQuotas[lt.code] = def;
                    customQuotas[lt.code] = false;
                }
            }

            const hasCustomQuota = Object.values(customQuotas).some(Boolean);

            return {
                id: u.id,
                name: u.fullName,
                employeeCode: u.employeeCode,
                department: u.department,
                designation: u.designation,
                quotas: userQuotas,
                customQuotas,
                hasCustomQuota,
            };
        });

        return {
            leaveTypes,
            defaultQuotas,
            employees,
            currentYear,
        };
    }

    async saveLeaveSettings(
        currentUser: User,
        body: {
            targetScope?: 'all' | 'custom';
            userIds?: string[];
            quotas?: Record<string, number>;
            policies?: {
                carryForward?: boolean;
                carryForwardCap?: number;
                sandwichRule?: boolean;
                halfDayAllowed?: boolean;
                requiresAttachment?: boolean;
                noticeDays?: number;
                backdateDays?: number;
            };
        },
    ) {
        const currentYear = new Date().getFullYear();

        // 1. Update company-wide policy parameters across leave types
        if (body.policies) {
            const leaveTypes = await this.leaveTypeRepo.find();
            for (const lt of leaveTypes) {
                if (body.policies.carryForward !== undefined) lt.carryForward = body.policies.carryForward;
                if (body.policies.carryForwardCap !== undefined) lt.carryForwardCap = body.policies.carryForwardCap;
                if (body.policies.sandwichRule !== undefined) lt.sandwichRule = body.policies.sandwichRule;
                if (body.policies.halfDayAllowed !== undefined) lt.halfDayAllowed = body.policies.halfDayAllowed;
                if (body.policies.requiresAttachment !== undefined) lt.requiresAttachment = body.policies.requiresAttachment;
                if (body.policies.noticeDays !== undefined) lt.noticeDays = body.policies.noticeDays;
                if (body.policies.backdateDays !== undefined) lt.backdateDays = body.policies.backdateDays;
                await this.leaveTypeRepo.save(lt);
            }
        }

        // 2. If 'all' scope: update defaultQuota on leave types
        if (body.targetScope === 'all' && body.quotas) {
            for (const [key, quotaVal] of Object.entries(body.quotas)) {
                const numericQuota = Number(quotaVal);
                if (isNaN(numericQuota)) continue;

                const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
                const lt = await this.leaveTypeRepo.findOne({
                    where: isUuid ? { id: key } : { code: key.toUpperCase() },
                });
                if (lt) {
                    lt.defaultQuota = numericQuota;
                    lt.entitlement = numericQuota;
                    await this.leaveTypeRepo.save(lt);
                }
            }
        }

        // 3. If 'custom' scope: update leave_balances for specific selected userIds
        if (body.targetScope === 'custom' && Array.isArray(body.userIds) && body.userIds.length > 0 && body.quotas) {
            for (const uid of body.userIds) {
                for (const [key, quotaVal] of Object.entries(body.quotas)) {
                    const numericQuota = Number(quotaVal);
                    if (isNaN(numericQuota)) continue;

                    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
                    const lt = await this.leaveTypeRepo.findOne({
                        where: isUuid ? { id: key } : { code: key.toUpperCase() },
                    });
                    if (!lt) continue;

                    let balance = await this.leaveBalanceRepo.findOne({
                        where: { userId: uid, leaveTypeId: lt.id, year: currentYear },
                    });

                    if (balance) {
                        balance.allocated = numericQuota;
                        await this.leaveBalanceRepo.save(balance);
                    } else {
                        await this.leaveBalanceRepo.save({
                            userId: uid,
                            leaveTypeId: lt.id,
                            year: currentYear,
                            allocated: numericQuota,
                            consumed: 0,
                            pending: 0,
                        });
                    }
                }
            }
        }

        return { message: 'Leave configurations saved successfully' };
    }
    async CreateLeaveType(currentUser: User, dto: CreateLeaveTypeDto) {
        // 1. HR Admin, Super Admin, or users with leave.manage_types permission
        const allowedRoles = [
            UserRole.HR_ADMIN,
            UserRole.SUPER_ADMIN,
        ];

        const hasManagePerm = userHasPermission(currentUser, 'leave.manage_types');
        if (!hasManagePerm && !allowedRoles.includes(currentUser.role)) {
            throw new ForbiddenException(
                'Only HR Admin, Super Admin, or users with leave.manage_types permission can create leave types.',
            );
        }

        // 2. Normalize the input
        const code = dto.code.trim().toUpperCase();
        const name = dto.name.trim();

        // 3. Check whether this leave type code already exists
        const query = this.leaveTypeRepo
            .createQueryBuilder('leaveType')
            .where('LOWER(leaveType.code) = LOWER(:code)', { code });

        if (currentUser.companyId) {
            query.andWhere('leaveType.companyId = :companyId', { companyId: currentUser.companyId });
        }

        const existingLeaveType = await query.getOne();

        if (existingLeaveType) {
            throw new BadRequestException(
                `Leave type with code '${code}' already exists.`,
            );
        }

        // 4. Validate entitlement
        if (!Number.isFinite(dto.entitlement) || dto.entitlement < 0) {
            throw new BadRequestException(
                'Entitlement must be a valid non-negative number.',
            );
        }

        // 5. Prepare the new leave type
        const leaveType = this.leaveTypeRepo.create({
            code,
            name,
            companyId: currentUser.companyId || null,

            // Keep both quota fields synchronized
            defaultQuota: dto.entitlement,
            entitlement: dto.entitlement,

            // accrual: dto.accrual ?? 'Monthly',

            isPaid: dto.isPaid ?? true,
            halfDayAllowed: dto.halfDayAllowed ?? true,

            carryForward: dto.carryForward ?? true,
            carryForwardCap: dto.carryForwardCap ?? 30,

            sandwichRule: dto.sandwichRule ?? false,

            // Keep both document fields synchronized
            requiresAttachment: dto.documentRequired ?? false,
            documentRequired: dto.documentRequired ?? false,

            noticeDays: dto.noticeDays ?? 7,
            maxDaysPerRequest: dto.maxDaysPerRequest ?? null,
            backdateDays: dto.backdateDays ?? 0,

            effectiveFrom: dto.effectiveFrom ?? '2027-01-01',

            isActive: true,
        });

        // 6. Save in PostgreSQL
        const savedLeaveType = await this.leaveTypeRepo.save(leaveType);

        this.auditService.log({
            companyId: currentUser.companyId || null,
            user: currentUser,
            category: AuditCategory.LEAVE,
            action: 'LEAVE_TYPE_CREATED',
            entityType: 'LeaveType',
            entityId: savedLeaveType.id,
            summary: `Created new leave policy type: "${savedLeaveType.name}" (${savedLeaveType.code}) with ${savedLeaveType.defaultQuota ?? savedLeaveType.entitlement}d quota`,
            details: {
                name: savedLeaveType.name,
                code: savedLeaveType.code,
                quota: savedLeaveType.defaultQuota ?? savedLeaveType.entitlement,
                isPaid: savedLeaveType.isPaid,
                requiresAttachment: savedLeaveType.requiresAttachment,
                carryForward: savedLeaveType.carryForward,
            },
            severity: AuditSeverity.INFO,
        });

        // 7. Return the created record
        return {
            message: 'Leave type created successfully.',
            leaveType: savedLeaveType,
        };
    }

    async deleteLeaveType(currentUser: User, id: string) {
        const allowedRoles = [
            UserRole.HR_ADMIN,
            UserRole.SUPER_ADMIN,
        ];

        const hasManagePerm = userHasPermission(currentUser, 'leave.manage_types');
        if (!hasManagePerm && !allowedRoles.includes(currentUser.role)) {
            throw new ForbiddenException(
                'Only HR Admin, Super Admin, or users with leave.manage_types permission can delete leave types.',
            );
        }

        const lt = await this.getLeaveTypeById(id);
        if (!lt) {
            throw new NotFoundException(`Leave type '${id}' not found`);
        }

        // Cleanly delete child balance records and request records first
        await this.leaveBalanceRepo.delete({ leaveTypeId: lt.id });
        await this.leaveRequestRepo.delete({ leaveTypeId: lt.id });

        await this.leaveTypeRepo.remove(lt);

        return {
            message: `Leave type '${lt.name}' (${lt.code}) deleted successfully.`,
        };
    }
    async applyLeave(userId: string, dto: ApplyLeaveDto & { isUnpaid?: boolean }) {
        const user = await this.userRepo.findOne({ where: { id: userId } });
        if (!user) throw new NotFoundException('User not found');

        const leaveType = await this.leaveTypeRepo.findOne({ where: { id: dto.leaveTypeId } });
        if (!leaveType) throw new NotFoundException('Leave type not found');

        if (leaveType.requiresAttachment && dto.totalDays > 2 && !dto.attachmentUrl) {
            throw new BadRequestException('Medical certificate attachment is mandatory for sick leaves exceeding 2 days.');
        }

        if (dto.endDate < dto.startDate) {
            throw new BadRequestException('End date cannot be earlier than start date.');
        }

        const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;

        // Policy rule validations (enforced for non-Super Admins)
        if (!isSuperAdmin) {
            // 1. Max Days Per Request Check
            if (leaveType.maxDaysPerRequest != null && Number(leaveType.maxDaysPerRequest) > 0) {
                const maxReq = Number(leaveType.maxDaysPerRequest);
                if (dto.totalDays > maxReq) {
                    throw new BadRequestException(
                        `Maximum allowed duration for ${leaveType.name} is ${maxReq} day(s) per request. You requested ${dto.totalDays} day(s).`,
                    );
                }
            }

            const todayISTStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

            // 2. Backdate Check (if applying for a past date)
            if (dto.startDate < todayISTStr) {
                const allowedBackdate = leaveType.backdateDays != null ? Number(leaveType.backdateDays) : 0;
                const todayMs = new Date(todayISTStr + 'T00:00:00Z').getTime();
                const startMs = new Date(dto.startDate + 'T00:00:00Z').getTime();
                const pastDays = Math.round((todayMs - startMs) / (1000 * 60 * 60 * 24));
                if (pastDays > allowedBackdate) {
                    throw new BadRequestException(
                        `${leaveType.name} can only be backdated by up to ${allowedBackdate} day(s). The requested start date is ${pastDays} day(s) in the past.`,
                    );
                }
            }

            // 3. Notice Period Check (if applying for today or a future date)
            if (dto.startDate >= todayISTStr && leaveType.noticeDays != null && Number(leaveType.noticeDays) > 0) {
                const requiredNotice = Number(leaveType.noticeDays);
                const todayMs = new Date(todayISTStr + 'T00:00:00Z').getTime();
                const startMs = new Date(dto.startDate + 'T00:00:00Z').getTime();
                const noticeGiven = Math.round((startMs - todayMs) / (1000 * 60 * 60 * 24));
                if (noticeGiven < requiredNotice) {
                    throw new BadRequestException(
                        `${leaveType.name} requires at least ${requiredNotice} day(s) advance notice. You provided ${noticeGiven} day(s) notice.`,
                    );
                }
            }
        }

        const isUnpaid = dto.isUnpaid === true;

        // ONLY check balance if it is NOT an unpaid leave request
        if (!isUnpaid) {
            const balances = await this.getBalances(userId);
            const balance = balances.find((b) => b.leaveTypeCode === leaveType.code);
            if (!balance || balance.available < dto.totalDays) {
                throw new BadRequestException(`Insufficient ${leaveType.name} balance available. You can apply as Unpaid/Loss of Pay if needed.`);
            }
        }

        const existingRequests = await this.leaveRequestRepo.find({
            where: { userId, status: In(['Pending', 'Pending HR', 'Approved']) },
        });

        const newStart = new Date(dto.startDate);
        const newEnd = new Date(dto.endDate);

        for (const req of existingRequests) {
            const reqStart = new Date(req.startDate);
            const reqEnd = new Date(req.endDate);

            if (newStart <= reqEnd && newEnd >= reqStart) {
                throw new BadRequestException(
                    `You already have an active (${req.status.toLowerCase()}) leave request from ${req.startDate} to ${req.endDate} overlapping with these dates.`
                );
            }
        }

        // 1. Super Admin: No approval needed - auto-approved immediately
        if (isSuperAdmin) {
            const leaveRequest = this.leaveRequestRepo.create({
                userId,
                leaveTypeId: leaveType.id,
                startDate: dto.startDate,
                endDate: dto.endDate,
                totalDays: dto.totalDays,
                sessionType: dto.sessionType,
                reason: isUnpaid ? `[Unpaid/LOP] ${dto.reason}` : dto.reason,
                status: 'Approved',
                approverId: null,
                currentApprovalLevel: 0,
                totalApprovalLevels: 0,
                approvalTrail: [
                    {
                        level: 0,
                        approverId: user.id,
                        approverName: user.fullName,
                        action: 'Auto-Approved (Super Admin)',
                        remarks: 'Super Admin auto-approval - no review required',
                        timestamp: new Date().toISOString(),
                    },
                ],
                attachmentUrl: dto.attachmentUrl || null,
                isEscalated: false,
                isUnpaid,
                companyId: user.companyId || null,
            });

            const savedRequest = await this.leaveRequestRepo.save(leaveRequest);

            // Reconcile attendance: clear any 'isAbsent' records for these dates
            await this.reconcileAttendanceForApprovedLeave(savedRequest);

            // Deduct directly from balance if paid
            if (!isUnpaid) {
                await this.leaveBalanceRepo.increment(
                    { userId, leaveTypeId: leaveType.id, year: 2026 },
                    'consumed',
                    dto.totalDays,
                );
            }

            this.auditService.log({
                companyId: user.companyId || null,
                user,
                category: AuditCategory.LEAVE,
                action: 'LEAVE_AUTO_APPROVED',
                entityType: 'LeaveRequest',
                entityId: savedRequest.id,
                summary: `Super Admin auto-approved ${dto.totalDays}d ${leaveType.name} (${dto.startDate} to ${dto.endDate})`,
                details: {
                    applicant: user.fullName,
                    leaveType: leaveType.name,
                    startDate: dto.startDate,
                    endDate: dto.endDate,
                    totalDays: dto.totalDays,
                    sessionType: dto.sessionType,
                    isUnpaid,
                    reason: dto.reason,
                },
                severity: AuditSeverity.INFO,
            });

            return {
                message: 'Leave application auto-approved for Super Admin (no approval needed)',
                requestId: savedRequest.id,
                approverId: null,
                currentApprovalLevel: 0,
                totalApprovalLevels: 0,
                isUnpaid,
                status: 'Approved',
            };
        }

        // 2. Other roles: Multi-level sequential reporting manager workflow (1 to 3 RMs)
        const rmList = Array.isArray(user.reportingManagerIds) && user.reportingManagerIds.length > 0
            ? user.reportingManagerIds
            : (user.reportingManagerId ? [user.reportingManagerId] : []);

        const hasManagers = rmList.length > 0;
        const initialApproverId = hasManagers ? rmList[0] : null;
        const totalLevels = hasManagers ? rmList.length : 1;
        const initialStatus = hasManagers ? 'Pending' : 'Pending HR';

        const leaveRequest = this.leaveRequestRepo.create({
            userId,
            leaveTypeId: leaveType.id,
            startDate: dto.startDate,
            endDate: dto.endDate,
            totalDays: dto.totalDays,
            sessionType: dto.sessionType,
            reason: isUnpaid ? `[Unpaid/LOP] ${dto.reason}` : dto.reason,
            status: initialStatus,
            approverId: initialApproverId,
            currentApprovalLevel: 1,
            totalApprovalLevels: totalLevels,
            approvalTrail: [],
            attachmentUrl: dto.attachmentUrl || null,
            isEscalated: false,
            isUnpaid,
            companyId: user.companyId || null,
        });

        const savedRequest = await this.leaveRequestRepo.save(leaveRequest);

        // Targeted Notification for Level 1 Approver
        if (initialApproverId) {
            this.notificationsService.createNotification({
                userId: initialApproverId,
                actorId: userId,
                type: 'NEW_LEAVE_REQUEST',
                title: `New Leave Request (Level 1 of ${totalLevels}): ${user.fullName}`,
                body: `${leaveType.name} (${dto.totalDays}d) submitted for Level 1 review.`,
                targetScreen: 'LeaveDetail',
                targetParams: { leaveId: savedRequest.id, mode: 'review' },
            }).catch(() => { });
        } else {
            this.userRepo.find({ where: { role: UserRole.HR_ADMIN, isActive: true } }).then((hrs) => {
                for (const hr of hrs) {
                    this.notificationsService.createNotification({
                        userId: hr.id,
                        actorId: userId,
                        type: 'NEW_LEAVE_REQUEST',
                        title: `Direct HR Approval: ${user.fullName} (${user.role})`,
                        body: `${leaveType.name} (${dto.totalDays}d) submitted to HR for review.`,
                        targetScreen: 'AdminDashboard',
                        targetParams: { tab: 'approvals' },
                    }).catch(() => { });
                }
            }).catch(() => { });
        }

        // Increment pending balance if paid
        if (!isUnpaid) {
            await this.leaveBalanceRepo.increment(
                { userId, leaveTypeId: leaveType.id, year: 2026 },
                'pending',
                dto.totalDays,
            );
        }

        this.auditService.log({
            companyId: user.companyId || null,
            user,
            category: AuditCategory.LEAVE,
            action: 'LEAVE_APPLIED',
            entityType: 'LeaveRequest',
            entityId: savedRequest.id,
            summary: `Applied for ${dto.totalDays}d ${leaveType.name} (${dto.startDate} to ${dto.endDate})`,
            details: {
                applicant: user.fullName,
                leaveType: leaveType.name,
                startDate: dto.startDate,
                endDate: dto.endDate,
                totalDays: dto.totalDays,
                sessionType: dto.sessionType,
                isUnpaid,
                reason: dto.reason,
            },
            severity: AuditSeverity.INFO,
        });

        return {
            message: hasManagers
                ? `Leave application submitted for Level 1 approval (${totalLevels} total levels)`
                : 'Leave application submitted directly to HR for approval',
            requestId: savedRequest.id,
            approverId: initialApproverId,
            currentApprovalLevel: 1,
            totalApprovalLevels: totalLevels,
            isUnpaid,
            status: initialStatus,
        };
    }

    async getMyRequests(userId: string) {
        return this.leaveRequestRepo.find({
            where: { userId },
            relations: ['leaveType'],
            order: { createdAt: 'DESC' },
        });
    }

    async cancelRequest(userId: string, requestId: string) {
        const req = await this.leaveRequestRepo.findOne({ where: { id: requestId, userId } });
        if (!req) throw new NotFoundException('Leave request not found');

        // Prevent requestees from cancelling approved leaves
        if (req.status === 'Approved') {
            throw new BadRequestException('Approved leaves cannot be cancelled by the employee. Please contact your manager or HR administrator.');
        }

        if (!['Pending', 'Pending HR'].includes(req.status)) {
            throw new BadRequestException('Only pending leave requests can be cancelled.');
        }

        const prevStatus = req.status;
        const isUnpaid = req.reason?.startsWith('[Unpaid/LOP]');
        req.status = 'Cancelled';
        await this.leaveRequestRepo.save(req);

        if (!isUnpaid) {
            await this.leaveBalanceRepo.decrement(
                { userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                'pending',
                Number(req.totalDays),
            );
        }

        const applicantUser = await this.userRepo.findOne({ where: { id: userId } });
        this.auditService.log({
            companyId: req.companyId || applicantUser?.companyId || null,
            user: applicantUser,
            category: AuditCategory.LEAVE,
            action: 'LEAVE_CANCELLED',
            entityType: 'LeaveRequest',
            entityId: req.id,
            summary: `Cancelled pending leave request (${req.totalDays}d) from ${req.startDate} to ${req.endDate}`,
            details: {
                applicant: applicantUser?.fullName,
                totalDays: req.totalDays,
                startDate: req.startDate,
                endDate: req.endDate,
                previousStatus: prevStatus,
            },
            severity: AuditSeverity.INFO,
        });

        return { message: 'Leave request cancelled successfully', status: 'Cancelled' };
    }

    async adminCancelRequest(adminUserId: string, requestId: string) {
        const req = await this.leaveRequestRepo.findOne({ where: { id: requestId } });
        if (!req) throw new NotFoundException('Leave request not found');

        if (!['Pending', 'Pending HR', 'Approved'].includes(req.status)) {
            throw new BadRequestException('Only pending or approved leave requests can be cancelled.');
        }

        const prevStatus = req.status;
        const isUnpaid = req.reason?.startsWith('[Unpaid/LOP]');
        req.status = 'Cancelled';
        await this.leaveRequestRepo.save(req);

        if (!isUnpaid) {
            if (prevStatus === 'Pending' || prevStatus === 'Pending HR') {
                await this.leaveBalanceRepo.decrement(
                    { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'pending',
                    Number(req.totalDays),
                );
            } else if (prevStatus === 'Approved') {
                await this.leaveBalanceRepo.decrement(
                    { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'consumed',
                    Number(req.totalDays),
                );
            }
        }

        const adminUser = await this.userRepo.findOne({ where: { id: adminUserId } });
        const applicantUser = await this.userRepo.findOne({ where: { id: req.userId } });
        this.auditService.log({
            companyId: req.companyId || adminUser?.companyId || null,
            user: adminUser,
            category: AuditCategory.LEAVE,
            action: 'LEAVE_CANCELLED_BY_ADMIN',
            entityType: 'LeaveRequest',
            entityId: req.id,
            summary: `Admin cancelled ${prevStatus.toLowerCase()} leave request for ${applicantUser?.fullName || 'employee'}`,
            details: {
                admin: adminUser?.fullName,
                applicant: applicantUser?.fullName,
                totalDays: req.totalDays,
                startDate: req.startDate,
                endDate: req.endDate,
                previousStatus: prevStatus,
            },
            severity: AuditSeverity.WARNING,
        });

        return { message: 'Leave request cancelled by admin successfully', status: 'Cancelled' };
    }

    async getLeaveDetail(requestId: string) {
        const req = await this.leaveRequestRepo.findOne({
            where: { id: requestId },
            relations: ['user', 'leaveType'],
        });
        if (!req) throw new NotFoundException('Leave request not found');

        let approverUser = null;
        if (req.approverId) {
            approverUser = await this.userRepo.findOne({
                where: { id: req.approverId },
                select: ['id', 'fullName', 'designation', 'role', 'department'],
            });
        }

        return {
            ...req,
            approver: approverUser,
        };
    }

    async getTeamOrAllRequests(currentUser: User) {
        if (['HR Admin', 'Super Admin', 'Management'].includes(currentUser.role)) {
            const query = this.leaveRequestRepo
                .createQueryBuilder('lr')
                .leftJoinAndSelect('lr.user', 'user')
                .leftJoinAndSelect('lr.leaveType', 'leaveType')
                .orderBy('lr.createdAt', 'DESC');

            if (currentUser.companyId) {
                query.where('user.companyId = :companyId OR lr.companyId = :companyId', { companyId: currentUser.companyId });
            }
            return query.getMany();
        }

        const query = this.leaveRequestRepo
            .createQueryBuilder('lr')
            .leftJoinAndSelect('lr.user', 'user')
            .leftJoinAndSelect('lr.leaveType', 'leaveType')
            .where(
                '(lr.approverId = :userId OR user.reportingManagerId = :userId OR CAST(user.reportingManagerIds AS text) LIKE :userIdPattern OR CAST(lr.approvalTrail AS text) LIKE :userIdPattern)',
                { userId: currentUser.id, userIdPattern: `%"${currentUser.id}"%` }
            )
            .orderBy('lr.createdAt', 'DESC');

        if (currentUser.companyId) {
            query.andWhere('(user.companyId = :companyId OR lr.companyId = :companyId)', { companyId: currentUser.companyId });
        }

        return query.getMany();
    }

    async getManagerPendingInbox(managerId: string, companyId?: string | null) {
        const query = this.leaveRequestRepo
            .createQueryBuilder('lr')
            .leftJoinAndSelect('lr.user', 'user')
            .leftJoinAndSelect('lr.leaveType', 'leaveType')
            .where('lr.approverId = :managerId AND lr.status = :status', {
                managerId,
                status: 'Pending',
            })
            .orderBy('lr.createdAt', 'ASC');

        if (companyId) {
            query.andWhere('(user.companyId = :companyId OR lr.companyId = :companyId)', {
                companyId,
            });
        }

        return query.getMany();
    }

    async adjustBalance(adminId: string, dto: any) {
        const userId = dto.userId;
        const leaveTypeId = dto.leaveTypeId;
        let adjDays = Number(dto.adjustmentDays ?? dto.days ?? 0);
        const reason = dto.reason?.trim() || 'Manual administrative balance adjustment';

        if (!userId) throw new BadRequestException('Employee userId is required');
        if (!leaveTypeId) throw new BadRequestException('LeaveTypeId is required');
        if (!adjDays || isNaN(adjDays)) throw new BadRequestException('Valid adjustment days count is required');
        if (!Number.isInteger(adjDays)) throw new BadRequestException('Only complete (full) days are allowed. Half-days or fractional days cannot be adjusted.');
        if (!dto.reason || !dto.reason.trim()) throw new BadRequestException('Reason for balance adjustment is mandatory');

        const actionStr = String(dto.action || '').toUpperCase();
        if (actionStr === 'DEBIT' || actionStr === 'DEDUCT' || actionStr === 'SUBTRACT') {
            adjDays = -Math.abs(adjDays);
        } else if (actionStr === 'CREDIT' || actionStr === 'ADD') {
            adjDays = Math.abs(adjDays);
        }

        const [user, leaveType] = await Promise.all([
            this.userRepo.findOne({ where: { id: userId } }),
            this.leaveTypeRepo.findOne({ where: { id: leaveTypeId } }),
        ]);

        if (!user) throw new NotFoundException('Employee not found');
        if (!leaveType) throw new NotFoundException('Leave type not found');

        let balance = await this.leaveBalanceRepo.findOne({
            where: { userId, leaveTypeId, year: 2026 },
        });

        if (!balance) {
            balance = this.leaveBalanceRepo.create({
                userId,
                leaveTypeId,
                year: 2026,
                allocated: leaveType.defaultQuota || 12,
                consumed: 0,
                pending: 0,
            });
        }

        const prevAllocated = Number(balance.allocated);
        balance.allocated = Number(balance.allocated) + adjDays;
        await this.leaveBalanceRepo.save(balance);

        const runningBal = Number(balance.allocated) - Number(balance.consumed);

        // Record in LeaveLedger for complete audit trail
        await this.ledgerRepo.save({
            userId,
            leaveTypeId,
            transactionType: 'HR_ADJUSTMENT',
            days: adjDays,
            runningBalance: runningBal,
            description: reason,
        });

        const adminUser = await this.userRepo.findOne({ where: { id: adminId } });

        this.auditService.log({
            companyId: user.companyId || adminUser?.companyId,
            user: adminUser,
            category: AuditCategory.LEAVE,
            action: 'BALANCE_ADJUSTED',
            entityType: 'LeaveBalance',
            entityId: balance.id,
            summary: `Balance adjustment: ${adjDays > 0 ? '+' : ''}${adjDays} days ${leaveType.name} (${adjDays > 0 ? 'CREDIT' : 'DEBIT'}) for ${user.fullName}`,
            details: {
                targetEmployee: user.fullName,
                employeeId: user.id,
                leaveType: leaveType.name,
                leaveTypeCode: leaveType.code,
                deltaDays: adjDays,
                action: adjDays > 0 ? 'CREDIT' : 'DEBIT',
                reason,
                previousAllocated: prevAllocated,
                newAllocated: balance.allocated,
            },
            severity: adjDays < 0 ? AuditSeverity.WARNING : AuditSeverity.INFO,
        });

        return {
            message: `Leave balance adjusted successfully: ${adjDays > 0 ? '+' : ''}${adjDays} days (${adjDays > 0 ? 'CREDIT' : 'DEBIT'})`,
            userId,
            employeeName: user.fullName,
            leaveTypeName: leaveType.name,
            adjustmentDays: adjDays,
            action: adjDays > 0 ? 'CREDIT' : 'DEBIT',
            previousAllocated: prevAllocated,
            newAllocatedTotal: balance.allocated,
            newAvailableBalance: runningBal,
            reason,
        };
    }

    async bulkAdjustBalance(
        adminId: string,
        payload: {
            csvText?: string;
            records?: { employee: string; leaveType: string; action?: string; days: number; reason: string }[];
            defaultReason?: string;
        },
        file?: Express.Multer.File,
    ) {
        let csvContent = payload.csvText || '';
        if (file && file.buffer) {
            csvContent = file.buffer.toString('utf-8');
        }

        let parsedRecords: { employee: string; leaveType: string; action?: string; days: number; reason: string }[] = [];

        if (Array.isArray(payload.records) && payload.records.length > 0) {
            parsedRecords = payload.records;
        } else if (csvContent && csvContent.trim()) {
            const lines = csvContent.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
            if (lines.length > 0) {
                const firstLine = lines[0].toLowerCase();
                const hasHeader =
                    firstLine.includes('employee') ||
                    firstLine.includes('leave') ||
                    firstLine.includes('days') ||
                    firstLine.includes('reason');
                const dataLines = hasHeader ? lines.slice(1) : lines;

                for (let i = 0; i < dataLines.length; i++) {
                    const rawLine = dataLines[i];
                    const cols = rawLine.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(c => c.replace(/^"|"$/g, '').trim());
                    if (cols.length >= 3) {
                        let employee = cols[0];
                        let leaveType = cols[1];
                        let action = 'CREDIT';
                        let days = 0;
                        let reason = payload.defaultReason || 'Bulk file balance adjustment';

                        if (cols.length >= 5) {
                            action = cols[2].toUpperCase();
                            days = parseFloat(cols[3]);
                            reason = cols.slice(4).join(', ') || reason;
                        } else if (cols.length === 4) {
                            if (isNaN(parseFloat(cols[2]))) {
                                action = cols[2].toUpperCase();
                                days = parseFloat(cols[3]);
                            } else {
                                days = parseFloat(cols[2]);
                                action = days >= 0 ? 'CREDIT' : 'DEBIT';
                                reason = cols[3] || reason;
                            }
                        } else if (cols.length === 3) {
                            days = parseFloat(cols[2]);
                            action = days >= 0 ? 'CREDIT' : 'DEBIT';
                        }

                        parsedRecords.push({ employee, leaveType, action, days, reason });
                    }
                }
            }
        }

        if (parsedRecords.length === 0) {
            throw new BadRequestException('No valid records found in the uploaded file or payload. Please provide at least one row with columns: employee, leave_type, action, days, reason.');
        }

        const [allUsers, allLeaveTypes] = await Promise.all([
            this.userRepo.find(),
            this.leaveTypeRepo.find(),
        ]);

        const successes: any[] = [];
        const errors: any[] = [];

        for (let i = 0; i < parsedRecords.length; i++) {
            const rec = parsedRecords[i];
            const rowNum = i + 1;

            if (!rec.employee) {
                errors.push({ row: rowNum, employee: '(empty)', error: 'Missing employee identifier' });
                continue;
            }

            const empClean = rec.employee.trim().toLowerCase();
            const targetUser = allUsers.find(
                u =>
                    u.id.toLowerCase() === empClean ||
                    (u.email && u.email.toLowerCase() === empClean) ||
                    (u.employeeCode && u.employeeCode.toLowerCase() === empClean) ||
                    (u.fullName && u.fullName.toLowerCase() === empClean)
            );

            if (!targetUser) {
                errors.push({ row: rowNum, employee: rec.employee, error: `Employee '${rec.employee}' not found in directory` });
                continue;
            }

            if (!rec.leaveType) {
                errors.push({ row: rowNum, employee: targetUser.fullName, error: 'Missing leave type identifier' });
                continue;
            }

            const ltClean = rec.leaveType.trim().toLowerCase();
            const targetLeaveType = allLeaveTypes.find(
                lt =>
                    lt.id.toLowerCase() === ltClean ||
                    (lt.code && lt.code.toLowerCase() === ltClean) ||
                    (lt.name && lt.name.toLowerCase() === ltClean)
            );

            if (!targetLeaveType) {
                errors.push({ row: rowNum, employee: targetUser.fullName, error: `Leave type '${rec.leaveType}' not found` });
                continue;
            }

            let rawDays = Number(rec.days);
            if (isNaN(rawDays) || rawDays === 0) {
                errors.push({ row: rowNum, employee: targetUser.fullName, error: `Invalid days value '${rec.days}'` });
                continue;
            }

            const actionStr = String(rec.action || '').toUpperCase();
            let signedDays = rawDays;
            if (actionStr === 'DEBIT' || actionStr === 'DEDUCT' || actionStr === 'SUBTRACT') {
                signedDays = -Math.abs(rawDays);
            } else if (actionStr === 'CREDIT' || actionStr === 'ADD') {
                signedDays = Math.abs(rawDays);
            }

            const reasonStr = rec.reason?.trim() || payload.defaultReason || 'Bulk balance adjustment';

            let balance = await this.leaveBalanceRepo.findOne({
                where: { userId: targetUser.id, leaveTypeId: targetLeaveType.id, year: 2026 },
            });

            if (!balance) {
                balance = this.leaveBalanceRepo.create({
                    userId: targetUser.id,
                    leaveTypeId: targetLeaveType.id,
                    year: 2026,
                    allocated: targetLeaveType.defaultQuota || 12,
                    consumed: 0,
                    pending: 0,
                });
            }

            const prevAlloc = Number(balance.allocated);
            balance.allocated = Number(balance.allocated) + signedDays;
            await this.leaveBalanceRepo.save(balance);

            const runningBal = Number(balance.allocated) - Number(balance.consumed);

            await this.ledgerRepo.save({
                userId: targetUser.id,
                leaveTypeId: targetLeaveType.id,
                transactionType: 'HR_ADJUSTMENT',
                days: signedDays,
                runningBalance: runningBal,
                description: reasonStr,
            });

            successes.push({
                row: rowNum,
                employee: targetUser.fullName,
                email: targetUser.email,
                employeeCode: targetUser.employeeCode,
                leaveType: targetLeaveType.name,
                leaveTypeCode: targetLeaveType.code,
                action: signedDays > 0 ? 'CREDIT' : 'DEBIT',
                adjustmentDays: signedDays,
                previousAllocated: prevAlloc,
                newAllocated: balance.allocated,
                newAvailable: runningBal,
                reason: reasonStr,
            });
        }

        return {
            message: `Processed ${parsedRecords.length} row(s): ${successes.length} adjusted successfully, ${errors.length} failed.`,
            total: parsedRecords.length,
            successCount: successes.length,
            errorCount: errors.length,
            successes,
            errors,
        };
    }

    async adminApplyLeave(adminId: string, dto: AdminApplyLeaveDto) {
        const user = await this.userRepo.findOne({ where: { id: dto.userId } });
        if (!user) throw new NotFoundException('Target user not found');

        const leaveRequest = this.leaveRequestRepo.create({
            userId: dto.userId,
            leaveTypeId: dto.leaveTypeId,
            startDate: dto.startDate,
            endDate: dto.endDate,
            totalDays: dto.totalDays,
            sessionType: dto.sessionType,
            reason: `[Admin Added] ${dto.reason}`,
            status: 'Approved',
            approverId: adminId,
            isEscalated: false,
            companyId: user.companyId || null,
        });

        const saved = await this.leaveRequestRepo.save(leaveRequest);

        let balance = await this.leaveBalanceRepo.findOne({
            where: { userId: dto.userId, leaveTypeId: dto.leaveTypeId, year: 2026 },
        });
        if (balance) {
            balance.consumed = Number(balance.consumed) + dto.totalDays;
            await this.leaveBalanceRepo.save(balance);
        }

        return {
            message: 'Leave successfully created and approved by Admin',
            requestId: saved.id,
        };
    }

    @Cron(CronExpression.EVERY_HOUR)
    async handleLeaveEscalations() {
        const threshold = new Date();
        threshold.setHours(threshold.getHours() - 48);

        const pendingRequests = await this.leaveRequestRepo.find({
            where: {
                status: 'Pending',
                isEscalated: false,
            },
        });

        for (const req of pendingRequests) {
            if (req.createdAt < threshold) {
                req.isEscalated = true;
                await this.leaveRequestRepo.save(req);
                console.log(`⚠️ Leave request ${req.id} automatically escalated to HR due to 48-hour manager timeout.`);
            }
        }
    }

    async getEscalatedRequests(currentUser?: User) {
        const query = this.leaveRequestRepo
            .createQueryBuilder('lr')
            .leftJoinAndSelect('lr.user', 'user')
            .leftJoinAndSelect('lr.leaveType', 'leaveType')
            .where('lr.status = :status AND lr.isEscalated = :isEscalated', {
                status: 'Pending',
                isEscalated: true,
            })
            .orderBy('lr.createdAt', 'ASC');

        if (currentUser?.companyId) {
            query.andWhere('(user.companyId = :companyId OR lr.companyId = :companyId)', {
                companyId: currentUser.companyId,
            });
        }

        return query.getMany();
    }
    async getHRPendingInbox(currentUser?: User) {
        const query = this.leaveRequestRepo
            .createQueryBuilder('lr')
            .leftJoinAndSelect('lr.user', 'user')
            .leftJoinAndSelect('lr.leaveType', 'leaveType')
            .where('(lr.status = :statusHr OR (lr.status = :statusPending AND lr.approverId IS NULL))', {
                statusHr: 'Pending HR',
                statusPending: 'Pending',
            })
            .orderBy('lr.createdAt', 'ASC');

        if (currentUser?.companyId) {
            query.andWhere('(user.companyId = :companyId OR lr.companyId = :companyId)', {
                companyId: currentUser.companyId,
            });
        }

        return query.getMany();
    }

    async hrReviewRequest(hrId: string, requestId: string, action: 'Approved' | 'Rejected', comments?: string) {
        const req = await this.leaveRequestRepo.findOne({ where: { id: requestId }, relations: ['user', 'leaveType'] });
        if (!req) throw new NotFoundException('Leave request not found');

        const hrUser = await this.userRepo.findOne({ where: { id: hrId } });
        if (hrUser?.companyId) {
            const reqCompanyId = req.companyId || req.user?.companyId;
            if (reqCompanyId && reqCompanyId !== hrUser.companyId) {
                throw new BadRequestException('You do not have permission to review leave requests from another company.');
            }
        }

        if (!['Pending HR', 'Pending'].includes(req.status)) {
            throw new BadRequestException('This request is not pending HR review.');
        }

        const isUnpaid = req.reason.startsWith('[Unpaid/LOP]');

        if (action === 'Approved') {
            req.status = 'Approved';
            await this.leaveRequestRepo.save(req);

            // Reconcile attendance: clear any 'isAbsent' records for these dates
            await this.reconcileAttendanceForApprovedLeave(req);

            // If it was a paid leave, move days from 'pending' to 'consumed'
            if (!isUnpaid) {
                await this.leaveBalanceRepo.decrement(
                    { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'pending',
                    Number(req.totalDays),
                );
                await this.leaveBalanceRepo.increment(
                    { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'consumed',
                    Number(req.totalDays),
                );
            }
        } else {
            req.status = 'Rejected';
            await this.leaveRequestRepo.save(req);

            // Return pending balance if paid
            if (!isUnpaid) {
                await this.leaveBalanceRepo.decrement(
                    { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'pending',
                    Number(req.totalDays),
                );
            }
        }

        this.notificationsService.createNotification({
            userId: req.userId,
            actorId: hrId,
            type: 'LEAVE_DECIDED',
            title: 'Leave ' + action + ' by HR',
            body: 'Your leave request for ' + req.startDate + ' was ' + action.toLowerCase() + ' by HR Admin.',
            targetScreen: 'LeaveDetail',
            targetParams: { leaveId: req.id },
        }).catch(() => { });

        this.auditService.log({
            companyId: req.companyId || hrUser?.companyId || null,
            user: hrUser,
            category: AuditCategory.LEAVE,
            action: action === 'Approved' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
            entityType: 'LeaveRequest',
            entityId: req.id,
            summary: `HR ${action} leave request (${req.totalDays}d ${req.leaveType?.name || 'Leave'}) for ${req.user?.fullName || 'Employee'}`,
            details: {
                applicant: req.user?.fullName,
                leaveType: req.leaveType?.name,
                totalDays: req.totalDays,
                startDate: req.startDate,
                endDate: req.endDate,
                action,
                comments,
            },
            severity: action === 'Rejected' ? AuditSeverity.WARNING : AuditSeverity.INFO,
        });

        return {
            message: `Leave request ${action.toLowerCase()} by HR successfully`,
            requestId: req.id,
            status: req.status,
        };
    }

    async hrBulkReviewRequests(hrId: string, requestIds: string[], action: 'Approved' | 'Rejected', comments?: string) {
        if (!Array.isArray(requestIds) || requestIds.length === 0) {
            throw new BadRequestException('No leave request IDs provided for bulk review');
        }

        const results = [];
        for (const id of requestIds) {
            try {
                const res = await this.hrReviewRequest(hrId, id, action, comments);
                results.push({ id, success: true, ...res });
            } catch (err: any) {
                results.push({ id, success: false, error: err.message || 'Failed' });
            }
        }

        const successCount = results.filter(r => r.success).length;
        const failureCount = results.filter(r => !r.success).length;

        return {
            message: `${successCount} leave request(s) ${action.toLowerCase()} by HR successfully${failureCount > 0 ? `, ${failureCount} failed` : ''}`,
            successCount,
            failureCount,
            results,
        };
    }
    async managerReviewRequest(
        managerId: string,
        requestId: string,
        action: 'Approved' | 'Allowed' | 'Rejected' | 'Returned',
        comments?: string,
    ) {
        const req = await this.leaveRequestRepo.findOne({
            where: { id: requestId },
            relations: ['user', 'leaveType'],
        });
        if (!req) throw new NotFoundException('Leave request not found');

        const reviewer = await this.userRepo.findOne({ where: { id: managerId } });
        if (!reviewer) throw new NotFoundException('Reviewer not found');

        if (!['Pending', 'Pending HR'].includes(req.status)) {
            throw new BadRequestException(`This request is not pending review (current status: ${req.status}).`);
        }

        const isGlobalAdmin = [UserRole.SUPER_ADMIN, UserRole.HR_ADMIN].includes(reviewer.role);
        if (!isGlobalAdmin && req.approverId !== managerId) {
            throw new ForbiddenException('You are not authorized to review this leave request at this stage.');
        }

        const isUnpaid = req.isUnpaid || (req.reason && req.reason.startsWith('[Unpaid/LOP]'));
        const days = Number(req.totalDays);
        const trail = Array.isArray(req.approvalTrail) ? req.approvalTrail : [];

        if (action === 'Approved' || action === 'Allowed') {
            const applicant = req.user;
            const rmList = Array.isArray(applicant?.reportingManagerIds) && applicant.reportingManagerIds.length > 0
                ? applicant.reportingManagerIds
                : (applicant?.reportingManagerId ? [applicant.reportingManagerId] : []);

            const currentLevel = req.currentApprovalLevel || 1;
            const totalLevels = req.totalApprovalLevels || rmList.length || 1;

            if (currentLevel < totalLevels && rmList.length > currentLevel) {
                // Advance to next RM level
                const nextLevel = currentLevel + 1;
                const nextApproverId = rmList[nextLevel - 1];
                const nextApprover = await this.userRepo.findOne({ where: { id: nextApproverId } });

                trail.push({
                    level: currentLevel,
                    approverId: reviewer.id,
                    approverName: reviewer.fullName,
                    action: 'Allowed',
                    remarks: comments || `Allowed at Level ${currentLevel} by ${reviewer.fullName}`,
                    timestamp: new Date().toISOString(),
                });

                req.approvalTrail = trail;
                req.currentApprovalLevel = nextLevel;
                req.approverId = nextApproverId;
                req.status = 'Pending';
                await this.leaveRequestRepo.save(req);

                // Notify next RM
                if (nextApproverId) {
                    this.notificationsService.createNotification({
                        userId: nextApproverId,
                        actorId: managerId,
                        type: 'NEW_LEAVE_REQUEST',
                        title: `Leave Review Required (Level ${nextLevel} of ${totalLevels}): ${applicant.fullName}`,
                        body: `Allowed by Level ${currentLevel} (${reviewer.fullName}). Now awaiting your Level ${nextLevel} review.`,
                        targetScreen: 'LeaveDetail',
                        targetParams: { leaveId: req.id, mode: 'review' },
                    }).catch(() => { });
                }

                // Notify applicant
                this.notificationsService.createNotification({
                    userId: req.userId,
                    actorId: managerId,
                    type: 'LEAVE_DECIDED',
                    title: `Leave Allowed at Level ${currentLevel}`,
                    body: `Your leave request has been allowed by ${reviewer.fullName} and moved to Level ${nextLevel} (${nextApprover?.fullName || 'Next RM'}).`,
                    targetScreen: 'LeaveDetail',
                    targetParams: { leaveId: req.id },
                }).catch(() => { });

                this.auditService.log({
                    companyId: req.companyId || reviewer.companyId || null,
                    user: reviewer,
                    category: AuditCategory.LEAVE,
                    action: 'LEAVE_ALLOWED',
                    entityType: 'LeaveRequest',
                    entityId: req.id,
                    summary: `Allowed leave request at Level ${currentLevel} for ${applicant?.fullName || 'Employee'} (forwarded to Level ${nextLevel})`,
                    details: { applicant: applicant?.fullName, leaveType: req.leaveType?.name, currentLevel, nextLevel, comments },
                    severity: AuditSeverity.INFO,
                });

                return {
                    message: `Leave request allowed by ${reviewer.fullName} and forwarded to Level ${nextLevel} reviewer`,
                    requestId: req.id,
                    status: req.status,
                    currentApprovalLevel: nextLevel,
                    totalApprovalLevels: totalLevels,
                    approverId: nextApproverId,
                    approvalTrail: req.approvalTrail,
                };
            } else {
                // Final level reached -> Fully Approved
                trail.push({
                    level: currentLevel,
                    approverId: reviewer.id,
                    approverName: reviewer.fullName,
                    action: 'Approved',
                    remarks: comments || `Final approval granted by ${reviewer.fullName}`,
                    timestamp: new Date().toISOString(),
                });

                req.approvalTrail = trail;
                req.status = 'Approved';
                await this.leaveRequestRepo.save(req);

                // Reconcile attendance: clear any 'isAbsent' records for these dates
                await this.reconcileAttendanceForApprovedLeave(req);

                // Deduct from pending and add to consumed
                if (!isUnpaid) {
                    await this.leaveBalanceRepo.decrement(
                        { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                        'pending',
                        days,
                    );
                    await this.leaveBalanceRepo.increment(
                        { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                        'consumed',
                        days,
                    );
                }

                // Notify applicant
                this.notificationsService.createNotification({
                    userId: req.userId,
                    actorId: managerId,
                    type: 'LEAVE_DECIDED',
                    title: 'Leave Request Approved',
                    body: `Your leave request for ${req.startDate} to ${req.endDate} has received final approval.`,
                    targetScreen: 'LeaveDetail',
                    targetParams: { leaveId: req.id },
                }).catch(() => { });

                this.auditService.log({
                    companyId: req.companyId || reviewer.companyId || null,
                    user: reviewer,
                    category: AuditCategory.LEAVE,
                    action: 'LEAVE_APPROVED',
                    entityType: 'LeaveRequest',
                    entityId: req.id,
                    summary: `Final approval granted for ${req.totalDays}d ${req.leaveType?.name || 'Leave'} (${req.startDate} to ${req.endDate}) for ${req.user?.fullName || 'Employee'}`,
                    details: { applicant: req.user?.fullName, leaveType: req.leaveType?.name, totalDays: req.totalDays, startDate: req.startDate, endDate: req.endDate, comments },
                    severity: AuditSeverity.INFO,
                });

                return {
                    message: 'Leave request fully approved',
                    requestId: req.id,
                    status: 'Approved',
                    currentApprovalLevel: req.currentApprovalLevel,
                    totalApprovalLevels: req.totalApprovalLevels,
                    approvalTrail: req.approvalTrail,
                };
            }
        } else if (action === 'Returned') {
            trail.push({
                level: req.currentApprovalLevel || 1,
                approverId: reviewer.id,
                approverName: reviewer.fullName,
                action: 'Returned',
                remarks: comments || 'Returned for review',
                timestamp: new Date().toISOString(),
            });

            req.approvalTrail = trail;
            req.status = 'Returned';
            req.returnRemarks = comments || 'Returned for review';
            if (comments) {
                req.reason = `[Returned by ${reviewer.fullName}: ${comments}] ${req.reason}`;
            }
            await this.leaveRequestRepo.save(req);

            // Release held pending balance back to employee
            if (!isUnpaid) {
                await this.leaveBalanceRepo.decrement(
                    { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'pending',
                    days,
                );
            }

            this.notificationsService.createNotification({
                userId: req.userId,
                actorId: managerId,
                type: 'LEAVE_RETURNED',
                title: 'Leave Request Sent Back for Clarification',
                body: `Returned by ${reviewer.fullName}: ${comments || 'Please revise and resubmit.'}`,
                targetScreen: 'EditLeaveRequest',
                targetParams: { leaveId: req.id },
            }).catch(() => { });

            this.auditService.log({
                companyId: req.companyId || reviewer.companyId || null,
                user: reviewer,
                category: AuditCategory.LEAVE,
                action: 'LEAVE_RETURNED',
                entityType: 'LeaveRequest',
                entityId: req.id,
                summary: `Returned leave request for ${req.totalDays}d ${req.leaveType?.name || 'Leave'} to employee for clarification`,
                details: { applicant: req.user?.fullName, leaveType: req.leaveType?.name, comments },
                severity: AuditSeverity.INFO,
            });

            return {
                message: `Leave request returned to employee for review by ${reviewer.fullName}`,
                requestId: req.id,
                status: 'Returned',
                approvalTrail: req.approvalTrail,
            };
        } else {
            // Rejected
            trail.push({
                level: req.currentApprovalLevel || 1,
                approverId: reviewer.id,
                approverName: reviewer.fullName,
                action: 'Rejected',
                remarks: comments || 'Rejected',
                timestamp: new Date().toISOString(),
            });

            req.approvalTrail = trail;
            req.status = 'Rejected';
            await this.leaveRequestRepo.save(req);

            // Release held pending balance
            if (!isUnpaid) {
                await this.leaveBalanceRepo.decrement(
                    { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'pending',
                    days,
                );
            }

            this.notificationsService.createNotification({
                userId: req.userId,
                actorId: managerId,
                type: 'LEAVE_DECIDED',
                title: 'Leave Request Rejected',
                body: `Your leave request was rejected by ${reviewer.fullName}.`,
                targetScreen: 'LeaveDetail',
                targetParams: { leaveId: req.id },
            }).catch(() => { });

            this.auditService.log({
                companyId: req.companyId || reviewer.companyId || null,
                user: reviewer,
                category: AuditCategory.LEAVE,
                action: 'LEAVE_REJECTED',
                entityType: 'LeaveRequest',
                entityId: req.id,
                summary: `Rejected leave request for ${req.totalDays}d ${req.leaveType?.name || 'Leave'} for ${req.user?.fullName || 'Employee'}`,
                details: { applicant: req.user?.fullName, leaveType: req.leaveType?.name, reason: comments || 'Rejected by manager' },
                severity: AuditSeverity.WARNING,
            });

            return {
                message: `Leave request rejected by ${reviewer.fullName}`,
                requestId: req.id,
                status: 'Rejected',
                approvalTrail: req.approvalTrail,
            };
        }
    }

    async managerBulkReviewRequests(
        managerId: string,
        requestIds: string[],
        action: 'Approved' | 'Allowed' | 'Rejected' | 'Returned',
        comments?: string,
    ) {
        if (!Array.isArray(requestIds) || requestIds.length === 0) {
            throw new BadRequestException('No leave request IDs provided for bulk review');
        }

        const results = [];
        for (const id of requestIds) {
            try {
                const res = await this.managerReviewRequest(managerId, id, action, comments);
                results.push({ id, success: true, ...res });
            } catch (err: any) {
                results.push({ id, success: false, error: err.message || 'Failed' });
            }
        }

        const successCount = results.filter(r => r.success).length;
        const failureCount = results.filter(r => !r.success).length;

        return {
            message: `${successCount} leave request(s) processed successfully${failureCount > 0 ? `, ${failureCount} failed` : ''}`,
            successCount,
            failureCount,
            results,
        };
    }

    async returnRequest(approverId: string, requestId: string, comments: string) {
        return this.managerReviewRequest(approverId, requestId, 'Returned', comments);
    }
    async editAndResubmit(
        userId: string,
        requestId: string,
        dto: ApplyLeaveDto,
    ) {
        const req = await this.leaveRequestRepo.findOne({
            where: {
                id: requestId,
                userId,
            },
        });

        if (!req) {
            throw new NotFoundException('Leave request not found');
        }

        if (req.status !== 'Returned') {
            throw new BadRequestException(
                'Only returned requests can be edited and resubmitted.',
            );
        }

        // Validate the edited details.
        if (dto.startDate > dto.endDate) {
            throw new BadRequestException(
                'Start date cannot be after the end date.',
            );
        }

        if (!Number.isFinite(dto.totalDays) || dto.totalDays <= 0) {
            throw new BadRequestException(
                'Total leave days must be greater than zero.',
            );
        }

        const leaveType = await this.leaveTypeRepo.findOne({
            where: { id: dto.leaveTypeId },
        });

        if (!leaveType) {
            throw new NotFoundException('Leave type not found');
        }

        const isUnpaid = dto.isUnpaid === true;
        const leaveYear = Number(dto.startDate.slice(0, 4));

        // Validate the balance using the NEW leave type and NEW duration.
        if (!isUnpaid) {
            const balances = await this.getBalances(userId);

            const balance = balances.find(
                (b) => b.leaveTypeCode === leaveType.code,
            );

            if (!balance || Number(balance.available) < dto.totalDays) {
                throw new BadRequestException(
                    `Insufficient ${leaveType.name} balance available.`,
                );
            }
        }

        // Validate attachment requirements again after editing.
        if (
            leaveType.requiresAttachment &&
            dto.totalDays > 2 &&
            !dto.attachmentUrl &&
            !req.attachmentUrl
        ) {
            throw new BadRequestException(
                'An attachment is required for this leave request.',
            );
        }

        // Update the existing request rather than creating a new one.
        req.leaveTypeId = leaveType.id;
        req.startDate = dto.startDate;
        req.endDate = dto.endDate;
        req.totalDays = dto.totalDays;
        req.sessionType = dto.sessionType;
        req.reason = dto.reason.trim();
        req.attachmentUrl = dto.attachmentUrl ?? req.attachmentUrl;
        req.isUnpaid = isUnpaid;
        req.returnRemarks = null;

        // Reset to Level 1 and primary RM
        const applicant = await this.userRepo.findOne({ where: { id: userId } });
        const rmList = Array.isArray(applicant?.reportingManagerIds) && applicant.reportingManagerIds.length > 0
            ? applicant.reportingManagerIds
            : (applicant?.reportingManagerId ? [applicant.reportingManagerId] : []);

        const trail = Array.isArray(req.approvalTrail) ? req.approvalTrail : [];
        trail.push({
            level: 0,
            approverId: userId,
            approverName: applicant?.fullName || 'Employee',
            action: 'Resubmitted',
            remarks: dto.reason.trim(),
            timestamp: new Date().toISOString(),
        });

        req.approvalTrail = trail;
        req.currentApprovalLevel = 1;
        req.totalApprovalLevels = rmList.length || 1;
        req.approverId = rmList.length > 0 ? rmList[0] : null;
        req.status = rmList.length > 0 ? 'Pending' : 'Pending HR';

        await this.leaveRequestRepo.save(req);

        // Re-lock the UPDATED amount only for paid leave.
        if (!isUnpaid) {
            await this.leaveBalanceRepo.increment(
                {
                    userId,
                    leaveTypeId: leaveType.id,
                    year: leaveYear,
                },
                'pending',
                dto.totalDays,
            );
        }

        return {
            message: 'Leave request successfully updated and resubmitted for approval',
            requestId: req.id,
            status: req.status,
            approverId: req.approverId,
        };
    }
    async requestCompOff(userId: string, dto: { workedDate: string; days: number; reason: string }) {
        const workedDateObj = new Date(dto.workedDate);
        const today = new Date();
        const diffDays = Math.floor((today.getTime() - workedDateObj.getTime()) / (1000 * 3600 * 24));

        if (diffDays < 0 || diffDays > 30) {
            throw new BadRequestException('Comp-off can only be requested for weekly offs or holidays worked within the last 30 days.');
        }

        const compOffRepo = this.leaveRequestRepo.manager.getRepository(CompOffRequest);
        const compOffReq = compOffRepo.create({
            userId,
            workedDate: dto.workedDate,
            days: dto.days,
            reason: dto.reason,
            status: 'Pending',
        });

        const saved = await compOffRepo.save(compOffReq);
        return {
            message: 'Comp-off request submitted successfully for approval',
            requestId: saved.id,
        };
    }

    async reviewCompOff(approverId: string, requestId: string, action: 'Approved' | 'Rejected') {
        const compOffRepo = this.leaveRequestRepo.manager.getRepository(CompOffRequest);
        const req = await compOffRepo.findOne({ where: { id: requestId }, relations: ['user'] });
        if (!req) throw new NotFoundException('Comp-off request not found');

        if (req.status !== 'Pending') {
            throw new BadRequestException('This comp-off request has already been processed.');
        }

        req.status = action;
        await compOffRepo.save(req);

        if (action === 'Approved') {
            const expiry = new Date();
            expiry.setDate(expiry.getDate() + 60);
            req.expiryDate = expiry.toISOString().split('T')[0];
            await compOffRepo.save(req);

            let compLeaveType = await this.leaveTypeRepo.findOne({ where: { code: 'COMP' } });
            if (!compLeaveType) {
                compLeaveType = await this.leaveTypeRepo.save({ code: 'COMP', name: 'Comp-Off', defaultQuota: 0, requiresAttachment: false });
            }

            let balance = await this.leaveBalanceRepo.findOne({
                where: { userId: req.userId, leaveTypeId: compLeaveType.id, year: 2026 },
            });

            if (!balance) {
                balance = this.leaveBalanceRepo.create({
                    userId: req.userId,
                    leaveTypeId: compLeaveType.id,
                    year: 2026,
                    allocated: 0,
                    consumed: 0,
                    pending: 0,
                });
            }

            balance.allocated = Number(balance.allocated) + Number(req.days);
            await this.leaveBalanceRepo.save(balance);
        }

        return {
            message: `Comp-off request ${action.toLowerCase()} successfully`,
            requestId: req.id,
            status: req.status,
        };
    }
    async getEmployeeLedger(userId: string, leaveTypeId?: string) {
        const ledgerRepo = this.leaveRequestRepo.manager.getRepository(LeaveLedger);
        const query = ledgerRepo.createQueryBuilder('ledger')
            .leftJoinAndSelect('ledger.leaveType', 'leaveType')
            .where('ledger.userId = :userId', { userId })
            .orderBy('ledger.createdAt', 'DESC');

        if (leaveTypeId) {
            query.andWhere('ledger.leaveTypeId = :leaveTypeId', { leaveTypeId });
        }

        return await query.getMany();
    }
    async getPendingRequests(user: User) {
        const query = this.leaveRequestRepo.createQueryBuilder('req')
            .leftJoinAndSelect('req.leaveType', 'leaveType')
            .leftJoinAndSelect('req.user', 'user')
            .where('req.status IN (:...statuses)', { statuses: ['Pending', 'Pending HR', 'Returned'] });

        if (user?.companyId) {
            query.andWhere('(user.companyId = :companyId OR req.companyId = :companyId)', {
                companyId: user.companyId,
            });
        }

        const canViewAll = userHasPermission(user, 'leave.view_all') || ['HR Admin', 'Super Admin', 'Management'].includes(user.role);
        const canViewTeam = userHasPermission(user, 'leave.view_team') || ['Reporting Manager', 'Project Manager'].includes(user.role);
        if (!canViewAll && (user.role === 'Employee' || !canViewTeam)) {
            query.andWhere(
                '(req.userId = :userId OR req.approverId = :userId OR user.reportingManagerId = :userId OR CAST(user.reportingManagerIds AS text) LIKE :userIdPattern)',
                { userId: user.id, userIdPattern: `%"${user.id}"%` }
            );
        }

        return await query.getMany();
    }

    async getCompanyLeavePolicy(user: User) {
        let policy: CompanyLeavePolicy | null = null;
        if (user.companyId) {
            policy = await this.policyRepo.findOne({
                where: { companyId: user.companyId },
                order: { updatedAt: 'DESC' },
            });
        }
        if (!policy) {
            policy = await this.policyRepo.findOne({
                where: { companyId: IsNull() },
                order: { updatedAt: 'DESC' },
            });
        }

        if (!policy) {
            return {
                id: 'default-policy',
                companyId: user.companyId || null,
                title: 'Company Leave Policy & Guidelines 2026',
                version: 'v1.0 (Standard)',
                effectiveDate: '2026-01-01',
                content: DEFAULT_LEAVE_POLICY_TEXT,
                documentUrl: null,
                fileName: null,
                updatedById: null,
                updatedByName: 'System Default',
                updatedAt: new Date().toISOString(),
                isDefault: true,
            };
        }

        return policy;
    }

    async saveCompanyLeavePolicy(actor: User, dto: SaveLeavePolicyDto) {
        if (!isSuperAdminUser(actor)) {
            throw new ForbiddenException('Only Super Admin is authorized to edit or update the company leave policy.');
        }

        let policy: CompanyLeavePolicy | null = null;
        if (actor.companyId) {
            policy = await this.policyRepo.findOne({ where: { companyId: actor.companyId } });
        } else {
            policy = await this.policyRepo.findOne({ where: { companyId: IsNull() } });
        }

        if (!policy) {
            policy = this.policyRepo.create({
                companyId: actor.companyId || null,
                title: dto.title?.trim() || 'Company Leave Policy',
                version: dto.version?.trim() || 'v1.0',
                effectiveDate: dto.effectiveDate || new Date().toISOString().split('T')[0],
                content: dto.content,
                documentUrl: dto.documentUrl || null,
                fileName: dto.fileName || null,
                updatedById: actor.id,
                updatedByName: actor.fullName,
            });
        } else {
            if (dto.title) policy.title = dto.title.trim();
            if (dto.version) policy.version = dto.version.trim();
            if (dto.effectiveDate) policy.effectiveDate = dto.effectiveDate;
            policy.content = dto.content;
            if (dto.documentUrl !== undefined) policy.documentUrl = dto.documentUrl;
            if (dto.fileName !== undefined) policy.fileName = dto.fileName;
            policy.updatedById = actor.id;
            policy.updatedByName = actor.fullName;
        }

        const saved = await this.policyRepo.save(policy);
        return {
            message: 'Leave policy updated and published successfully',
            policy: saved,
        };
    }

    async parseLeavePolicyPdf(actor: User, file: Express.Multer.File) {
        if (!isSuperAdminUser(actor)) {
            throw new ForbiddenException('Only Super Admin is authorized to upload and parse leave policy documents.');
        }
        if (!file) {
            throw new BadRequestException('No PDF file uploaded');
        }

        try {
            const dataBuffer = file.buffer || (file.path ? fs.readFileSync(file.path) : null);
            if (!dataBuffer) {
                throw new BadRequestException('PDF file content could not be read');
            }
            let rawText = '';
            let totalPages = 1;

            if (pdf && pdf.PDFParse) {
                const parser = new pdf.PDFParse({ data: dataBuffer });
                await parser.load();
                const res = await parser.getText();
                rawText = (res && res.text) ? res.text : '';
                totalPages = res?.total || 1;
                if (typeof parser.destroy === 'function') {
                    await parser.destroy();
                }
            } else if (typeof pdf === 'function') {
                const pdfData = await pdf(dataBuffer);
                rawText = pdfData?.text || '';
                totalPages = pdfData?.numpages || 1;
            }

            const cleanedText = rawText
                .replace(/\r\n/g, '\n')
                .replace(/\n{3,}/g, '\n\n')
                .trim();

            const documentUrl = await saveLocalPhoto(file, 'policies');

            return {
                message: 'PDF document scraped successfully',
                text: cleanedText,
                documentUrl,
                fileName: file.originalname,
                numPages: totalPages,
            };
        } catch (err: any) {
            throw new BadRequestException('Failed to scrape data from PDF: ' + (err.message || 'Corrupt or unsupported PDF file'));
        }
    }
}

const DEFAULT_LEAVE_POLICY_TEXT = `# Company Leave Policy & Guidelines

## 1. Objective & Scope
This policy outlines leave entitlements, application rules, and approval workflows for all employees. The annual leave calendar cycle operates from January 1 to December 31.

## 2. Leave Categories & Annual Quotas
- **Casual Leave (CL): 12 Days/Year**
  Intended for personal exigencies, family obligations, and unforeseen events. Can be availed up to 3 consecutive days with at least 24 hours prior manager notice.
- **Sick Leave (SL): 10 Days/Year**
  Intended for personal illness or medical appointments. A recognized medical practitioner certificate is mandatory for sick leave exceeding 2 continuous days.
- **Earned / Privilege Leave (EL): 15 Days/Year**
  Accrued monthly for planned vacations and extended rest. Advance application of at least 7 days is required.
- **Compensatory Off (Comp-Off):**
  Granted when an employee works on a recognized weekend off or public holiday with manager pre-approval. Valid for 60 calendar days from the date of work.
- **Loss of Pay (LOP / Unpaid Leave):**
  Applicable when available paid leave balance is exhausted or upon employee request.

## 3. Approval Workflow Hierarchy
1. **Reporting Manager (RM1):** First-line review. The manager may Allow (forwarding to next level), Return for employee revision, or Reject.
2. **Sequential Escalation (RM2 / RM3):** If multiple reporting managers are configured, the request sequences through RM1 → RM2 → RM3.
3. **Final Approval:** Upon completion of manager reviews (or direct HR review if no managers assigned), the request is formally Approved.
4. **Super Admin Exemption:** Super Admin leave requests require no approval and are auto-approved instantly.

## 4. Multi-Tenant SLA & 48-Hour Escalation
Approvers are expected to act on leave requests within 48 hours of submission. Unactioned requests automatically escalate to the Company HR/Admin dashboard for review.

## 5. Sandwich Rule & Weekend Offs
Holidays or designated weekly offs falling between two leave days are treated in accordance with company labor compliance standards.

## 6. Return & Resubmission
If an approver returns a leave request for clarification, the employee may adjust dates, reasons, or attachments and resubmit without losing their hold queue.`;
