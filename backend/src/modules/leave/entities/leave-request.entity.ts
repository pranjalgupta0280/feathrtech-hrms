// backend/src/modules/leave/entities/leave-request.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';
import { LeaveType } from './leave-type.entity';

@Entity('leave_requests')
export class LeaveRequest {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({ name: 'leave_type_id', type: 'uuid' })
    leaveTypeId: string;

    @ManyToOne(() => LeaveType, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'leave_type_id' })
    leaveType: LeaveType;

    @Column({ name: 'start_date', type: 'date' })
    startDate: string;

    @Column({ name: 'end_date', type: 'date' })
    endDate: string;

    @Column({ name: 'total_days', type: 'decimal', precision: 4, scale: 1 })
    totalDays: number;

    @Column({ length: 24, default: 'Full Day' }) // 'Full Day', 'First Half', 'Second Half'
    sessionType: string;

    @Column({ type: 'text' })
    reason: string;

    @Column({ length: 32, default: 'Pending' }) // 'Pending', 'Approved', 'Rejected', 'Cancelled', 'Returned'
    status: string;

    @Column({ name: 'is_escalated', default: false })
    isEscalated: boolean;

    @Column({ name: 'current_approval_level', type: 'int', default: 1 })
    currentApprovalLevel: number;

    @Column({ name: 'total_approval_levels', type: 'int', default: 1 })
    totalApprovalLevels: number;

    @Column({ name: 'approval_trail', type: 'jsonb', default: () => "'[]'" })
    approvalTrail: Array<{
        level: number;
        approverId: string;
        approverName: string;
        action: string;
        remarks?: string;
        timestamp: string;
    }>;

    @Column({ name: 'approver_id', type: 'uuid', nullable: true })
    approverId: string | null;

    @Column({ name: 'attachment_url', type: 'text', nullable: true })
    attachmentUrl: string | null;

    @Column({ name: 'is_unpaid', default: false })
    isUnpaid: boolean;

    @Column({ name: 'return_remarks', type: 'text', nullable: true })
    returnRemarks: string | null;

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
