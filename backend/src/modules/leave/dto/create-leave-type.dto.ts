import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsNotEmpty,
    IsString,
    IsNumber,
    IsOptional,
    IsBoolean,
    IsDateString,
    Min,
} from 'class-validator';
export class CreateLeaveTypeDto {
    @ApiProperty({ example: 'Maternity Leave' })
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiProperty({ example: 'ML' })
    @IsString()
    @IsNotEmpty()
    code: string;

    @ApiProperty({ example: 180 })
    @IsNumber()
    @Min(0)
    entitlement: number;

    @ApiPropertyOptional({ example: 'Yearly' })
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

    @ApiPropertyOptional({ example: false })
    @IsOptional()
    @IsBoolean()
    carryForward?: boolean;

    @ApiPropertyOptional({ example: 30 })
    @IsOptional()
    @IsNumber()
    @Min(0)
    carryForwardCap?: number;

    @ApiPropertyOptional({ example: false })
    @IsOptional()
    @IsBoolean()
    sandwichRule?: boolean;

    @ApiPropertyOptional({ example: true })
    @IsOptional()
    @IsBoolean()
    documentRequired?: boolean;

    @ApiPropertyOptional({ example: 7 })
    @IsOptional()
    @IsNumber()
    @Min(0)
    noticeDays?: number;

    @ApiPropertyOptional({ example: 15, nullable: true })
    @IsOptional()
    @IsNumber()
    @Min(0)
    maxDaysPerRequest?: number | null;

    @ApiPropertyOptional({ example: 0 })
    @IsOptional()
    @IsNumber()
    @Min(0)
    backdateDays?: number;

    @ApiPropertyOptional({ example: 'RM; HR if more than 5 days' })
    @IsOptional()
    @IsString()
    approvalWorkflow?: string;

    @ApiPropertyOptional({ example: '2027-01-01' })
    @IsOptional()
    @IsDateString()
    effectiveFrom?: string;
}