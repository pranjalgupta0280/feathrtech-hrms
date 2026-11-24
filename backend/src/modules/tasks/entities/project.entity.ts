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

    @Column({ length: 32, default: 'Client' }) // 'Client', 'Internal', 'Support'
    type: string;

    @Column({ name: 'client_name', length: 120, nullable: true })
    clientName: string | null;

    @Column({ length: 64, nullable: true })
    template: string | null;

    @Column({ name: 'pm_id', type: 'uuid', nullable: true })
    pmId: string | null;

    @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
    createdById: string | null;

    @Column({ name: 'sponsor_id', type: 'uuid', nullable: true })
    sponsorId: string | null;

    @Column({ length: 80, default: 'Engineering' })
    department: string;

    @Column({ name: 'start_date', type: 'date', nullable: true })
    startDate: string | null;

    @Column({ name: 'target_end_date', type: 'date', nullable: true })
    targetEndDate: string | null;

    @Column({ name: 'actual_end_date', type: 'date', nullable: true })
    actualEndDate: string | null;

    @Column({ length: 24, default: 'Medium' }) // 'Critical', 'High', 'Medium', 'Low'
    priority: string;

    @Column({ name: 'budget_hours', type: 'decimal', precision: 8, scale: 2, nullable: true })
    budgetHours: number | null;

    @Column({ length: 32, default: 'Members only' }) // 'Members only', 'Everyone'
    visibility: string;

    @Column({ length: 16, default: 'Green' }) // 'Green', 'Amber', 'Red'
    health: string;

    @Column({ name: 'health_override_reason', type: 'text', nullable: true })
    healthOverrideReason: string | null;

    @Column({ name: 'baseline_saved_at', type: 'timestamp', nullable: true })
    baselineSavedAt: Date | null;

    @Column({ name: 'closing_notes', type: 'text', nullable: true })
    closingNotes: string | null;

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}

