import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';
import { LeaveType } from './leave-type.entity';

@Entity('leave_ledgers')
export class LeaveLedger {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'userId' })
    user: User;

    @Column()
    leaveTypeId: string;

    @ManyToOne(() => LeaveType, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'leaveTypeId' })
    leaveType: LeaveType;

    @Column({ type: 'varchar' })
    transactionType: 'OPENING' | 'ACCRUAL' | 'CARRY_FORWARD' | 'COMP_OFF' | 'HR_ADJUSTMENT' | 'LEAVE_TAKEN' | 'CANCELLATION' | 'LAPSE' | 'ENCASHMENT';

    @Column({ type: 'decimal', precision: 4, scale: 1 })
    days: number;

    @Column({ type: 'decimal', precision: 4, scale: 1 })
    runningBalance: number;

    @Column({ type: 'text', nullable: true })
    description: string;

    @CreateDateColumn()
    createdAt: Date;
}