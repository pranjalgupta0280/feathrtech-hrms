import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    JoinColumn,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';
import { User } from '../auth-rbac/entities/user.entity';
import { Company } from '../platform-admin/entities/company.entity';

@Entity('attendance')
@Index(['companyId', 'attendanceDate'])
@Index(['companyId', 'userId', 'attendanceDate'], { unique: true })
@Index(['createdAt'])
export class Attendance {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @ManyToOne(() => Company, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'company_id' })
    company?: Company | null;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({ type: 'varchar', length: 120, nullable: true })
    location?: string;

    @Column({ type: 'timestamp', nullable: true })
    checkInTime: Date | null;

    @Column({ type: 'timestamp', nullable: true })
    checkOutTime: Date | null;

    @Column({ nullable: true })
    checkInPhoto: string;

    @Column({ nullable: true })
    checkOutPhoto: string;

    @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
    checkInLat: number;

    @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
    checkInLng: number;

    @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
    checkOutLat: number;

    @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
    checkOutLng: number;

    @Column({ default: false })
    isLate: boolean;

    @Column({ default: false })
    isHalfDay: boolean;

    @Column({ default: false })
    isAbsent: boolean;

    @Column({ default: false })
    isNightShift: boolean;

    @Column({ default: false })
    isAutoCheckedOut: boolean;

    @Column({ type: 'date' })
    attendanceDate: string; // YYYY-MM-DD

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
