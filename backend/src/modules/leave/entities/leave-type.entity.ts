// backend/src/modules/leave/entities/leave-type.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('leave_types')
export class LeaveType {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ unique: true, length: 64 })
    code: string; // e.g., 'CL', 'SL', 'EL', 'COMP_OFF'

    @Column({ length: 120 })
    name: string; // e.g., 'Casual Leave'

    @Column({ name: 'default_quota', type: 'decimal', precision: 5, scale: 2, default: 12 })
    defaultQuota: number;

    @Column({ name: 'requires_attachment', default: false })
    requiresAttachment: boolean; // e.g., Sick leave > 2 days requires medical certificate

    @Column({ name: 'is_active', default: true })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}