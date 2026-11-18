// backend/src/modules/auth-rbac/entities/permission.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

@Entity('permissions')
export class Permission {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ length: 100 })
    key: string; // e.g. 'task.create', 'leave.approve_manager', 'attendance.checkin'

    @Index()
    @Column({ length: 60 })
    module: string; // e.g. 'tasks', 'leaves', 'attendance', 'projects', 'users', 'roles', 'audit'

    @Column({ length: 60 })
    action: string; // e.g. 'create', 'view_all', 'approve_manager'

    @Column({ length: 255, nullable: true })
    description?: string;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
