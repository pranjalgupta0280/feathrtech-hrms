import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    OneToMany,
} from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';

export enum CompanyStatus {
    ACTIVE = 'ACTIVE',
    SUSPENDED = 'SUSPENDED',
    TRIAL = 'TRIAL',
}

@Entity('companies')
export class Company {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 160 })
    name: string;

    @Column({ length: 160, nullable: true })
    email: string;

    @Column({ name: 'contact_number', length: 40, nullable: true })
    contactNumber: string;

    @Column({ length: 80, nullable: true })
    industry: string;

    @Column({ name: 'company_size', length: 40, nullable: true })
    companySize: string;

    @Column({
        type: 'enum',
        enum: CompanyStatus,
        default: CompanyStatus.ACTIVE,
    })
    status: CompanyStatus;

    @OneToMany(() => User, (user) => user.company)
    users: User[];

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
