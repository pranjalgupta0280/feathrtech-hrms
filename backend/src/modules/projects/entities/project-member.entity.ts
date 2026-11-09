// backend/src/modules/projects/entities/project-member.entity.ts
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

@Entity('project_members')
@Index(['projectId', 'userId'], { unique: true })
export class ProjectMember {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'project_id', type: 'uuid' })
    projectId: string;

    @ManyToOne(() => Project, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'project_id' })
    project: Project;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({ name: 'project_role', length: 80, default: 'Developer' })
    projectRole: string;

    @Column({ name: 'allocation_percentage', type: 'int', default: 100 })
    allocationPercentage: number; // e.g. 50, 100

    @Column({ name: 'start_date', type: 'date', nullable: true })
    startDate: string | null;

    @Column({ name: 'end_date', type: 'date', nullable: true })
    endDate: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}

