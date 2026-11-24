// backend/src/modules/leave/entities/leave-type.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('leave_types')
export class LeaveType {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 64 })
    code: string; // e.g., 'CL', 'SL', 'EL', 'COMP_OFF'

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @Column({ length: 120 })
    name: string; // e.g., 'Earned Leave'

    @Column({ name: 'default_quota', type: 'decimal', precision: 5, scale: 2, default: 12 })
    defaultQuota: number;

    @Column({ name: 'entitlement', type: 'decimal', precision: 5, scale: 2, default: 15 })
    entitlement: number; // e.g. 15 days / yr

    // @Column({ length: 32, default: 'Monthly' })
    // accrual: string; // 'Monthly', 'Yearly upfront', 'Quarterly', 'On event'

    @Column({ name: 'is_paid', default: true })
    isPaid: boolean;

    @Column({ name: 'half_day_allowed', default: true })
    halfDayAllowed: boolean;

    @Column({ name: 'carry_forward', default: true })
    carryForward: boolean;

    @Column({ name: 'carry_forward_cap', type: 'int', default: 30 })
    carryForwardCap: number; // e.g. 30 days

    @Column({ name: 'sandwich_rule', default: false })
    sandwichRule: boolean;

    @Column({ name: 'requires_attachment', default: false })
    requiresAttachment: boolean; // e.g., Sick leave > 2 days requires medical certificate

    @Column({ name: 'document_required', default: false })
    documentRequired: boolean;

    @Column({ name: 'notice_days', type: 'int', default: 7 })
    noticeDays: number; // e.g. 7 days

    @Column({ name: 'max_days_per_request', type: 'int', nullable: true })
    maxDaysPerRequest: number | null;

    @Column({ name: 'backdate_days', type: 'int', default: 0 })
    backdateDays: number; // e.g. 0 days

    @Column({ name: 'approval_workflow', length: 120, default: 'RM; HR if more than 5 days' })
    approvalWorkflow: string;

    @Column({ name: 'effective_from', type: 'date', default: '2027-01-01' })
    effectiveFrom: string; // 'YYYY-MM-DD'

    @Column({ name: 'is_active', default: true })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
