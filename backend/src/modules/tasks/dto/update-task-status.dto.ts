// backend/src/modules/tasks/dto/update-task-status.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsIn } from 'class-validator';

export class UpdateTaskStatusDto {
    @ApiProperty({
        example: 'In Progress',
        enum: ['To Do', 'In Progress', 'In Review', 'Done', 'Blocked', 'Cancelled'],
    })
    @IsString()
    @IsNotEmpty()
    @IsIn(['To Do', 'In Progress', 'In Review', 'Done', 'Blocked', 'Cancelled'])
    status: string;

    @ApiPropertyOptional({ example: 'Moving to in progress after sprint grooming' })
    @IsOptional()
    @IsString()
    comment?: string;

    @ApiPropertyOptional({ example: 'Waiting on external API gateway credentials' })
    @IsOptional()
    @IsString()
    blockedReason?: string;
}

