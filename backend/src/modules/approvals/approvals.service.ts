// backend/src/modules/approvals/approvals.service.ts
import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { LeaveBalance } from '../leave/entities/leave-balance.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { ReviewLeaveDto, ApprovalAction } from './dto/review-leave.dto';

@Injectable()
export class ApprovalsService {
    constructor(
        @InjectRepository(LeaveRequest) private leaveRequestRepo: Repository<LeaveRequest>,
        @InjectRepository(LeaveBalance) private leaveBalanceRepo: Repository<LeaveBalance>,
        @InjectRepository(User) private userRepo: Repository<User>,
    ) { }

    async getPendingInbox(currentUser: User) {
        // HR Admins and Super Admins can see all pending requests; Managers see requests assigned to them
        const isGlobalAdmin = ['HR Admin', 'Super Admin'].includes(currentUser.role);

        const whereClause = isGlobalAdmin
            ? { status: 'Pending' }
            : { approverId: currentUser.id, status: 'Pending' };

        return this.leaveRequestRepo.find({
            where: whereClause,
            relations: ['user', 'leaveType'],
            order: { createdAt: 'ASC' },
        });
    }

    async reviewLeaveRequest(currentUser: User, requestId: string, dto: ReviewLeaveDto) {
        const request = await this.leaveRequestRepo.findOne({
            where: { id: requestId },
            relations: ['user', 'leaveType'],
        });

        if (!request) {
            throw new NotFoundException('Leave request not found');
        }

        if (request.status !== 'Pending') {
            throw new BadRequestException(`This leave request has already been ${request.status.toLowerCase()}.`);
        }

        const isGlobalAdmin = ['HR Admin', 'Super Admin'].includes(currentUser.role);
        if (!isGlobalAdmin && request.approverId !== currentUser.id) {
            throw new ForbiddenException('You are not authorized to review this leave request.');
        }

        // Find employee balance ledger
        const balance = await this.leaveBalanceRepo.findOne({
            where: { userId: request.userId, leaveTypeId: request.leaveTypeId, year: 2026 },
        });

        if (!balance) {
            throw new NotFoundException('Leave balance ledger not found for employee');
        }

        // Process Action
        if (dto.action === ApprovalAction.APPROVED) {
            request.status = 'Approved';

            // Move days from pending to consumed
            balance.pending = Math.max(0, Number(balance.pending) - Number(request.totalDays));
            balance.consumed = Number(balance.consumed) + Number(request.totalDays);
        } else {
            request.status = 'Rejected';

            // Release pending days back to available balance
            balance.pending = Math.max(0, Number(balance.pending) - Number(request.totalDays));
        }

        await this.leaveBalanceRepo.save(balance);
        await this.leaveRequestRepo.save(request);

        return {
            message: `Leave request successfully ${request.status.toLowerCase()}`,
            requestId: request.id,
            status: request.status,
        };
    }
}