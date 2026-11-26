// backend/src/modules/approvals/dto/review-leave.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    ValidateIf,
} from 'class-validator';

export enum ApprovalAction {
    APPROVED = 'Approved',
    REJECTED = 'Rejected',
    RETURNED = 'Returned',
    ALLOWED = 'Allowed',
}

export class ReviewLeaveDto {
    @ApiProperty({
        enum: ApprovalAction,
        example: ApprovalAction.APPROVED,
        description: 'Action to take on the leave request',
    })
    @IsEnum(ApprovalAction)
    @IsNotEmpty()
    action: ApprovalAction;

    @ApiPropertyOptional({
        example: 'Approved. Enjoy your time off!',
        description: 'Optional comments or reason for rejection/approval',
    })
    @IsOptional()
    @IsString()
    comments?: string;

    @ValidateIf((dto) => dto.action === ApprovalAction.RETURNED)
    @IsString()
    @IsNotEmpty()
    remarks?: string;
}