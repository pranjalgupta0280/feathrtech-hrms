// backend/src/modules/tasks/dto/create-task.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsNotEmpty,
    IsString,
    IsOptional,
    IsUUID,
    IsNumber,
    IsArray,
    ArrayMaxSize,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateSubtaskInlineDto {
    @ApiProperty({ example: 'Implement login validation logic' })
    @IsString()
    @IsNotEmpty()
    title: string;

    @ApiPropertyOptional({ example: 'uuid-user-id' })
    @IsOptional()
    @IsUUID()
    assigneeId?: string;

    @ApiPropertyOptional({ example: '2026-11-10' })
    @IsOptional()
    @IsString()
    dueDate?: string;

    @ApiPropertyOptional({ type: () => [CreateSubtaskInlineDto] })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateSubtaskInlineDto)
    children?: CreateSubtaskInlineDto[];
}

export class CreateTaskDto {
    @ApiProperty({ example: 'Migrate biometric re-auth guard to JWT session' })
    @IsString()
    @IsNotEmpty()
    title: string;

    @ApiPropertyOptional({ example: 'Detailed requirements for biometric security flow...' })
    @IsOptional()
    @IsString()
    description?: string;

    @ApiPropertyOptional({ example: 'uuid-project-id' })
    @IsOptional()
    @IsUUID()
    projectId?: string;

    @ApiPropertyOptional({ example: 'uuid-assignee-user-id', description: 'Single/primary assignee ID (legacy)' })
    @IsOptional()
    @IsUUID()
    assigneeId?: string;

    @ApiPropertyOptional({
        example: ['uuid-user-1', 'uuid-user-2'],
        description: 'Multiple assignees (up to 10). Must be free on the chosen due date.',
    })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10, { message: 'A task can have a maximum of 10 assignees' })
    @IsUUID('4', { each: true })
    assigneeIds?: string[];

    @ApiPropertyOptional({
        example: ['uuid-user-3', 'uuid-user-4'],
        description: 'Watchers for task updates (up to 10).',
    })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10, { message: 'A task can have a maximum of 10 watchers' })
    @IsUUID('4', { each: true })
    watcherIds?: string[];

    @ApiPropertyOptional({ example: 'High', enum: ['Low', 'Medium', 'High', 'Critical'] })
    @IsOptional()
    @IsString()
    priority?: string;

    @ApiPropertyOptional({ example: '2026-11-04' })
    @IsOptional()
    @IsString()
    startDate?: string;

    @ApiProperty({
        example: '2026-11-08',
        description: 'Target due date. Required to evaluate assignee availability.',
    })
    @IsOptional()
    @IsString()
    dueDate?: string;

    @ApiPropertyOptional({ example: 8.5 })
    @IsOptional()
    @IsNumber()
    estimatedHours?: number;

    @ApiPropertyOptional({ type: [CreateSubtaskInlineDto] })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateSubtaskInlineDto)
    subtasks?: CreateSubtaskInlineDto[];
}
