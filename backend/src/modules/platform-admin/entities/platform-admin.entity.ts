import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

@Entity('platform_admins')
export class PlatformAdmin {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ length: 160 })
    email: string;

    @Column({ length: 255 })
    password: string;

    @Column({ name: 'full_name', length: 120, default: 'Platform Admin' })
    fullName: string;

    @Column({ name: 'is_active', default: true })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}
