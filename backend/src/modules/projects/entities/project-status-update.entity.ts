// backend/src/modules/projects/entities/project-status-update.entity.ts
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
import { User } from '../../auth-rbac/entities/user.entity';

@Entity('project_status_updates')
@Index(['projectId', 'weekDate'])
export class ProjectStatusUpdate {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'project_id', type: 'uuid' })
    projectId: string;

    @ManyToOne(() => Project, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'project_id' })
    project: Project;

    @Column({ name: 'author_id', type: 'uuid' })
    authorId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'author_id' })
    author: User;

    @Column({ name: 'week_date', type: 'date' })
    weekDate: string; // e.g. "2026-10-09"

    @Column({ type: 'text' })
    summary: string;

    @Column({ type: 'text', nullable: true })
    achievements: string | null;

    @Column({ name: 'next_steps', type: 'text', nullable: true })
    nextSteps: string | null;

    @Column({ type: 'text', nullable: true })
    risks: string | null;

    @Column({ name: 'actual_progress', type: 'decimal', precision: 5, scale: 2, default: 0 })
    actualProgress: number;

    @Column({ name: 'planned_progress', type: 'decimal', precision: 5, scale: 2, default: 0 })
    plannedProgress: number;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}

