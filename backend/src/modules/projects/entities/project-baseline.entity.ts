// backend/src/modules/projects/entities/project-baseline.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    JoinColumn,
    CreateDateColumn,
    Index,
} from 'typeorm';
import { Project } from '../../tasks/entities/project.entity';

@Entity('project_baselines')
@Index(['projectId', 'baselineDate'])
export class ProjectBaseline {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'project_id', type: 'uuid' })
    projectId: string;

    @ManyToOne(() => Project, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'project_id' })
    project: Project;

    @Column({ name: 'baseline_date', type: 'date' })
    baselineDate: string; // e.g. "2026-09-01"

    @Column({ name: 'label', length: 120, default: 'Initial Plan Baseline' })
    label: string;

    @Column({ type: 'jsonb', nullable: true })
    snapshotData: any; // { tasks: [{ taskId, startDate, dueDate, estimate }], milestones: [{ id, dueDate }] }

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}

