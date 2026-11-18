// backend/src/modules/auth-rbac/entities/role.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToMany,
    JoinTable,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';
import { Permission } from './permission.entity';
import { User } from './user.entity';

@Entity('roles')
export class Role {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ length: 80 })
    name: string; // e.g. 'Super Admin', 'HR Admin', 'Project Manager', 'QA Lead'

    @Index({ unique: true })
    @Column({ length: 80 })
    slug: string; // e.g. 'super_admin', 'hr_admin', 'project_manager', 'qa_lead'

    @Column({ length: 255, nullable: true })
    description?: string;

    @Column({ name: 'is_system', default: false })
    isSystem: boolean; // true for the 6 protected default system roles; false for user-created custom roles

    @Column({ name: 'is_active', default: true })
    isActive: boolean;

    // Eager-loaded granular permissions attached to this role
    @ManyToMany(() => Permission, { eager: true })
    @JoinTable({
        name: 'role_permissions',
        joinColumn: { name: 'role_id', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'permission_id', referencedColumnName: 'id' },
    })
    permissions: Permission[];

    @ManyToMany(() => User, (user) => user.roles)
    users: User[];

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
