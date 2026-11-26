// backend/src/modules/leave/dto/save-leave-policy.dto.ts
import { IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SaveLeavePolicyDto {
    @ApiPropertyOptional({ example: 'Company Leave Policy 2026' })
    @IsString()
    @IsOptional()
    title?: string;

    @ApiPropertyOptional({ example: 'v2.1' })
    @IsString()
    @IsOptional()
    version?: string;

    @ApiPropertyOptional({ example: '2026-01-01' })
    @IsString()
    @IsOptional()
    effectiveDate?: string;

    @ApiProperty({ description: 'Full text content or scraped markdown of the leave policy' })
    @IsString()
    @IsNotEmpty()
    content: string;

    @ApiPropertyOptional({ description: 'Relative URL to the uploaded original PDF file' })
    @IsString()
    @IsOptional()
    documentUrl?: string;

    @ApiPropertyOptional({ description: 'Original filename of the uploaded PDF' })
    @IsString()
    @IsOptional()
    fileName?: string;
}
