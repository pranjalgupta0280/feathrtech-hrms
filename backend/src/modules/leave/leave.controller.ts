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
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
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
import { SaveLeavePolicyDto } from './dto/save-leave-policy.dto';

@ApiTags('02. Leave Management')
@Controller(['api/v1/leaves', 'api/v1/leave'])
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth('jwt-auth')
export class LeaveController {
    constructor(private readonly leaveService: LeaveService) { }

    @Get('policy')
    @ApiOperation({ summary: 'Get current company leave policy (Accessible to all authenticated users)' })
    getCompanyPolicy(@CurrentUser() user: User) {
        return this.leaveService.getCompanyLeavePolicy(user);
    }

    @Post('policy')
    @UseGuards(RolesGuard)
    @Roles(UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Create or update company leave policy (Super Admin only)' })
    saveCompanyPolicy(@CurrentUser() user: User, @Body() dto: SaveLeavePolicyDto) {
        return this.leaveService.saveCompanyLeavePolicy(user, dto);
    }

    @Post('policy/upload-pdf')
    @UseGuards(RolesGuard)
    @Roles(UserRole.SUPER_ADMIN)
    @UseInterceptors(
        FileInterceptor('file', {
            storage: diskStorage({
                destination: './uploads/policies',
                filename: (req, file, cb) => {
                    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
                    cb(null, `policy-${uniqueSuffix}${extname(file.originalname)}`);
                },
            }),
            limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
            fileFilter: (req, file, cb) => {
                if (!file.mimetype.match(/\/(pdf)$/)) {
                    return cb(new BadRequestException('Only PDF files are allowed for leave policy scraping'), false);
                }
                cb(null, true);
            },
        }),
    )
    @ApiOperation({ summary: 'Upload a policy PDF document, scrape text and return extracted content (Super Admin only)' })
    uploadAndParsePolicyPdf(
        @CurrentUser() user: User,
        @UploadedFile() file: Express.Multer.File,
    ) {
        return this.leaveService.parseLeavePolicyPdf(user, file);
    }

    @Get('balances')
    @ApiOperation({ summary: 'Get current year leave balances & quotas for logged-in user' })
    getBalances(@CurrentUser() user: User) {
        return this.leaveService.getBalances(user);
    }

    @Post('apply')
    @HttpCode(201)
    @RequirePermission('leave.apply')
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
    @RequirePermission('leave.cancel_own')
    @ApiOperation({ summary: 'Cancel a pending leave request and restore pending balance' })
    cancelRequest(@CurrentUser() user: User, @Param('id') id: string) {
        return this.leaveService.cancelRequest(user.id, id);
    }

    @Post('admin/:id/cancel')
    @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Admin/HR revoke or cancel an approved or pending leave request' })
    adminCancelRequest(@CurrentUser() user: User, @Param('id') id: string) {
        return this.leaveService.adminCancelRequest(user.id, id);
    }

    @Get('team-requests')
    @ApiOperation({ summary: 'Get leave requests for direct reports (Managers) or all company leaves (HR/Admin)' })
    getTeamRequests(@CurrentUser() user: User) {
        return this.leaveService.getTeamOrAllRequests(user);
    }

    @Get('all-records')
    @ApiOperation({ summary: 'Get all company leave records across the organization for Management & HR' })
    getAllLeaveRecords(@CurrentUser() user: User) {
        return this.leaveService.getTeamOrAllRequests(user);
    }

    @Get('admin/records')
    @ApiOperation({ summary: 'Get all company leave records for Admin/Management view' })
    getAdminLeaveRecords(@CurrentUser() user: User) {
        return this.leaveService.getTeamOrAllRequests(user);
    }

    @Post('admin/adjust-balance')
    @RequirePermission('leave.adjust_balance')
    @ApiOperation({ summary: 'Manually credit or debit an employee leave balance (HR/Admin only)' })
    adjustBalance(@CurrentUser() user: User, @Body() dto: AdjustBalanceDto) {
        return this.leaveService.adjustBalance(user.id, dto);
    }

    @Post('admin/bulk-adjust-balance')
    @RequirePermission('leave.adjust_balance')
    @UseInterceptors(FileInterceptor('file'))
    @ApiOperation({ summary: 'Bulk credit or debit leave balances for many employees from a file or CSV (HR/Admin only)' })
    bulkAdjustBalance(
        @CurrentUser() user: User,
        @UploadedFile() file: Express.Multer.File,
        @Body() body: any,
    ) {
        return this.leaveService.bulkAdjustBalance(user.id, body, file);
    }

    @Post('admin/apply')
    @RequirePermission('leave.adjust_balance')
    @ApiOperation({ summary: 'Apply and auto-approve leave on behalf of an employee (HR/Admin only)' })
    adminApplyLeave(@CurrentUser() user: User, @Body() dto: AdminApplyLeaveDto) {
        return this.leaveService.adminApplyLeave(user.id, dto);
    }

    @Get('settings/overview')
    @RequirePermission('leave.view_all', 'leave.manage_types', 'leave.adjust_balance')
    @ApiOperation({ summary: 'Get leave types, policy rules and employee balances overview' })
    getLeaveSettingsOverview(@CurrentUser() user: User) {
        return this.leaveService.getLeaveSettingsOverview(user);
    }

    @Patch('settings')
    @RequirePermission('leave.manage_types', 'leave.adjust_balance')
    @ApiOperation({ summary: 'Update company leave quotas/policies or custom employee leave allowances' })
    saveLeaveSettings(@CurrentUser() user: User, @Body() body: any) {
        return this.leaveService.saveLeaveSettings(user, body);
    }

    @Get('types')
    @ApiOperation({ summary: 'Get all active leave types and their true IDs' })
        getLeaveTypes(@CurrentUser() user: User) {
            return this.leaveService.getLeaveTypes(user);
        }

        @Get('types/:id')
        @ApiOperation({ summary: 'Get details and rule settings for a specific leave type (SCR-AD-02)' })
        getLeaveTypeById(@Param('id') id: string) {
            return this.leaveService.getLeaveTypeById(id);
        }

        @Patch('types/:id')
        @RequirePermission('leave.manage_types')
        @ApiOperation({ summary: 'Update leave type settings and policy rules (SCR-AD-02 / Table 13)' })
        updateLeaveType(@Param('id') id: string, @Body() dto: UpdateLeaveTypeDto) {
            return this.leaveService.updateLeaveType(id, dto);
        }
        @Post('types')
        @RequirePermission('leave.manage_types')
        @ApiOperation({ summary: 'Create a new leave type' })
        createLeaveType(
            @CurrentUser() user: User,
            @Body() dto: CreateLeaveTypeDto,
        ) {
            return this.leaveService.CreateLeaveType(user, dto);
        }

        @Delete('types/:id')
        @RequirePermission('leave.manage_types')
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
        @RequirePermission('leave.approve_hr', 'leave.view_all')
        @ApiOperation({ summary: 'Get all leave requests escalated to HR due to 48-hour manager timeout' })
        getEscalatedInbox(@CurrentUser() user: User) {
            return this.leaveService.getEscalatedRequests(user);
        }

        @Get('admin/escalations')
        @UseGuards(RolesGuard)
        @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN, UserRole.MANAGEMENT)
        @RequirePermission('leave.approve_hr', 'leave.view_all')
        @ApiOperation({ summary: 'Get 48h escalated requests (alias for HR/Admin)' })
        getAdminEscalations(@CurrentUser() user: User) {
            return this.leaveService.getEscalatedRequests(user);
        }

        @Get('hr-inbox')
        @UseGuards(RolesGuard)
        @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
        @RequirePermission('leave.approve_hr', 'leave.view_all')
        @ApiOperation({ summary: 'Get leave requests waiting for second-layer HR approval' })
        getHRInbox(@CurrentUser() user: User) {
            return this.leaveService.getHRPendingInbox(user);
        }

        @Get('admin/inbox')
        @UseGuards(RolesGuard)
        @Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN, UserRole.MANAGEMENT)
        @RequirePermission('leave.approve_hr', 'leave.view_all')
        @ApiOperation({ summary: 'Get leave requests waiting for second-layer HR approval (alias for HR/Admin)' })
        getAdminInbox(@CurrentUser() user: User) {
            return this.leaveService.getHRPendingInbox(user);
        }

        @Get('manager/inbox')
        @ApiOperation({ summary: 'Get manager direct report pending approvals' })
        getManagerInbox(@CurrentUser() user: User) {
            return this.leaveService.getManagerPendingInbox(user.id, user.companyId);
        }

        @Post('hr-bulk-review')
        @RequirePermission('leave.approve_hr')
        @ApiOperation({ summary: 'Bulk approve or reject leave requests at the HR review layer' })
        hrBulkReview(
            @CurrentUser() user: User,
            @Body() dto: { requestIds: string[]; action: 'Approved' | 'Rejected'; comments?: string },
        ) {
            return this.leaveService.hrBulkReviewRequests(user.id, dto.requestIds, dto.action, dto.comments);
        }

        @Post(':id/hr-review')
        @RequirePermission('leave.approve_hr')
        @ApiOperation({ summary: 'Approve or reject a leave request at the HR review layer' })
        hrReview(
            @CurrentUser() user: User,
            @Param('id') requestId: string,
            @Body() dto: { action: 'Approved' | 'Rejected'; comments?: string },
        ) {
            return this.leaveService.hrReviewRequest(user.id, requestId, dto.action, dto.comments);
        }

        @Post('manager-bulk-review')
        @ApiOperation({ summary: 'Bulk approve or reject leave requests at the Manager review layer' })
        managerBulkReview(
            @CurrentUser() user: User,
            @Body() dto: { requestIds: string[]; action: 'Approved' | 'Allowed' | 'Rejected' | 'Returned'; comments?: string },
        ) {
            return this.leaveService.managerBulkReviewRequests(user.id, dto.requestIds, dto.action, dto.comments);
        }

        @Post(':id/manager-review')
        @ApiOperation({ summary: 'Approve or reject a leave request at the Manager review layer (forwards to next RM or final Approved)' })
        managerReview(
            @CurrentUser() user: User,
            @Param('id') requestId: string,
            @Body() dto: { action: 'Approved' | 'Allowed' | 'Rejected' | 'Returned'; comments?: string },
        ) {
            return this.leaveService.managerReviewRequest(user.id, requestId, dto.action, dto.comments);
        }

        @Post(':id/return')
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
        getLedger(@CurrentUser() user: User, @Query('leaveTypeId') leaveTypeId ?: string) {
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
