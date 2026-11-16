// backend/src/modules/leave/leave.controller.ts
import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    UseGuards,
    HttpCode,
    Query,
    UseInterceptors,
    UploadedFile,
    BadRequestException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { LeaveService } from './leave.service';
import { ApplyLeaveDto } from './dto/apply-leave.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/constants/roles.enum';
import { AdjustBalanceDto, AdminApplyLeaveDto } from './dto/admin-leave.dto';
import { UpdateLeaveTypeDto } from './dto/update-leave-type.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { CreateLeaveTypeDto } from './dto/create-leave-type.dto';

@ApiTags('02. Leave Management')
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

    @Get('all-records')
    @UseGuards(RolesGuard)
    @Roles(UserRole.REPORTING_MANAGER, UserRole.MANAGEMENT, UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Get all company leave records across the organization for Management & HR' })
    getAllLeaveRecords(@CurrentUser() user: User) {
        return this.leaveService.getTeamOrAllRequests(user);
    }

    @Get('admin/records')
    @UseGuards(RolesGuard)
    @Roles(UserRole.REPORTING_MANAGER, UserRole.MANAGEMENT, UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Get all company leave records for Admin/Management view' })
    getAdminLeaveRecords(@CurrentUser() user: User) {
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

    @Get('types')
    @ApiOperation({ summary: 'Get all active leave types and their true IDs' })
    getLeaveTypes() {
        return this.leaveService.getLeaveTypes();
    }

    @Get('types/:id')
    @ApiOperation({ summary: 'Get details and rule settings for a specific leave type (SCR-AD-02)' })
    getLeaveTypeById(@Param('id') id: string) {
        return this.leaveService.getLeaveTypeById(id);
    }

    @Patch('types/:id')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Update leave type settings and policy rules (SCR-AD-02 / Table 13)' })
    updateLeaveType(@Param('id') id: string, @Body() dto: UpdateLeaveTypeDto) {
        return this.leaveService.updateLeaveType(id, dto);
    }
    @Post('types')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Create a new leave type' })
    createLeaveType(
        @CurrentUser() user: User,
        @Body() dto: CreateLeaveTypeDto,
    ) {
        return this.leaveService.CreateLeaveType(user, dto);
    }

    @Delete('types/:id')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Delete a leave type' })
    deleteLeaveType(
        @CurrentUser() user: User,
        @Param('id') id: string,
    ) {
        return this.leaveService.deleteLeaveType(user, id);
    }


    @Get('escalated-inbox')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Get all leave requests escalated to HR due to 48-hour manager timeout' })
    getEscalatedInbox() {
        return this.leaveService.getEscalatedRequests();
    }

    @Get('admin/escalations')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN, UserRole.MANAGEMENT)
    @ApiOperation({ summary: 'Get 48h escalated requests (alias for HR/Admin)' })
    getAdminEscalations() {
        return this.leaveService.getEscalatedRequests();
    }

    @Get('hr-inbox')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Get leave requests waiting for second-layer HR approval' })
    getHRInbox() {
        return this.leaveService.getHRPendingInbox();
    }

    @Get('admin/inbox')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN, UserRole.MANAGEMENT)
    @ApiOperation({ summary: 'Get leave requests waiting for second-layer HR approval (alias for HR/Admin)' })
    getAdminInbox() {
        return this.leaveService.getHRPendingInbox();
    }

    @Get('manager/inbox')
    @UseGuards(RolesGuard)
    @Roles(UserRole.REPORTING_MANAGER, UserRole.PROJECT_MANAGER, UserRole.MANAGEMENT, UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Get manager direct report pending approvals' })
    getManagerInbox(@CurrentUser() user: User) {
        return this.leaveService.getManagerPendingInbox(user.id);
    }

    @Post(':id/hr-review')
    @UseGuards(RolesGuard)
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Approve or reject a leave request at the HR review layer' })
    hrReview(
        @CurrentUser() user: User,
        @Param('id') requestId: string,
        @Body() dto: { action: 'Approved' | 'Rejected'; comments?: string },
    ) {
        return this.leaveService.hrReviewRequest(user.id, requestId, dto.action, dto.comments);
    }

    @Post(':id/manager-review')
    @UseGuards(RolesGuard)
    @Roles(UserRole.REPORTING_MANAGER, UserRole.MANAGEMENT, UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Approve or reject a leave request at the Manager review layer (forwards to Pending HR)' })
    managerReview(
        @CurrentUser() user: User,
        @Param('id') requestId: string,
        @Body() dto: { action: 'Approved' | 'Rejected'; comments?: string },
    ) {
        return this.leaveService.managerReviewRequest(user.id, requestId, dto.action, dto.comments);
    }

    @Post(':id/return')
    @UseGuards(RolesGuard)
    @Roles(UserRole.REPORTING_MANAGER, UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Return a pending leave request back to the employee for clarification' })
    returnRequest(
        @CurrentUser() user: User,
        @Param('id') requestId: string,
        @Body() dto: { comments: string },
    ) {
        return this.leaveService.returnRequest(user.id, requestId, dto.comments);
    }

    @Post(':id/resubmit')
    @ApiOperation({ summary: 'Edit and resubmit a returned leave request' })
    editAndResubmit(
        @CurrentUser() user: User,
        @Param('id') requestId: string,
        @Body() dto: ApplyLeaveDto & { isUnpaid?: boolean },
    ) {
        return this.leaveService.editAndResubmit(user.id, requestId, dto);
    }

    @Get('ledger')
    @ApiOperation({ summary: 'Get full credit/debit audit trail and running balance ledger (Section 4.4)' })
    @ApiQuery({ name: 'leaveTypeId', required: false })
    getLedger(@CurrentUser() user: User, @Query('leaveTypeId') leaveTypeId?: string) {
        return this.leaveService.getEmployeeLedger(user.id, leaveTypeId);
    }

    @Get('pending')
    @ApiOperation({ summary: 'Get all pending leave requests for the current user or their team' })
    getPendingRequests(@CurrentUser() user: User) {
        return this.leaveService.getPendingRequests(user);
    }

    @Get('detail/:id')
    @ApiOperation({ summary: 'Get full leave request details and approver info' })
    getLeaveDetail(@Param('id') id: string) {
        return this.leaveService.getLeaveDetail(id);
    }

    @Post('upload-attachment')
    @UseInterceptors(
        FileInterceptor('file', {
            storage: diskStorage({
                destination: './uploads/attachments',
                filename: (req, file, cb) => {
                    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
                    cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
                },
            }),
            limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
            fileFilter: (req, file, cb) => {
                if (!file.mimetype.match(/\/(jpg|jpeg|png|pdf)$/)) {
                    return cb(new BadRequestException('Only PDF, JPG, and PNG files are allowed'), false);
                }
                cb(null, true);
            },
        }),
    )
    uploadAttachment(@UploadedFile() file: Express.Multer.File) {
        if (!file) throw new BadRequestException('No file uploaded');
        const attachmentUrl = `/uploads/attachments/${file.filename}`;
        return {
            message: 'File uploaded successfully',
            attachmentUrl,
            filename: file.originalname,
            size: file.size,
        };
    }
    @Patch(':id/resubmit')
    @ApiOperation({ summary: 'Edit and resubmit a returned leave request' })
    resubmitReturnedLeave(
        @CurrentUser() user: User,
        @Param('id') id: string,
        @Body() dto: ApplyLeaveDto,
    ) {
        return this.leaveService.editAndResubmit(user.id, id, dto);
    }
}
