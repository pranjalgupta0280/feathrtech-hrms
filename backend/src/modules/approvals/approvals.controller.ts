// backend/src/modules/approvals/approvals.controller.ts
import { Controller, Get, Param, Post, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApprovalsService } from './approvals.service';
import { ReviewLeaveDto } from './dto/review-leave.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/constants/roles.enum';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';

@ApiTags('03. Approvals Inbox')
@Controller('api/v1/approvals')
@UseGuards(JwtAuthGuard, PermissionsGuard, RolesGuard)
@Roles(
    UserRole.REPORTING_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.MANAGEMENT,
    UserRole.HR_ADMIN,
    UserRole.SUPER_ADMIN,
)
@RequirePermission('leave.approve_manager', 'leave.approve_hr')
@ApiBearerAuth('jwt-auth')
export class ApprovalsController {
    constructor(private readonly approvalsService: ApprovalsService) { }

    @Get('inbox')
    @ApiOperation({ summary: 'Get pending leave requests awaiting approval for the logged-in manager/admin' })
    getInbox(@CurrentUser() user: User) {
        return this.approvalsService.getPendingInbox(user);
    }

    @Post(':id/review')
    @ApiOperation({ summary: 'Approve or reject a pending leave request' })
    reviewRequest(
        @CurrentUser() user: User,
        @Param('id') id: string,
        @Body() dto: ReviewLeaveDto,
    ) {
        return this.approvalsService.reviewLeaveRequest(user, id, dto);
    }
}
