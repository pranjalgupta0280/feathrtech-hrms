import {
    Entity,
    PrimaryColumn,
    Column,
    UpdateDateColumn,
} from 'typeorm';

@Entity('admin_configs')
export class AdminConfig {
    @PrimaryColumn({ length: 80 })
    key: string; // e.g. 'WORK_SETTINGS', 'NOTIFICATION_TEMPLATES', 'WEEKLY_OFFS', 'LEAVE_POLICIES', 'APPROVAL_WORKFLOWS'

    @Column({ type: 'jsonb' })
    data: any;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}

