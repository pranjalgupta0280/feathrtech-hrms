// backend/src/modules/projects/entities/milestone.entity.ts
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
import { Project } from '../../tasks/entities/project.entity';
import { User } from '../../auth-rbac/entities/user.entity';

@Entity('project_milestones')
@Index(['projectId', 'dueDate'])
export class Milestone {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'project_id', type: 'uuid' })
    projectId: string;

    @ManyToOne(() => Project, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'project_id' })
    project: Project;

    @Column({ length: 160 })
    name: string; // e.g. "Build sprint 1", "Discovery & design"

    @Column({ length: 32, nullable: true })
    code: string | null; // e.g. "M1", "M2", "M3"

    @Column({ name: 'owner_id', type: 'uuid', nullable: true })
    ownerId: string | null;

    @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'owner_id' })
    owner: User | null;

    @Column({ name: 'start_date', type: 'date', nullable: true })
    startDate: string | null;

    @Column({ name: 'due_date', type: 'date' })
    dueDate: string;

    @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
    progress: number; // 0 to 100

    @Column({ length: 32, default: 'Not started' }) // 'Done', 'At risk', 'Not started', 'Missed'
    status: string;

    @Column({ type: 'text', nullable: true })
    deliverables: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}

