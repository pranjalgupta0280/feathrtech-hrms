// backend/src/modules/auth-rbac/entities/user.entity.ts
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
    ManyToMany,
    ManyToOne,
    JoinColumn,
    JoinTable,
} from 'typeorm';
import { UserRole } from '../../../common/constants/roles.enum';
import { Role } from './role.entity';
import { Permission } from './permission.entity';
import { Company } from '../../platform-admin/entities/company.entity';

@Entity('users')
export class User {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ name: 'employee_code', length: 32 })
    employeeCode: string;

    @Column({ name: 'full_name', length: 120 })
    fullName: string;

    @Index({ unique: true })
    @Column({ length: 160 })
    email: string;

    @Column({ name: 'password_hash', select: false, default: 'password123' })
    passwordHash: string;

    @Column({
        type: 'enum',
        enum: UserRole,
        default: UserRole.EMPLOYEE,
    })
    role: UserRole;

    @ManyToMany(() => Role, (role) => role.users, { eager: true })
    @JoinTable({
        name: 'user_roles',
        joinColumn: { name: 'user_id', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'role_id', referencedColumnName: 'id' },
    })
    roles: Role[];

    @ManyToMany(() => Permission, { eager: true })
    @JoinTable({
        name: 'user_permissions',
        joinColumn: { name: 'user_id', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'permission_id', referencedColumnName: 'id' },
    })
    directPermissions: Permission[];

    @Column({ length: 80, default: 'Engineering' })
    department: string;

    @Column({ length: 100, default: 'Software Engineer' })
    designation: string;

    @Column({ length: 80, default: 'Noida' })
    location: string;

    @Column({ name: 'reporting_manager_id', type: 'uuid', nullable: true })
    reportingManagerId: string | null;

    @Column({ name: 'reporting_manager_ids', type: 'jsonb', default: () => "'[]'" })
    reportingManagerIds: string[];

    @Column({ name: 'joining_date', type: 'date' })
    joiningDate: string;

    @Column({ name: 'date_of_birth', type: 'date', nullable: true })
    dateOfBirth: string | null;

    @Column({ length: 24, default: 'Not Specified' })
    gender: string;

    @Column({ name: 'employment_type', length: 40, default: 'Full-Time' })
    employmentType: string;

    @Column({ name: 'in_probation', default: false })
    inProbation: boolean;

    @Column({ name: 'show_birthday', default: true })
    showBirthday: boolean;

    @Column({ name: 'show_anniversary', default: true })
    showAnniversary: boolean;

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @ManyToOne(() => Company, (company) => company.users, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'company_id' })
    company?: Company | null;

    @Column({ name: 'shift_start_time', length: 10, nullable: true, default: '09:00' })
    shiftStartTime: string;

    @Column({ name: 'is_active', default: true })
    isActive: boolean;

    @Column({ name: 'refresh_token_hash', type: 'text', nullable: true, select: false })
    refreshTokenHash: string | null;

    get name(): string {
        return this.fullName;
    }

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
