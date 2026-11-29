// backend/src/modules/audit/entities/audit-setting.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

@Entity('audit_settings')
export class AuditSetting {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @Column({ name: 'retention_days', type: 'int', default: 90 })
    retentionDays: number; // 30, 90, 180, 365, 0 (0 = indefinite)

    @Column({ name: 'track_tasks', default: true })
    trackTasks: boolean;

    @Column({ name: 'track_attendance', default: true })
    trackAttendance: boolean;

    @Column({ name: 'track_timesheets', default: true })
    trackTimesheets: boolean;

    @Column({ name: 'track_projects', default: true })
    trackProjects: boolean;

    @Column({ name: 'track_settings', default: true })
    trackSettings: boolean;

    @Column({ name: 'track_leaves', default: true })
    trackLeaves: boolean;

    @Column({ name: 'track_user_management', default: true })
    trackUserManagement: boolean;

    @Column({ name: 'notify_critical_events', default: true })
    notifyCriticalEvents: boolean;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
