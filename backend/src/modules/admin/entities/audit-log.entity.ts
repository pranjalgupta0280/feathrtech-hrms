import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

@Entity('audit_logs')
export class AuditLog {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'actor_id', type: 'uuid', nullable: true })
    actorId: string | null;

    @Column({ name: 'actor_name', length: 120 })
    actorName: string;

    @Column({ name: 'actor_role', length: 64 })
    actorRole: string;

    @Index()
    @Column({ length: 64 })
    action: string; // e.g., 'UPDATE_POLICY', 'YEAR_END_PROCESSING', 'PROFILE_EDIT', 'WORKFLOW_CONFIG'

    @Column({ name: 'target_entity', length: 64 })
    targetEntity: string;

    @Column({ name: 'target_id', length: 120, nullable: true })
    targetId: string | null;

    @Column({ type: 'text', nullable: true })
    oldValue: string | null;

    @Column({ type: 'text', nullable: true })
    newValue: string | null;

    @Column({ type: 'text', nullable: true })
    details: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}

