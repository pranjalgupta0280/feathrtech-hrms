import { Injectable, OnModuleInit, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from './entities/notification.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { UserRole } from '../../common/constants/roles.enum';

export interface CreateNotificationDto {
    userId: string;
    actorId?: string;
    type: string;
    title: string;
    body: string;
    targetScreen: string;
    targetParams?: Record<string, any>;
}

@Injectable()
export class NotificationsService implements OnModuleInit {
    constructor(
        @InjectRepository(Notification)
        private readonly notificationRepo: Repository<Notification>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
    ) {}

    async onModuleInit() {
        // Seed role-isolated initial notifications for testing if none exist
        const count = await this.notificationRepo.count();
        if (count === 0) {
            await this.seedInitialNotifications();
        }
    }

    private async seedInitialNotifications() {
        const users = await this.userRepo.find({ where: { isActive: true } });
        if (users.length === 0) return;

        const notificationsToSave: Notification[] = [];

        for (const user of users) {
            if (user.role === UserRole.EMPLOYEE) {
                // Table 14: Employee receives Task Assigned, Leave Decided, Time Log Reminder, Holiday
                notificationsToSave.push(
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'TASK_ASSIGNED',
                        title: 'Task Assigned: Fix login timeout on portal',
                        body: 'You were assigned to Client Portal Revamp deliverable. Due today.',
                        targetScreen: 'TaskDetail',
                        targetParams: { taskId: 'task-1' },
                        isRead: false,
                        createdAt: new Date(Date.now() - 15 * 60 * 1000), // 15 mins ago
                    }),
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'TIME_LOG_REMINDER',
                        title: 'Time Log Reminder',
                        body: 'Please log your task hours for today before the weekly lock.',
                        targetScreen: 'Timesheet',
                        targetParams: {},
                        isRead: false,
                        createdAt: new Date(Date.now() - 2 * 3600 * 1000), // 2 hrs ago
                    }),
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'UPCOMING_HOLIDAY',
                        title: 'Upcoming Holiday: Christmas Day',
                        body: 'Official company off scheduled for Friday, 25 Dec 2026.',
                        targetScreen: 'CompanyCalendar',
                        targetParams: {},
                        isRead: false,
                        createdAt: new Date(Date.now() - 24 * 3600 * 1000), // 1 day ago
                    }),
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'LEAVE_DECIDED',
                        title: 'Leave Approved',
                        body: 'Your Earned Leave request (2 days) has been approved by your manager.',
                        targetScreen: 'LeaveDetail',
                        targetParams: {},
                        isRead: true,
                        readAt: new Date(Date.now() - 48 * 3600 * 1000),
                        createdAt: new Date(Date.now() - 50 * 3600 * 1000),
                    }),
                );
            } else if (user.role === UserRole.REPORTING_MANAGER) {
                // Table 14: Approver receives New Leave Request, Task Blocked, Weekly Team Summary
                notificationsToSave.push(
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'NEW_LEAVE_REQUEST',
                        title: 'New Leave Request: Aarav Mehta',
                        body: 'Earned Leave (3 days: 12-14 Nov) submitted and awaiting your sign-off.',
                        targetScreen: 'LeaveDetail',
                        targetParams: { mode: 'review' },
                        isRead: false,
                        createdAt: new Date(Date.now() - 30 * 60 * 1000),
                    }),
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'TASK_BLOCKED',
                        title: 'Task Blocked: Payment Gateway Integration',
                        body: 'Task PRJ014-27 marked Blocked by assignee due to API credentials dependency.',
                        targetScreen: 'TaskDetail',
                        targetParams: {},
                        isRead: false,
                        createdAt: new Date(Date.now() - 3 * 3600 * 1000),
                    }),
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'WEEKLY_TEAM_SUMMARY',
                        title: 'Monday Team Summary Ready',
                        body: 'Weekly monitoring report: 6 overdue tasks and 2 upcoming team leaves.',
                        targetScreen: 'TeamMonitoring',
                        targetParams: {},
                        isRead: false,
                        createdAt: new Date(Date.now() - 10 * 3600 * 1000),
                    }),
                );
            } else if (user.role === UserRole.HR_ADMIN || user.role === UserRole.SUPER_ADMIN) {
                // Table 14: HR Admin receives Escalated Approvals, Admin Jobs, Balance Adjustment alerts
                notificationsToSave.push(
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'APPROVAL_ESCALATED',
                        title: 'Approval Escalated (>48h Overdue)',
                        body: 'Leave request from Delivery team remained unapproved for 48h. Awaiting HR sign-off.',
                        targetScreen: 'AdminDashboard',
                        targetParams: { tab: 'escalations' },
                        isRead: false,
                        createdAt: new Date(Date.now() - 45 * 60 * 1000),
                    }),
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'ADMIN_JOB_FINISHED',
                        title: 'Admin Job Finished',
                        body: 'Quarterly leave accrual computation job completed with 0 errors.',
                        targetScreen: 'AdminDashboard',
                        targetParams: { tab: 'tools' },
                        isRead: false,
                        createdAt: new Date(Date.now() - 5 * 3600 * 1000),
                    }),
                    this.notificationRepo.create({
                        userId: user.id,
                        type: 'UNAPPROVED_ABSENCE',
                        title: 'Attendance Anomaly Flagged',
                        body: 'Employee logged 0h on working day without approved leave request.',
                        targetScreen: 'AdminDashboard',
                        targetParams: { tab: 'records' },
                        isRead: true,
                        readAt: new Date(Date.now() - 12 * 3600 * 1000),
                        createdAt: new Date(Date.now() - 20 * 3600 * 1000),
                    }),
                );
            }
        }

        if (notificationsToSave.length > 0) {
            await this.notificationRepo.save(notificationsToSave);
            console.log(`✅ Seeded ${notificationsToSave.length} role-isolated notifications`);
        }
    }

    // Get notifications for current user only (strictly isolated)
    async getUserNotifications(userId: string) {
        return this.notificationRepo.find({
            where: { userId },
            order: { createdAt: 'DESC' },
            take: 50,
        });
    }

    // Get real-time unread count
    async getUnreadCount(userId: string): Promise<number> {
        return this.notificationRepo.count({
            where: {
                userId,
                isRead: false,
            },
        });
    }

    // Mark single notification as read
    async markAsRead(userId: string, notificationId: string) {
        const notification = await this.notificationRepo.findOne({
            where: { id: notificationId, userId },
        });

        if (!notification) {
            throw new NotFoundException('Notification not found or access denied');
        }

        if (!notification.isRead) {
            notification.isRead = true;
            notification.readAt = new Date();
            await this.notificationRepo.save(notification);
        }

        return {
            message: 'Notification marked as read',
            notification,
        };
    }

    // Mark all notifications for current user as read
    async markAllAsRead(userId: string) {
        await this.notificationRepo
            .createQueryBuilder()
            .update(Notification)
            .set({ isRead: true, readAt: new Date() })
            .where('user_id = :userId AND is_read = false', { userId })
            .execute();

        return { message: 'All notifications marked as read' };
    }

    // Dispatch a targeted notification (Strictly routes to recipient userId)
    async createNotification(dto: CreateNotificationDto) {
        const notif = this.notificationRepo.create({
            userId: dto.userId,
            actorId: dto.actorId || null,
            type: dto.type,
            title: dto.title,
            body: dto.body,
            targetScreen: dto.targetScreen,
            targetParams: dto.targetParams || null,
            isRead: false,
        });

        return this.notificationRepo.save(notif);
    }
}

