// backend/src/modules/audit/dto/query-audit.dto.ts
import { IsOptional, IsString, IsEnum, IsInt } from 'class-validator';
import { Type } from 'class-transformer';
import { AuditCategory, AuditSeverity } from '../entities/audit-log.entity';

export class QueryAuditDto {
    @IsOptional()
    @IsEnum(AuditCategory)
    category?: AuditCategory;

    @IsOptional()
    @IsString()
    search?: string;

    @IsOptional()
    @IsEnum(AuditSeverity)
    severity?: AuditSeverity;

    @IsOptional()
    @IsString()
    startDate?: string;

    @IsOptional()
    @IsString()
    endDate?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    limit?: number = 50;
}
