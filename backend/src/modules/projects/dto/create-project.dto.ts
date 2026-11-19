// backend/src/modules/projects/dto/create-project.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsNotEmpty,
    IsString,
    IsOptional,
    IsUUID,
    IsNumber,
    IsIn,
    Matches,
    IsArray,
} from 'class-validator';

export class CreateProjectDto {
    @ApiProperty({ description: 'Project name (unique among active projects)', example: 'Client Portal Revamp' })
    @IsNotEmpty()
    @IsString()
    name: string;

    @ApiPropertyOptional({ description: 'Optional project template', example: 'Standard Agile Delivery' })
    @IsOptional()
    @IsString()
    template?: string;

    @ApiProperty({ description: 'Project type', enum: ['Client', 'Internal', 'Support'], example: 'Client' })
    @IsNotEmpty()
    @IsIn(['Client', 'Internal', 'Support'])
    type: string;

    @ApiPropertyOptional({ description: 'Client name (required for Client projects)', example: 'Acme Global Corp' })
    @IsOptional()
    @IsString()
    clientName?: string;

    @ApiPropertyOptional({ description: 'Project Manager user UUID', example: 'uuid-pm-user' })
    @IsOptional()
    @IsUUID()
    pmId?: string;

    @ApiPropertyOptional({ description: 'Initial project member user UUIDs', type: [String] })
    @IsOptional()
    @IsArray()
    @IsUUID('4', { each: true })
    memberIds?: string[];

    @ApiPropertyOptional({ description: 'Executive sponsor user UUID', example: 'uuid-sponsor-user' })
    @IsOptional()
    @IsUUID()
    sponsorId?: string;

    @ApiProperty({ description: 'Department responsible', example: 'Engineering' })
    @IsNotEmpty()
    @IsString()
    department: string;

    @ApiProperty({ description: 'Planned start date (YYYY-MM-DD)', example: '2026-09-01' })
    @IsNotEmpty()
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'startDate must be formatted as YYYY-MM-DD' })
    startDate: string;

    @ApiProperty({ description: 'Target end date (YYYY-MM-DD)', example: '2026-12-15' })
    @IsNotEmpty()
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'targetEndDate must be formatted as YYYY-MM-DD' })
    targetEndDate: string;

    @ApiProperty({ description: 'Priority level', enum: ['Critical', 'High', 'Medium', 'Low'], example: 'High' })
    @IsNotEmpty()
    @IsIn(['Critical', 'High', 'Medium', 'Low'])
    priority: string;

    @ApiPropertyOptional({ description: 'Total budgeted hours for effort burn tracking', example: 500 })
    @IsOptional()
    @IsNumber()
    budgetHours?: number;

    @ApiProperty({ description: 'Visibility', enum: ['Members only', 'Everyone'], default: 'Members only' })
    @IsNotEmpty()
    @IsIn(['Members only', 'Everyone'])
    visibility: string;

    @ApiPropertyOptional({ description: 'Project description or charter' })
    @IsOptional()
    @IsString()
    description?: string;
}

export class UpdateProjectDto extends CreateProjectDto {
    @ApiPropertyOptional({ description: 'Project lifecycle status', enum: ['Active', 'On Hold', 'Cancelled', 'Completed'] })
    @IsOptional()
    @IsIn(['Active', 'On Hold', 'Cancelled', 'Completed'])
    status?: string;

    @ApiPropertyOptional({ description: 'Manual health override: Green, Amber, Red' })
    @IsOptional()
    @IsIn(['Green', 'Amber', 'Red'])
    health?: string;

    @ApiPropertyOptional({ description: 'Reason for health override or status change' })
    @IsOptional()
    @IsString()
    healthOverrideReason?: string;
}

