import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';

@Entity('comp_off_requests')
export class CompOffRequest {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'userId' })
    user: User;

    @Column({ type: 'date' })
    workedDate: string; // The holiday or weekly off worked

    @Column({ type: 'decimal', precision: 3, scale: 1 })
    days: number; // 0.5 for half day, 1.0 for full day

    @Column({ type: 'text' })
    reason: string;

    @Column({ default: 'Pending' })
    status: string; // 'Pending', 'Approved', 'Rejected'

    @Column({ type: 'date', nullable: true })
    expiryDate: string; // e.g., 60 days from approval

    @CreateDateColumn()
    createdAt: Date;
}