// backend/src/modules/tasks/entities/task.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    ManyToMany,
    JoinTable,
    OneToMany,
    JoinColumn,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';
import { Project } from './project.entity';
import { Subtask } from './subtask.entity';

@Entity('tasks')
export class Task {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'task_code', length: 32, unique: true })
    taskCode: string; // e.g. "TK-101"

    @Column({ length: 250 })
    title: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ length: 32, default: 'To Do' })
    status: string; // 'To Do', 'In Progress', 'In Review', 'Done', 'Blocked', 'Cancelled'

    @Column({ length: 24, default: 'Medium' })
    priority: string; // 'Low', 'Medium', 'High', 'Critical'

    @Column({ name: 'project_id', type: 'uuid', nullable: true })
    projectId: string | null;

    @ManyToOne(() => Project, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'project_id' })
    project: Project | null;

    // Primary assignee for fast indexing and backwards compatibility
    @Column({ name: 'assignee_id', type: 'uuid' })
    assigneeId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'assignee_id' })
    assignee: User;

    // Multiple assignees (up to 10)
    @ManyToMany(() => User)
    @JoinTable({
        name: 'task_assignees',
        joinColumn: { name: 'task_id', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'user_id', referencedColumnName: 'id' },
    })
    assignees: User[];

    // Watchers (up to 10)
    @ManyToMany(() => User)
    @JoinTable({
        name: 'task_watchers',
        joinColumn: { name: 'task_id', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'user_id', referencedColumnName: 'id' },
    })
    watchers: User[];

    @Column({ name: 'reporter_id', type: 'uuid' })
    reporterId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'reporter_id' })
    reporter: User;

    @Column({ name: 'start_date', type: 'date', nullable: true })
    startDate: string | null;

    @Column({ name: 'due_date', type: 'date', nullable: true })
    dueDate: string | null;

    @Column({ name: 'estimated_hours', type: 'decimal', precision: 5, scale: 2, nullable: true })
    estimatedHours: number | null;

    @Column({ name: 'logged_hours', type: 'decimal', precision: 6, scale: 2, default: 0 })
    loggedHours: number;

    @Column({ name: 'blocked_reason', type: 'text', nullable: true })
    blockedReason: string | null;

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @OneToMany(() => Subtask, (subtask) => subtask.task, { cascade: true })
    subtasks: Subtask[];

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
