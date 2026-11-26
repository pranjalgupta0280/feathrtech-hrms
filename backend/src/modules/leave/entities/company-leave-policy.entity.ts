// backend/src/modules/leave/entities/company-leave-policy.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('company_leave_policies')
export class CompanyLeavePolicy {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'company_id', type: 'uuid', nullable: true })
    companyId: string | null;

    @Column({ length: 255, default: 'Company Leave Policy' })
    title: string;

    @Column({ length: 64, default: 'v1.0' })
    version: string;

    @Column({ name: 'effective_date', type: 'date', nullable: true })
    effectiveDate: string | null;

    @Column({ type: 'text' })
    content: string;

    @Column({ name: 'document_url', type: 'text', nullable: true })
    documentUrl: string | null;

    @Column({ name: 'file_name', type: 'varchar', length: 255, nullable: true })
    fileName: string | null;

    @Column({ name: 'updated_by_id', type: 'uuid', nullable: true })
    updatedById: string | null;

    @Column({ name: 'updated_by_name', type: 'varchar', length: 128, nullable: true })
    updatedByName: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
