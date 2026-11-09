// backend/src/modules/timesheet/entities/time-log.entity.ts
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
import { Task } from '../../tasks/entities/task.entity';

@Entity('time_logs')
@Index(['userId', 'date'])
export class TimeLog {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({ name: 'task_id', type: 'uuid', nullable: true })
    taskId: string | null;

    @ManyToOne(() => Task, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'task_id' })
    task: Task | null;

    // 'Task' or non-task categories like 'Meetings', 'Training', 'General Admin'
    @Column({ length: 64, default: 'Task' })
    category: string;

    @Column({ type: 'date' })
    date: string; // 'YYYY-MM-DD'

    // Supported in quarter hours (e.g. 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, ...)
    @Column({ type: 'decimal', precision: 5, scale: 2 })
    hours: number;

    @Column({ type: 'text', nullable: true })
    notes: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}

