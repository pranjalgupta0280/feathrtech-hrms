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

@Injectable()
export class LeaveService implements OnModuleInit {
    constructor(
        @InjectRepository(LeaveType) private leaveTypeRepo: Repository<LeaveType>,
        @InjectRepository(LeaveBalance) private leaveBalanceRepo: Repository<LeaveBalance>,
        @InjectRepository(LeaveRequest) private leaveRequestRepo: Repository<LeaveRequest>,
        @InjectRepository(User) private userRepo: Repository<User>,
        private readonly notificationsService: NotificationsService,
    ) { }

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

        const employees = users.map((u) => {
            const userQuotas = userBalanceMap[u.id] || {};
            return {
                id: u.id,
                name: u.fullName,
                employeeCode: u.employeeCode,
                department: u.department,
                designation: u.designation,
                quotas: userQuotas,
            };
        });

        return {
            leaveTypes,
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

                const lt = await this.leaveTypeRepo.findOne({
                    where: [{ id: key }, { code: key.toUpperCase() }],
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

                    const lt = await this.leaveTypeRepo.findOne({
                        where: [{ id: key }, { code: key.toUpperCase() }],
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

            approvalWorkflow:
                dto.approvalWorkflow ?? 'RM; HR if more than 5 days',

            effectiveFrom: dto.effectiveFrom ?? '2027-01-01',

            isActive: true,
        });

        // 6. Save in PostgreSQL
        const savedLeaveType = await this.leaveTypeRepo.save(leaveType);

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

        const isDirectToHr = [
            UserRole.REPORTING_MANAGER,
            UserRole.PROJECT_MANAGER,
            UserRole.MANAGEMENT,
        ].includes(user.role) || !user.reportingManagerId;

        const leaveRequest = this.leaveRequestRepo.create({
            userId,
            leaveTypeId: leaveType.id,
            startDate: dto.startDate,
            endDate: dto.endDate,
            totalDays: dto.totalDays,
            sessionType: dto.sessionType,
            // Optionally tag the reason if unpaid
            reason: isUnpaid ? `[Unpaid/LOP] ${dto.reason}` : dto.reason,
            status: isDirectToHr ? 'Pending HR' : 'Pending',
            approverId: isDirectToHr ? null : user.reportingManagerId,
            attachmentUrl: dto.attachmentUrl || null,
            isEscalated: false,
            companyId: user.companyId || null,
        });

        const savedRequest = await this.leaveRequestRepo.save(leaveRequest);

        // Targeted Notification (Table 14)
        if (leaveRequest.approverId) {
            this.notificationsService.createNotification({
                userId: leaveRequest.approverId,
                actorId: userId,
                type: 'NEW_LEAVE_REQUEST',
                title: 'New Leave Request: ' + user.fullName,
                body: leaveType.name + ' (' + dto.totalDays + 'd) submitted for your review.',
                targetScreen: 'LeaveDetail',
                targetParams: { leaveId: savedRequest.id, mode: 'review' },
            }).catch(() => { });
        } else if (isDirectToHr) {
            this.userRepo.find({ where: { role: UserRole.HR_ADMIN, isActive: true } }).then((hrs) => {
                for (const hr of hrs) {
                    this.notificationsService.createNotification({
                        userId: hr.id,
                        actorId: userId,
                        type: 'NEW_LEAVE_REQUEST',
                        title: `Direct HR Approval: ${user.fullName} (${user.role})`,
                        body: `${leaveType.name} (${dto.totalDays}d) submitted directly to HR for approval (no middle review).`,
                        targetScreen: 'AdminDashboard',
                        targetParams: { tab: 'approvals' },
                    }).catch(() => { });
                }
            }).catch(() => { });
        }

        // ONLY increment pending balance if it is NOT an unpaid request
        if (!isUnpaid) {
            await this.leaveBalanceRepo.increment(
                { userId, leaveTypeId: leaveType.id, year: 2026 },
                'pending',
                dto.totalDays,
            );
        }

        return {
            message: isDirectToHr
                ? 'Leave application submitted directly to HR for approval (no middle review state)'
                : (isUnpaid ? 'Unpaid leave application submitted successfully' : 'Leave application submitted successfully'),
            requestId: savedRequest.id,
            approverId: isDirectToHr ? null : user.reportingManagerId,
            isUnpaid,
            status: isDirectToHr ? 'Pending HR' : 'Pending',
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
                    { userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'pending',
                    Number(req.totalDays),
                );
            } else if (prevStatus === 'Approved') {
                await this.leaveBalanceRepo.decrement(
                    { userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'consumed',
                    Number(req.totalDays),
                );
            }
        }

        return { message: 'Leave request cancelled successfully', status: 'Cancelled' };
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

        const directReports = await this.userRepo.find({
            where: { reportingManagerId: currentUser.id },
            select: ['id'],
        });

        const reportIds = directReports.map((r) => r.id);
        if (reportIds.length === 0) return [];

        return this.leaveRequestRepo.find({
            where: reportIds.map((id) => ({ userId: id })),
            relations: ['user', 'leaveType'],
            order: { createdAt: 'DESC' },
        });
    }

    async getManagerPendingInbox(managerId: string) {
        const directReports = await this.userRepo.find({
            where: { reportingManagerId: managerId },
            select: ['id'],
        });

        const reportIds = directReports.map((r) => r.id);
        if (reportIds.length === 0) return [];

        return this.leaveRequestRepo.find({
            where: reportIds.map((id) => ({ userId: id, status: 'Pending' })),
            relations: ['user', 'leaveType'],
            order: { createdAt: 'ASC' },
        });
    }

    async adjustBalance(adminId: string, dto: AdjustBalanceDto) {
        let balance = await this.leaveBalanceRepo.findOne({
            where: { userId: dto.userId, leaveTypeId: dto.leaveTypeId, year: 2026 },
        });

        if (!balance) {
            balance = this.leaveBalanceRepo.create({
                userId: dto.userId,
                leaveTypeId: dto.leaveTypeId,
                year: 2026,
                allocated: 12,
                consumed: 0,
                pending: 0,
            });
        }

        balance.allocated = Number(balance.allocated) + dto.adjustmentDays;
        await this.leaveBalanceRepo.save(balance);

        return {
            message: 'Leave balance adjusted successfully',
            userId: dto.userId,
            newAllocatedTotal: balance.allocated,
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

    async getEscalatedRequests() {
        return this.leaveRequestRepo.find({
            where: { status: 'Pending', isEscalated: true },
            relations: ['user', 'leaveType'],
            order: { createdAt: 'ASC' },
        });
    }
    async getHRPendingInbox() {
        return this.leaveRequestRepo.find({
            where: [
                { status: 'Pending HR' },
                { status: 'Pending', approverId: IsNull() },
            ],
            relations: ['user', 'leaveType'],
            order: { createdAt: 'ASC' },
        });
    }

    async hrReviewRequest(hrId: string, requestId: string, action: 'Approved' | 'Rejected', comments?: string) {
        const req = await this.leaveRequestRepo.findOne({ where: { id: requestId }, relations: ['user', 'leaveType'] });
        if (!req) throw new NotFoundException('Leave request not found');

        if (!['Pending HR', 'Pending'].includes(req.status)) {
            throw new BadRequestException('This request is not pending HR review.');
        }

        const isUnpaid = req.reason.startsWith('[Unpaid/LOP]');

        if (action === 'Approved') {
            req.status = 'Approved';
            await this.leaveRequestRepo.save(req);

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
    async managerReviewRequest(managerId: string, requestId: string, action: 'Approved' | 'Rejected', comments?: string) {
        const req = await this.leaveRequestRepo.findOne({ where: { id: requestId }, relations: ['user'] });
        if (!req) throw new NotFoundException('Leave request not found');

        const isApplicantDirectToHr = [
            UserRole.REPORTING_MANAGER,
            UserRole.PROJECT_MANAGER,
            UserRole.MANAGEMENT,
        ].includes(req.user?.role) || !req.user?.reportingManagerId;

        if (isApplicantDirectToHr) {
            throw new BadRequestException('This leave request is from a manager/approver and goes directly to HR for approval. Middle manager review is not applicable.');
        }

        if (req.status !== 'Pending') {
            throw new BadRequestException('This request is not pending manager review.');
        }

        const isUnpaid = req.reason.startsWith('[Unpaid/LOP]');

        if (action === 'Approved') {
            // Forward to second-layer HR approval inbox instead of fully approving
            req.status = 'Pending HR';
            await this.leaveRequestRepo.save(req);
        } else {
            req.status = 'Rejected';
            await this.leaveRequestRepo.save(req);

            // Return pending balance if it was a paid leave
            if (!isUnpaid) {
                await this.leaveBalanceRepo.decrement(
                    { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                    'pending',
                    Number(req.totalDays),
                );
            }
        }

        return {
            message: action === 'Approved'
                ? 'Leave request approved by manager and forwarded to HR for final review'
                : 'Leave request rejected by manager successfully',
            requestId: req.id,
            status: req.status,
        };
    }

    async managerBulkReviewRequests(managerId: string, requestIds: string[], action: 'Approved' | 'Rejected', comments?: string) {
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
            message: `${successCount} leave request(s) ${action.toLowerCase()} successfully${failureCount > 0 ? `, ${failureCount} failed` : ''}`,
            successCount,
            failureCount,
            results,
        };
    }
    async returnRequest(approverId: string, requestId: string, comments: string) {
        const req = await this.leaveRequestRepo.findOne({ where: { id: requestId } });
        if (!req) throw new NotFoundException('Leave request not found');

        if (!['Pending', 'Pending HR'].includes(req.status)) {
            throw new BadRequestException('Only pending leave requests can be returned for clarification.');
        }

        if (!comments || comments.trim() === '') {
            throw new BadRequestException('A comment/reason is mandatory when returning a request.');
        }

        const isUnpaid = req.reason.startsWith('[Unpaid/LOP]');

        // Update status to Returned and append comment
        req.status = 'Returned';
        req.reason = `[Returned by Approver: ${comments}] ${req.reason}`;
        await this.leaveRequestRepo.save(req);

        this.notificationsService.createNotification({
            userId: req.userId,
            actorId: approverId,
            type: 'LEAVE_RETURNED',
            title: 'Leave Request Sent Back',
            body: `Your leave request has been sent back for clarification: ${comments}`,
            targetScreen: 'EditLeaveRequest',
            targetParams: {
                leaveId: req.id,
            },
        }).catch((error) => {
            console.error('Failed to notify employee about returned leave:', error);
        });

        // Release the held pending balance back to the employee while they edit/resubmit
        if (!isUnpaid) {
            await this.leaveBalanceRepo.decrement(
                { userId: req.userId, leaveTypeId: req.leaveTypeId, year: 2026 },
                'pending',
                Number(req.totalDays),
            );
        }

        return {
            message: 'Leave request returned to employee for clarification successfully',
            requestId: req.id,
            status: req.status,
        };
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

        // Send it back to the approval inbox.
        req.status = 'Pending';

        // Keep the existing approverId so it returns to the same approver.
        // Do not create a second LeaveRequest.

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
            .where('req.status IN (:...statuses)', { statuses: ['Pending', 'Pending HR', 'Returned'] });

            const canViewAll = userHasPermission(user, 'leave.view_all') || ['HR Admin', 'Super Admin', 'Management'].includes(user.role);
            const canViewTeam = userHasPermission(user, 'leave.view_team') || ['Reporting Manager', 'Project Manager'].includes(user.role);
            if (!canViewAll && (user.role === 'Employee' || !canViewTeam)) {
                query.andWhere('req.userId = :userId', { userId: user.id });
            }

            return await query.getMany();
        }
    }