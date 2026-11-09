// backend/src/modules/timesheet/dto/log-time.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsNumber, IsOptional, IsUUID, Min, Matches } from 'class-validator';

export class LogTimeDto {
    @ApiPropertyOptional({ description: 'Target task UUID (required if category is Task)' })
    @IsOptional()
    @IsUUID()
    taskId?: string;

    @ApiPropertyOptional({ description: 'Category: Task, Meetings, Training, General Admin', default: 'Task' })
    @IsOptional()
    @IsString()
    category?: string;

    @ApiProperty({ description: 'Date in YYYY-MM-DD format', example: '2026-10-08' })
    @IsNotEmpty()
    @IsString()
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Date must be formatted as YYYY-MM-DD' })
    date: string;

    @ApiProperty({ description: 'Hours spent (multiples of 0.25 e.g. 0.25, 0.5, 1.25, 2.0)', example: 2.5 })
    @IsNotEmpty()
    @IsNumber()
    @Min(0.25, { message: 'Minimum loggable duration is 0.25 hours (15 mins)' })
    hours: number;

    @ApiPropertyOptional({ description: 'Optional work note or description' })
    @IsOptional()
    @IsString()
    notes?: string;
}

