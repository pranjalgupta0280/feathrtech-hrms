// backend/src/modules/tasks/entities/project.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('projects')
export class Project {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 120 })
    name: string;

    @Column({ length: 32, unique: true })
    code: string; // e.g. "PRJ-HRMS"

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ length: 32, default: 'Active' }) // 'Active', 'Completed', 'On Hold'
    status: string;

    @Column({ name: 'requires_estimate', default: true })
    requiresEstimate: boolean;

    @Column({ name: 'pm_id', type: 'uuid', nullable: true })
    pmId: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}

