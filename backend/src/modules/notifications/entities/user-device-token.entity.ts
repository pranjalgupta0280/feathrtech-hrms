import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
    ManyToOne,
    JoinColumn,
} from 'typeorm';
import { User } from '../../auth-rbac/entities/user.entity';

@Entity('user_device_tokens')
export class UserDeviceToken {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index()
    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Index({ unique: true })
    @Column({ name: 'push_token', type: 'varchar', length: 255 })
    pushToken: string;

    @Column({ type: 'varchar', length: 16, default: 'android' })
    platform: string; // 'android' | 'ios' | 'web'

    @Column({ name: 'device_name', type: 'varchar', length: 128, nullable: true })
    deviceName: string | null;

    @Index()
    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @Column({ name: 'last_used_at', type: 'timestamp', nullable: true })
    lastUsedAt: Date | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
