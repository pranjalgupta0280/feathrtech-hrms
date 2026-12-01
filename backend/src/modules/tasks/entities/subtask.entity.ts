// backend/src/modules/tasks/entities/subtask.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    OneToMany,
    JoinColumn,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';
import { Task } from './task.entity';

@Entity('subtasks')
export class Subtask {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'task_id', type: 'uuid' })
    taskId: string;

    @ManyToOne(() => Task, (task) => task.subtasks, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'task_id' })
    task: Task;

    @Column({ name: 'parent_subtask_id', type: 'uuid', nullable: true })
    parentSubtaskId: string | null;

    @ManyToOne(() => Subtask, (subtask) => subtask.children, { onDelete: 'CASCADE', nullable: true })
    @JoinColumn({ name: 'parent_subtask_id' })
    parentSubtask: Subtask | null;

    @OneToMany(() => Subtask, (subtask) => subtask.parentSubtask)
    children: Subtask[];

    @Column({ length: 250 })
    title: string;

    @Column({ name: 'is_completed', default: false })
    isCompleted: boolean;

    @Column({ name: 'assignee_id', type: 'uuid', nullable: true })
    assigneeId: string | null;

    @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'assignee_id' })
    assignee: User | null;

    @Column({ name: 'due_date', type: 'date', nullable: true })
    dueDate: string | null;

    @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
    completedAt: Date | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}

