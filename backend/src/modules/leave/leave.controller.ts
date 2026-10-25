// backend/src/modules/leave/leave.controller.ts
import { Controller, Get, Post, Body, Param, UseGuards, HttpCode } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { LeaveService } from './leave.service';
import { ApplyLeaveDto } from './dto/apply-leave.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/constants/roles.enum';
import { AdjustBalanceDto, AdminApplyLeaveDto } from '../leave/dto/amin-leave.dto';

@ApiTags('03. Leave Management')
@Controller('api/v1/leaves')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('jwt-auth')
export class LeaveController {
    constructor(private readonly leaveService: LeaveService) { }

    @Get('balances')
    @ApiOperation({ summary: 'Get current year leave balances & quotas for logged-in user' })
    getBalances(@CurrentUser() user: User) {
        return this.leaveService.getBalances(user.id);
    }

    @Post('apply')
    @HttpCode(201)
    @ApiOperation({ summary: 'Apply for leave (validates balance & routing to reporting manager)' })
    applyLeave(@CurrentUser() user: User, @Body() dto: ApplyLeaveDto) {
        return this.leaveService.applyLeave(user.id, dto);
    }

    @Get('requests')
    @ApiOperation({ summary: 'Get leave application history for logged-in user' })
    getMyRequests(@CurrentUser() user: User) {
        return this.leaveService.getMyRequests(user.id);
    }

    @Post(':id/cancel')
    @ApiOperation({ summary: 'Cancel a pending leave request and restore pending balance' })
    cancelRequest(@CurrentUser() user: User, @Param('id') id: string) {
        return this.leaveService.cancelRequest(user.id, id);
    }

    @Get('team-requests')
    @UseGuards(RolesGuard)
    @Roles(UserRole.REPORTING_MANAGER, UserRole.MANAGEMENT, UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Get leave requests for direct reports (Managers) or all company leaves (HR/Admin)' })
    getTeamRequests(@CurrentUser() user: User) {
        return this.leaveService.getTeamOrAllRequests(user);
    }

    @Post('admin/adjust-balance')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Manually credit or debit an employee leave balance (HR/Admin only)' })
    adjustBalance(@CurrentUser() user: User, @Body() dto: AdjustBalanceDto) {
        return this.leaveService.adjustBalance(user.id, dto);
    }

    @Post('admin/apply')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Apply and auto-approve leave on behalf of an employee (HR/Admin only)' })
    adminApplyLeave(@CurrentUser() user: User, @Body() dto: AdminApplyLeaveDto) {
        return this.leaveService.adminApplyLeave(user.id, dto);
    }
}