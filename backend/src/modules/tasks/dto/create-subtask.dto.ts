// backend/src/modules/tasks/dto/create-subtask.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsUUID } from 'class-validator';

export class CreateSubtaskDto {
    @ApiProperty({ example: 'Write unit tests for state machine transitions' })
    @IsString()
    @IsNotEmpty()
    title: string;

    @ApiPropertyOptional({ example: 'uuid-assignee-id' })
    @IsOptional()
    @IsUUID()
    assigneeId?: string;

    @ApiPropertyOptional({ example: '2026-11-06' })
    @IsOptional()
    @IsString()
    dueDate?: string;

    @ApiPropertyOptional({ example: 'uuid-parent-subtask-id' })
    @IsOptional()
    @IsUUID()
    parentSubtaskId?: string;
}

