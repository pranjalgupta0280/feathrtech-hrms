// backend/src/modules/timesheet/entities/attendance-record.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    JoinColumn,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';

@Entity('attendance_records')
@Index(['userId', 'date'], { unique: true })
export class AttendanceRecord {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({ type: 'date' })
    date: string; // 'YYYY-MM-DD'

    @Column({ name: 'attended_hours', type: 'decimal', precision: 4, scale: 2, default: 8.0 })
    attendedHours: number;

    @Column({ name: 'check_in_time', length: 16, nullable: true })
    checkInTime: string | null;

    @Column({ name: 'check_out_time', length: 16, nullable: true })
    checkOutTime: string | null;

    @Column({ length: 32, default: 'Present' })
    status: string; // 'Present', 'Half Day', 'On Leave', 'Holiday', 'Absent'

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}

