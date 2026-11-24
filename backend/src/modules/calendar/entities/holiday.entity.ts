// backend/src/modules/calendar/entities/holiday.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('holidays')
export class Holiday {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 120 })
    name: string; // Title e.g., "Diwali", "Republic Day"

    @Column({ type: 'date' })
    date: string; // YYYY-MM-DD

    @Column({ length: 32, default: 'Holiday' }) // 'Holiday', 'Optional Holiday', 'Event'
    type: string;

    @Column({ name: 'is_mandatory', default: true })
    isMandatory: boolean;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ name: 'created_by', type: 'uuid', nullable: true })
    createdBy: string | null;

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}

