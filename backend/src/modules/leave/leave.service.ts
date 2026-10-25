// backend/src/modules/leave/leave.service.ts
import { Injectable, BadRequestException, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeaveType } from './entities/leave-type.entity';
import { LeaveBalance } from './entities/leave-balance.entity';
import { LeaveRequest } from './entities/leave-request.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { ApplyLeaveDto } from './dto/apply-leave.dto';
import { AdjustBalanceDto, AdminApplyLeaveDto } from '../leave/dto/amin-leave.dto';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class LeaveService implements OnModuleInit {
    constructor(
        @InjectRepository(LeaveType) private leaveTypeRepo: Repository<LeaveType>,
        @InjectRepository(LeaveBalance) private leaveBalanceRepo: Repository<LeaveBalance>,
        @InjectRepository(LeaveRequest) private leaveRequestRepo: Repository<LeaveRequest>,
        @InjectRepository(User) private userRepo: Repository<User>,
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

    async getBalances(userId: string) {
        const leaveTypes = await this.leaveTypeRepo.find({ where: { isActive: true } });
        let balances = await this.leaveBalanceRepo.find({ where: { userId, year: 2026 }, relations: ['leaveType'] });

        if (balances.length === 0) {
            const newBalances = leaveTypes.map((lt) =>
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

        return balances.map((b) => ({
            id: b.id,
            leaveTypeCode: b.leaveType.code,
            leaveTypeName: b.leaveType.name,
            allocated: Number(b.allocated),
            consumed: Number(b.consumed),
            pending: Number(b.pending),
            available: Number(b.allocated) - Number(b.consumed) - Number(b.pending),
        }));
    }

    async applyLeave(userId: string, dto: ApplyLeaveDto) {
        const user = await this.userRepo.findOne({ where: { id: userId } });
        if (!user) throw new NotFoundException('User not found');

        const leaveType = await this.leaveTypeRepo.findOne({ where: { id: dto.leaveTypeId } });
        if (!leaveType) throw new NotFoundException('Leave type not found');

        if (leaveType.requiresAttachment && dto.totalDays > 2 && !dto.attachmentUrl) {
            throw new BadRequestException('Medical certificate attachment is mandatory for sick leaves exceeding 2 days.');
        }

        const balances = await this.getBalances(userId);
        const balance = balances.find((b) => b.leaveTypeCode === leaveType.code);
        if (!balance || balance.available < dto.totalDays) {
            throw new BadRequestException(`Insufficient ${leaveType.name} balance available.`);
        }

        const leaveRequest = this.leaveRequestRepo.create({
            userId,
            leaveTypeId: leaveType.id,
            startDate: dto.startDate,
            endDate: dto.endDate,
            totalDays: dto.totalDays,
            sessionType: dto.sessionType,
            reason: dto.reason,
            status: 'Pending',
            approverId: user.reportingManagerId,
            attachmentUrl: dto.attachmentUrl || null,
            isEscalated: false,
        });

        const savedRequest = await this.leaveRequestRepo.save(leaveRequest);

        await this.leaveBalanceRepo.increment(
            { userId, leaveTypeId: leaveType.id, year: 2026 },
            'pending',
            dto.totalDays,
        );

        return {
            message: 'Leave application submitted successfully',
            requestId: savedRequest.id,
            approverId: user.reportingManagerId,
            status: 'Pending',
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

        if (req.status !== 'Pending') {
            throw new BadRequestException('Only pending leave requests can be cancelled.');
        }

        req.status = 'Cancelled';
        await this.leaveRequestRepo.save(req);

        await this.leaveBalanceRepo.decrement(
            { userId, leaveTypeId: req.leaveTypeId, year: 2026 },
            'pending',
            Number(req.totalDays),
        );

        return { message: 'Leave request cancelled successfully' };
    }

    async getTeamOrAllRequests(currentUser: User) {
        if (['HR Admin', 'Super Admin'].includes(currentUser.role)) {
            return this.leaveRequestRepo.find({
                relations: ['user', 'leaveType'],
                order: { createdAt: 'DESC' },
            });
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
}