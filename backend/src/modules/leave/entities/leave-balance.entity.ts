// backend/src/modules/leave/entities/leave-balance.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, UpdateDateColumn } from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';
import { LeaveType } from './leave-type.entity';

@Entity('leave_balances')
export class LeaveBalance {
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

    @Column({ type: 'int', default: 2026 })
    year: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
    allocated: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
    consumed: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
    pending: number;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}