
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { User } from '../auth-rbac/entities/user.entity';

@Injectable()
export class CalendarService {
    constructor(
        @InjectRepository(LeaveRequest) private leaveRequestRepo: Repository<LeaveRequest>,
        @InjectRepository(User) private userRepo: Repository<User>,
    ) { }

    async getTeamLeaveCalendar(currentUser: User, startDate: string, endDate: string, department?: string, status?: string) {
        // 1. Determine which user IDs are visible based on role & filters
        let targetUserIds: string[] = [];

        const isHrOrAdmin = ['HR Admin', 'Super Admin', 'Management'].includes(currentUser.role);
        const isManager = ['Reporting Manager', 'Project Manager'].includes(currentUser.role);

        if (isHrOrAdmin) {
            const userQuery = department ? { department, isActive: true } : { isActive: true };
            const users = await this.userRepo.find({ where: userQuery, select: ['id'] });
            targetUserIds = users.map(u => u.id);
        } else if (isManager) {
            // Reporting Manager sees direct reports + self
            const directReports = await this.userRepo.find({
                where: [{ reportingManagerId: currentUser.id, isActive: true }, { id: currentUser.id, isActive: true }],
                select: ['id'],
            });
            targetUserIds = directReports.map(u => u.id);
        } else {
            // Employee sees peers in same team/manager + self
            const peers = await this.userRepo.find({
                where: currentUser.reportingManagerId
                    ? [{ reportingManagerId: currentUser.reportingManagerId, isActive: true }, { id: currentUser.id, isActive: true }]
                    : [{ department: currentUser.department, isActive: true }, { id: currentUser.id, isActive: true }],
                select: ['id'],
            });
            targetUserIds = peers.map(u => u.id);
        }

        if (targetUserIds.length === 0) return [];

        // 2. Fetch leave requests within the date range for these users
        const queryBuilder = this.leaveRequestRepo.createQueryBuilder('leave')
            .leftJoinAndSelect('leave.user', 'user')
            .leftJoinAndSelect('leave.leaveType', 'leaveType')
            .where('leave.userId IN (:...targetUserIds)', { targetUserIds })
            .andWhere('leave.startDate <= :endDate', { endDate })
            .andWhere('leave.endDate >= :startDate', { startDate });

        if (status) {
            queryBuilder.andWhere('leave.status = :status', { status });
        } else {
            // Default: Show Approved, Pending, and Pending HR leaves on the calendar
            queryBuilder.andWhere('leave.status IN (:...statuses)', { statuses: ['Approved', 'Pending', 'Pending HR'] });
        }

        const leaveRequests = await queryBuilder.getMany();

        // 3. Format into structured list with full employee metadata
        return leaveRequests.map(leave => ({
            id: leave.id,
            userId: leave.user?.id,
            employeeName: leave.user?.fullName || 'Employee',
            employeeCode: leave.user?.employeeCode,
            department: leave.user?.department,
            designation: leave.user?.designation,
            leaveTypeCode: leave.leaveType?.code,
            leaveTypeName: leave.leaveType?.name,
            startDate: leave.startDate,
            endDate: leave.endDate,
            totalDays: leave.totalDays,
            sessionType: leave.sessionType, // 'Full Day', 'First Half', 'Second Half'
            status: leave.status, // 'Approved', 'Pending', 'Pending HR'
            reason: leave.reason,
        }));
    }
}