// backend/src/modules/team-monitoring/entities/team-weekly-summary.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    JoinColumn,
    CreateDateColumn,
    Index,
} from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';

@Entity('team_weekly_summaries')
@Index(['managerId', 'weekStartDate'])
export class TeamWeeklySummary {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'manager_id', type: 'uuid' })
    managerId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'manager_id' })
    manager: User;

    @Column({ name: 'week_start_date', type: 'date' })
    weekStartDate: string; // 'YYYY-MM-DD'

    @Column({ name: 'week_end_date', type: 'date' })
    weekEndDate: string; // 'YYYY-MM-DD'

    @Column({ name: 'total_open', type: 'int', default: 0 })
    totalOpen: number;

    @Column({ name: 'total_overdue', type: 'int', default: 0 })
    totalOverdue: number;

    @Column({ name: 'on_time_rate', type: 'decimal', precision: 5, scale: 2, default: 100 })
    onTimeRate: number;

    @Column({ type: 'jsonb', nullable: true })
    reportData: any; // Full snapshot of employee metrics, workload, utilisation, leave tags

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}

