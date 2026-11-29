// backend/src/modules/audit/entities/audit-log.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

export enum AuditCategory {
    ALL = 'ALL',
    TASK = 'TASK',
    ATTENDANCE = 'ATTENDANCE',
    TIMESHEET = 'TIMESHEET',
    PROJECT = 'PROJECT',
    SETTINGS = 'SETTINGS',
    LEAVE = 'LEAVE',
    USER = 'USER',
}

export enum AuditSeverity {
    INFO = 'INFO',
    WARNING = 'WARNING',
    CRITICAL = 'CRITICAL',
}

@Entity('audit_logs')
export class AuditLog {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index()
    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @Index()
    @Column({ name: 'user_id', type: 'uuid', nullable: true })
    userId: string | null;

    @Column({ name: 'user_name', length: 160, nullable: true, default: 'System' })
    userName: string;

    @Column({ name: 'user_email', length: 160, nullable: true })
    userEmail: string | null;

    @Column({ name: 'user_role', length: 80, nullable: true, default: 'Staff' })
    userRole: string | null;

    @Index()
    @Column({
        type: 'varchar',
        length: 40,
        default: AuditCategory.SETTINGS,
        nullable: true,
    })
    category: AuditCategory;

    @Column({ length: 80, nullable: true, default: 'ACTION' })
    action: string; // e.g. 'CREATED', 'UPDATED', 'COMPLETED', 'SETTINGS_CHANGED', 'BALANCE_ADJUSTED'

    @Column({ name: 'entity_type', length: 80, nullable: true, default: 'General' })
    entityType: string; // e.g. 'Task', 'Project', 'AttendanceSetting', 'LeaveBalance'

    @Column({ name: 'entity_id', length: 120, nullable: true })
    entityId: string | null;

    @Column({ length: 500, nullable: true, default: 'Action logged' })
    summary: string;

    @Column({ type: 'jsonb', nullable: true })
    details: any | null;

    @Column({
        type: 'varchar',
        length: 20,
        default: AuditSeverity.INFO,
        nullable: true,
    })
    severity: AuditSeverity;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}
