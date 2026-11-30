import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

@Entity('notification_settings')
export class NotificationSetting {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    // --- 1. Tasks & Deliverables ---
    @Column({ name: 'notify_task_assigned', type: 'boolean', default: true })
    notifyTaskAssigned: boolean;

    @Column({ name: 'notify_task_status_changed', type: 'boolean', default: true })
    notifyTaskStatusChanged: boolean;

    @Column({ name: 'notify_task_due_date', type: 'boolean', default: true })
    notifyTaskDueDate: boolean;

    // --- 2. Leave Management ---
    @Column({ name: 'notify_leave_requests', type: 'boolean', default: true })
    notifyLeaveRequests: boolean;

    @Column({ name: 'notify_leave_decisions', type: 'boolean', default: true })
    notifyLeaveDecisions: boolean;

    @Column({ name: 'notify_leave_escalations', type: 'boolean', default: true })
    notifyLeaveEscalations: boolean;

    // --- 3. Attendance & Shifts ---
    @Column({ name: 'notify_check_in_reminder', type: 'boolean', default: true })
    notifyCheckInReminder: boolean;

    @Column({ name: 'notify_check_out_reminder', type: 'boolean', default: true })
    notifyCheckOutReminder: boolean;

    @Column({ name: 'notify_late_arrival', type: 'boolean', default: false })
    notifyLateArrival: boolean;

    // --- 4. Timesheets & Monitoring ---
    @Column({ name: 'notify_timesheet_daily_reminder', type: 'boolean', default: true })
    notifyTimesheetDailyReminder: boolean;

    @Column({ name: 'notify_timesheet_weekly_lock', type: 'boolean', default: true })
    notifyTimesheetWeeklyLock: boolean;

    @Column({ name: 'notify_timesheet_approvals', type: 'boolean', default: true })
    notifyTimesheetApprovals: boolean;

    // --- 5. Holidays & Celebrations ---
    @Column({ name: 'notify_upcoming_holidays', type: 'boolean', default: true })
    notifyUpcomingHolidays: boolean;

    @Column({ name: 'notify_birthdays_anniversaries', type: 'boolean', default: true })
    notifyBirthdaysAnniversaries: boolean;

    // --- 6. Delivery Channels ---
    @Column({ name: 'in_app_alerts', type: 'boolean', default: true })
    inAppAlerts: boolean;

    @Column({ name: 'push_notifications', type: 'boolean', default: true })
    pushNotifications: boolean;

    @Column({ name: 'email_digest', type: 'boolean', default: false })
    emailDigest: boolean;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
