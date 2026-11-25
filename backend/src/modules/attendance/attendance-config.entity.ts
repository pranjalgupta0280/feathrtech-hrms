import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    JoinColumn,
    Index,
} from 'typeorm';
import { Role } from '../auth-rbac/entities/role.entity';
import { Company } from '../platform-admin/entities/company.entity';

@Entity('attendance_configs')
@Index(['companyId', 'roleId'], { unique: true })
export class AttendanceConfig {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'role_id', type: 'uuid' })
    roleId: string;

    @ManyToOne(() => Role, { eager: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'role_id' })
    role: Role;

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @ManyToOne(() => Company, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'company_id' })
    company?: Company | null;

    @Column({ default: false })
    allowOutsideRadius: boolean;

    @Column({ default: 15 })
    lateThreshold: number; // in minutes

    @Column({ default: true })
    allowLateCheckIn: boolean;

    // e.g. "17:00" — first checkout reminder time (IST, 24h format)
    @Column({ nullable: true, type: 'varchar' })
    checkoutReminder1: string | null;

    // e.g. "18:30" — second checkout reminder time (IST, 24h format)
    @Column({ nullable: true, type: 'varchar' })
    checkoutReminder2: string | null;

    // e.g. "06:00" — time when night shift rolls over to next day
    @Column({ nullable: true, type: 'varchar', default: '00:00' })
    nightShiftRefreshTime: string;

    // e.g. "19:00" — configurable time for auto checkout
    @Column({ nullable: true, type: 'varchar' })
    autoCheckoutTime: string | null;

    // e.g. [1,2,3,4,5] (0=Sunday, 1=Monday... 6=Saturday)
    @Column({ type: 'json', nullable: true })
    workingDays: number[];

    // Office coordinates for radius geofencing (optional)
    @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
    officeLat: number | null;

    @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
    officeLng: number | null;

    @Column({ type: 'int', default: 300 })
    allowedRadiusMeters: number;
}
