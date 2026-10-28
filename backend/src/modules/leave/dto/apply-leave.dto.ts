// backend/src/modules/leave/dto/apply-leave.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsDateString, IsNumber, IsOptional, IsBoolean } from 'class-validator';


export class ApplyLeaveDto {
    @ApiProperty({ example: 'uuid-leave-type-cl', description: 'ID of the leave type (Casual/Sick/etc.)' })
    @IsString()
    @IsNotEmpty()
    leaveTypeId: string;

    @ApiProperty({ example: '2026-11-01', description: 'Leave start date (YYYY-MM-DD)' })
    @IsDateString()
    startDate: string;

    @ApiProperty({ example: '2026-11-02', description: 'Leave end date (YYYY-MM-DD)' })
    @IsDateString()
    endDate: string;

    @ApiProperty({ example: 2.0, description: 'Total working days requested' })
    @IsNumber()
    totalDays: number;

    @ApiProperty({ example: 'Full Day', description: 'Full Day, First Half, or Second Half' })
    @IsString()
    sessionType: string;

    @ApiProperty({ example: 'Family function out of station', description: 'Reason for leave application' })
    @IsString()
    @IsNotEmpty()
    reason: string;

    @ApiPropertyOptional({ example: 'https://minio.feathrtech.internal/attachments/med.pdf' })
    @IsOptional()
    @IsString()
    attachmentUrl?: string;

    @ApiPropertyOptional({ description: 'Flag to apply as unpaid leave / Loss of Pay when balance is insufficient', default: false })
    @IsBoolean()
    @IsOptional()
    isUnpaid?: boolean;

}