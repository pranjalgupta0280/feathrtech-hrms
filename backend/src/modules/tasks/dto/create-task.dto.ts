// backend/src/modules/tasks/dto/create-task.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsUUID, IsNumber, IsArray, ValidateNested } from 'class-validator';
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

    @ApiPropertyOptional({ example: 'uuid-assignee-user-id' })
    @IsOptional()
    @IsUUID()
    assigneeId?: string;

    @ApiPropertyOptional({ example: 'High', enum: ['Low', 'Medium', 'High', 'Critical'] })
    @IsOptional()
    @IsString()
    priority?: string;

    @ApiPropertyOptional({ example: '2026-11-04' })
    @IsOptional()
    @IsString()
    startDate?: string;

    @ApiPropertyOptional({ example: '2026-11-08' })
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

