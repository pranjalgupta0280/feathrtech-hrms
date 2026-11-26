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
                ApprovalAction.ALLOWED,
                ApprovalAction.REJECTED,
                ApprovalAction.RETURNED,
            ].includes(action)
        ) {
            throw new BadRequestException('Invalid approval action.');
        }

        const trail = Array.isArray(request.approvalTrail) ? request.approvalTrail : [];
        const applicant = request.user || (await this.userRepo.findOne({ where: { id: request.userId } }));
        const rmList = Array.isArray(applicant?.reportingManagerIds) && applicant.reportingManagerIds.length > 0
            ? applicant.reportingManagerIds
            : (applicant?.reportingManagerId ? [applicant.reportingManagerId] : []);

        const currentLevel = request.currentApprovalLevel || 1;
        const totalLevels = request.totalApprovalLevels || rmList.length || 1;
        const isUnpaid = request.isUnpaid || (request.reason && request.reason.startsWith('[Unpaid/LOP]'));
        const days = Number(request.totalDays);

        if (action === ApprovalAction.APPROVED || action === ApprovalAction.ALLOWED) {
            if (currentLevel < totalLevels && rmList.length > currentLevel) {
                // Intermediate level approval -> Advance to next RM
                const nextLevel = currentLevel + 1;
                const nextApproverId = rmList[nextLevel - 1];

                trail.push({
                    level: currentLevel,
                    approverId: currentUser.id,
                    approverName: currentUser.fullName,
                    action: 'Allowed',
                    remarks: dto.comments || `Allowed at Level ${currentLevel} by ${currentUser.fullName}`,
                    timestamp: new Date().toISOString(),
                });

                request.approvalTrail = trail;
                request.currentApprovalLevel = nextLevel;
                request.approverId = nextApproverId;
                request.status = 'Pending';
                await this.leaveRequestRepo.save(request);

                return {
                    message: `Leave request allowed by ${currentUser.fullName} and forwarded to Level ${nextLevel} reviewer`,
                    requestId: request.id,
                    status: request.status,
                    currentApprovalLevel: nextLevel,
                    totalApprovalLevels: totalLevels,
                    approverId: nextApproverId,
                    approvalTrail: request.approvalTrail,
                };
            } else {
                // Final level approval!
                trail.push({
                    level: currentLevel,
                    approverId: currentUser.id,
                    approverName: currentUser.fullName,
                    action: 'Approved',
                    remarks: dto.comments || `Final approval granted by ${currentUser.fullName}`,
                    timestamp: new Date().toISOString(),
                });

                request.approvalTrail = trail;
                request.status = 'Approved';

                if (!isUnpaid) {
                    const leaveYear = Number(request.startDate.slice(0, 4));
                    const balance = await this.leaveBalanceRepo.findOne({
                        where: {
                            userId: request.userId,
                            leaveTypeId: request.leaveTypeId,
                            year: leaveYear,
                        },
                    });

                    if (balance) {
                        const pending = Number(balance.pending);
                        balance.pending = Math.max(0, pending - days);
                        balance.consumed = Number(balance.consumed) + days;
                        await this.leaveBalanceRepo.save(balance);
                    }
                }

                await this.leaveRequestRepo.save(request);

                return {
                    message: 'Leave request fully approved',
                    requestId: request.id,
                    status: 'Approved',
                    currentApprovalLevel: request.currentApprovalLevel,
                    totalApprovalLevels: request.totalApprovalLevels,
                    approvalTrail: request.approvalTrail,
                };
            }
        } else if (action === ApprovalAction.RETURNED) {
            trail.push({
                level: currentLevel,
                approverId: currentUser.id,
                approverName: currentUser.fullName,
                action: 'Returned',
                remarks: dto.remarks?.trim() || dto.comments?.trim() || 'Returned for review',
                timestamp: new Date().toISOString(),
            });

            request.approvalTrail = trail;
            request.status = 'Returned';
            request.returnRemarks = dto.remarks?.trim() || dto.comments?.trim() || 'Returned for review';

            if (!isUnpaid) {
                const leaveYear = Number(request.startDate.slice(0, 4));
                const balance = await this.leaveBalanceRepo.findOne({
                    where: {
                        userId: request.userId,
                        leaveTypeId: request.leaveTypeId,
                        year: leaveYear,
                    },
                });

                if (balance) {
                    const pending = Number(balance.pending);
                    balance.pending = Math.max(0, pending - days);
                    await this.leaveBalanceRepo.save(balance);
                }
            }

            await this.leaveRequestRepo.save(request);

            return {
                message: `Leave request returned to employee for review by ${currentUser.fullName}`,
                requestId: request.id,
                status: 'Returned',
                returnRemarks: request.returnRemarks,
                approvalTrail: request.approvalTrail,
            };
        } else {
            // Rejected
            trail.push({
                level: currentLevel,
                approverId: currentUser.id,
                approverName: currentUser.fullName,
                action: 'Rejected',
                remarks: dto.comments || 'Rejected',
                timestamp: new Date().toISOString(),
            });

            request.approvalTrail = trail;
            request.status = 'Rejected';

            if (!isUnpaid) {
                const leaveYear = Number(request.startDate.slice(0, 4));
                const balance = await this.leaveBalanceRepo.findOne({
                    where: {
                        userId: request.userId,
                        leaveTypeId: request.leaveTypeId,
                        year: leaveYear,
                    },
                });

                if (balance) {
                    const pending = Number(balance.pending);
                    balance.pending = Math.max(0, pending - days);
                    await this.leaveBalanceRepo.save(balance);
                }
            }

            await this.leaveRequestRepo.save(request);

            return {
                message: `Leave request rejected by ${currentUser.fullName}`,
                requestId: request.id,
                status: 'Rejected',
                approvalTrail: request.approvalTrail,
            };
        }
    }
}