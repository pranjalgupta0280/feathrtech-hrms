// backend/src/modules/leave/dto/update-leave-type.dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsNumber, IsBoolean } from 'class-validator';

export class UpdateLeaveTypeDto {
    @ApiPropertyOptional({ example: 'Earned Leave' })
    @IsOptional()
    @IsString()
    name?: string;

    @ApiPropertyOptional({ example: 'EL' })
    @IsOptional()
    @IsString()
    code?: string;

    @ApiPropertyOptional({ example: 15 })
    @IsOptional()
    @IsNumber()
    entitlement?: number;

    @ApiPropertyOptional({ example: 'Monthly' })
    @IsOptional()
    @IsString()
    accrual?: string;

    @ApiPropertyOptional({ example: true })
    @IsOptional()
    @IsBoolean()
    isPaid?: boolean;

    @ApiPropertyOptional({ example: true })
    @IsOptional()
    @IsBoolean()
    halfDayAllowed?: boolean;

    @ApiPropertyOptional({ example: true })
    @IsOptional()
    @IsBoolean()
    carryForward?: boolean;

    @ApiPropertyOptional({ example: 30 })
    @IsOptional()
    @IsNumber()
    carryForwardCap?: number;

    @ApiPropertyOptional({ example: false })
    @IsOptional()
    @IsBoolean()
    sandwichRule?: boolean;

    @ApiPropertyOptional({ example: false })
    @IsOptional()
    @IsBoolean()
    documentRequired?: boolean;

    @ApiPropertyOptional({ example: 7 })
    @IsOptional()
    @IsNumber()
    noticeDays?: number;

    @ApiPropertyOptional({ example: null })
    @IsOptional()
    maxDaysPerRequest?: number | null;

    @ApiPropertyOptional({ example: 0 })
    @IsOptional()
    @IsNumber()
    backdateDays?: number;

    @ApiPropertyOptional({ example: 'RM; HR if more than 5 days' })
    @IsOptional()
    @IsString()
    approvalWorkflow?: string;

    @ApiPropertyOptional({ example: '2027-01-01' })
    @IsOptional()
    @IsString()
    effectiveFrom?: string;
}

