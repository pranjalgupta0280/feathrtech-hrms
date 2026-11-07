// backend/src/modules/tasks/dto/update-task.dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsString,
    IsOptional,
    IsUUID,
    IsNumber,
    IsArray,
    ArrayMaxSize,
} from 'class-validator';

export class UpdateTaskDto {
    @ApiPropertyOptional({ example: 'Updated task title' })
    @IsOptional()
    @IsString()
    title?: string;

    @ApiPropertyOptional({ example: 'Updated scope and requirements...' })
    @IsOptional()
    @IsString()
    description?: string;

    @ApiPropertyOptional({ example: 'In Progress', enum: ['To Do', 'In Progress', 'In Review', 'Done', 'Blocked', 'Cancelled'] })
    @IsOptional()
    @IsString()
    status?: string;

    @ApiPropertyOptional({ example: 'High', enum: ['Low', 'Medium', 'High', 'Critical'] })
    @IsOptional()
    @IsString()
    priority?: string;

    @ApiPropertyOptional({ example: 'uuid-project-id' })
    @IsOptional()
    @IsUUID()
    projectId?: string;

    @ApiPropertyOptional({ example: '2026-11-12' })
    @IsOptional()
    @IsString()
    dueDate?: string;

    @ApiPropertyOptional({ example: 10.5 })
    @IsOptional()
    @IsNumber()
    estimatedHours?: number;

    @ApiPropertyOptional({ example: 'Blocked by database migration' })
    @IsOptional()
    @IsString()
    blockedReason?: string;

    @ApiPropertyOptional({ example: ['uuid-user-1', 'uuid-user-2'], description: 'List of up to 10 assignee IDs' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10, { message: 'A task can have a maximum of 10 assignees' })
    @IsUUID('4', { each: true })
    assigneeIds?: string[];

    @ApiPropertyOptional({ example: ['uuid-user-3', 'uuid-user-4'], description: 'List of up to 10 watcher IDs' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10, { message: 'A task can have a maximum of 10 watchers' })
    @IsUUID('4', { each: true })
    watcherIds?: string[];
}

