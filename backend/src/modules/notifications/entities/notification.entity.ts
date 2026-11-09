import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

@Entity('notifications')
export class Notification {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index()
    @Column({ name: 'user_id', type: 'uuid' })
    userId: string; // The specific recipient account

    @Column({ name: 'actor_id', type: 'uuid', nullable: true })
    actorId: string | null;

    @Column({ length: 64 })
    type: string; // From Table 14: e.g. 'NEW_LEAVE_REQUEST', 'TASK_ASSIGNED', 'LEAVE_DECIDED'

    @Column({ length: 180 })
    title: string;

    @Column({ type: 'text' })
    body: string;

    @Column({ name: 'target_screen', length: 64 })
    targetScreen: string; // Destination screen: e.g. 'LeaveDetail', 'TaskDetail', 'Timesheet'

    @Column({ name: 'target_params', type: 'jsonb', nullable: true })
    targetParams: Record<string, any> | null;

    @Index()
    @Column({ name: 'is_read', default: false })
    isRead: boolean;

    @Column({ name: 'read_at', type: 'timestamp', nullable: true })
    readAt: Date | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}

