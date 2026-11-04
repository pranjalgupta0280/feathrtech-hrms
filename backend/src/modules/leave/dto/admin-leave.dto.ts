// backend/src/modules/leave/dto/admin-leave.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsString, IsUUID } from 'class-validator';

export class AdjustBalanceDto {
    @ApiProperty({ example: 'uuid-of-employee', description: 'Target employee user ID' })
    @IsUUID()
    userId: string;

    @ApiProperty({ example: 'uuid-leave-type-cl', description: 'Leave type ID' })
    @IsUUID()
    leaveTypeId: string;

    @ApiProperty({ example: 2.5, description: 'Number of days to add (positive) or deduct (negative)' })
    @IsNumber()
    adjustmentDays: number;

    @ApiProperty({ example: 'Manual correction for compensatory duty', description: 'Reason for adjustment' })
    @IsString()
    @IsNotEmpty()
    reason: string;
}

export class AdminApplyLeaveDto {
    @ApiProperty({ example: 'uuid-of-employee', description: 'Target employee user ID' })
    @IsUUID()
    userId: string;

    @ApiProperty({ example: 'uuid-leave-type-cl' })
    @IsUUID()
    leaveTypeId: string;

    @ApiProperty({ example: '2026-11-01' })
    @IsString()
    startDate: string;

    @ApiProperty({ example: '2026-11-02' })
    @IsString()
    endDate: string;

    @ApiProperty({ example: 2.0 })
    @IsNumber()
    totalDays: number;

    @ApiProperty({ example: 'Full Day' })
    @IsString()
    sessionType: string;

    @ApiProperty({ example: 'Emergency offline application processed by HR' })
    @IsString()
    reason: string;
}