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
            ? [{ status: 'Pending' }, { status: 'Pending HR' }]
            : { approverId: currentUser.id, status: 'Pending' };

        return this.leaveRequestRepo.find({
            where: whereClause,
            relations: ['user', 'leaveType'],
            order: { createdAt: 'ASC' },
        });
    }

    async reviewLeaveRequest(
        currentUser: User,
        requestId: string,
        dto: ReviewLeaveDto,
    ) {
        const request = await this.leaveRequestRepo.findOne({
            where: { id: requestId },
            relations: ['user', 'leaveType'],
        });

        if (!request) {
            throw new NotFoundException('Leave request not found');
        }

        if (!['Pending', 'Pending HR'].includes(request.status)) {
            throw new BadRequestException(
                `This leave request has already been ${request.status.toLowerCase()}.`,
            );
        }

        const isGlobalAdmin = ['HR Admin', 'Super Admin'].includes(
            currentUser.role,
        );

        if (!isGlobalAdmin && request.approverId !== currentUser.id) {
            throw new ForbiddenException(
                'You are not authorized to review this leave request.',
            );
        }

        const action = dto.action;

        if (
            ![
                ApprovalAction.APPROVED,
                ApprovalAction.REJECTED,
                ApprovalAction.RETURNED,
            ].includes(action)
        ) {
            throw new BadRequestException('Invalid approval action.');
        }

        // Paid leave has a pending balance reservation.
        // Unpaid/LOP leave does not.
        if (!request.isUnpaid) {
            const leaveYear = Number(request.startDate.slice(0, 4));

            const balance = await this.leaveBalanceRepo.findOne({
                where: {
                    userId: request.userId,
                    leaveTypeId: request.leaveTypeId,
                    year: leaveYear,
                },
            });

            if (!balance) {
                throw new NotFoundException(
                    'Leave balance ledger not found for employee',
                );
            }

            const pending = Number(balance.pending);
            const days = Number(request.totalDays);

            if (pending < days) {
                throw new BadRequestException(
                    'The pending leave balance is inconsistent. Please contact HR.',
                );
            }

            // Every final approval action releases the pending reservation.
            balance.pending = pending - days;

            if (action === ApprovalAction.APPROVED) {
                balance.consumed =
                    Number(balance.consumed) + days;
            }

            await this.leaveBalanceRepo.save(balance);
        }

        if (action === ApprovalAction.APPROVED) {
            request.status = 'Approved';
        } else if (action === ApprovalAction.REJECTED) {
            request.status = 'Rejected';
        } else {
            request.status = 'Returned';
            request.returnRemarks = dto.remarks?.trim() ?? null;
        }

        await this.leaveRequestRepo.save(request);

        return {
            message: `Leave request successfully ${request.status.toLowerCase()}`,
            requestId: request.id,
            status: request.status,
            returnRemarks: request.returnRemarks,
        };
    }
}