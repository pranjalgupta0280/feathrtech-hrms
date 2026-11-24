import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';
import { UserRole } from '../../common/constants/roles.enum';

@ApiTags('10. Admin Hub & Settings')
@Controller('api/v1/admin')
@UseGuards(JwtAuthGuard, PermissionsGuard, RolesGuard)
@Roles(UserRole.HR_ADMIN, UserRole.SUPER_ADMIN)
@ApiBearerAuth('jwt-auth')
export class AdminController {
    constructor(private readonly adminService: AdminService) { }

    // 1. Leave Policies
    @Get('leave-policies')
    @ApiOperation({ summary: 'Get all configured leave policies and assignments (Table 12)' })
        getLeavePolicies(@CurrentUser() actor: User) {
            return this.adminService.getLeavePolicies(actor);
        }

        @Post('leave-policies')
        @ApiOperation({ summary: 'Create or update leave policy' })
        saveLeavePolicy(@CurrentUser() actor: User, @Body() policy: any) {
            return this.adminService.saveLeavePolicy(actor, policy);
        }

        // 2. Approval Workflows
        @Get('approval-workflows')
        @ApiOperation({ summary: 'Get multi-level approval workflows (Table 12)' })
            getApprovalWorkflows(@CurrentUser() actor: User) {
                return this.adminService.getApprovalWorkflows(actor);
            }

            @Post('approval-workflows')
            @ApiOperation({ summary: 'Save approval workflow levels and escalation timers' })
            saveApprovalWorkflow(@CurrentUser() actor: User, @Body() workflow: any) {
                return this.adminService.saveApprovalWorkflow(actor, workflow);
            }

            // 3. Weekly Offs
            @Get('weekly-offs')
            @ApiOperation({ summary: 'Get weekly-off patterns per location (Table 12)' })
                getWeeklyOffs(@CurrentUser() actor: User) {
                    return this.adminService.getWeeklyOffs(actor);
                }

                @Post('weekly-offs')
                @ApiOperation({ summary: 'Save weekly-off pattern for location' })
                saveWeeklyOff(@CurrentUser() actor: User, @Body() weeklyOff: any) {
                    return this.adminService.saveWeeklyOff(actor, weeklyOff);
                }

                @Delete('weekly-offs/:identifier')
                @RequirePermission('leave.manage_types')
                @ApiOperation({ summary: 'Delete weekly-off pattern by id or location' })
                deleteWeeklyOff(@CurrentUser() actor: User, @Param('identifier') identifier: string) {
                    return this.adminService.deleteWeeklyOff(actor, identifier);
                }

                // 4. Employee HR Profiles
                @Get('employees')
                @RequirePermission('user.view_directory', 'user.create', 'user.edit_profile')
                @ApiOperation({ summary: 'List all employee HR records for profile management' })
                    getEmployees(@CurrentUser() actor: User) {
                        return this.adminService.getEmployees(actor);
                    }

                    @Patch('employees/:id')
                    @RequirePermission('user.edit_profile', 'user.edit_permissions', 'role.assign_to_user')
                    @ApiOperation({ summary: 'Update employee HR profile (joining date, DOB, manager, status)' })
                    updateEmployeeProfile(@CurrentUser() actor: User, @Param('id') id: string, @Body() dto: any) {
                        return this.adminService.updateEmployeeProfile(actor, id, dto);
                    }

                    // 5. Year-End Processing
                    @Get('year-end/preview')
                    @ApiOperation({ summary: 'Preview year-end carry forward, lapse and encashment' })
                    previewYearEnd() {
                        return this.adminService.previewYearEnd();
                    }

                    @Post('year-end/execute')
                    @ApiOperation({ summary: 'Execute year-end processing and roll over to 2027' })
                    executeYearEnd(@CurrentUser() actor: User) {
                        return this.adminService.executeYearEnd(actor);
                    }

                    // 6. Bulk Data Imports
                    @Post('import/:type')
                    @ApiOperation({ summary: 'Process bulk spreadsheet import for employees/balances/holidays/tasks' })
                    processImport(@CurrentUser() actor: User, @Param('type') type: string, @Body() body: { rows: any[] }) {
                        return this.adminService.processBulkImport(actor, type, body.rows);
                    }

                    // 7. Work Settings
                    @Get('work-settings')
                    @ApiOperation({ summary: 'Get system work settings, timesheet lock days and thresholds' })
                    getWorkSettings() {
                        return this.adminService.getWorkSettings();
                    }

                    @Patch('work-settings')
                    @ApiOperation({ summary: 'Update work settings' })
                    saveWorkSettings(@CurrentUser() actor: User, @Body() settings: any) {
                        return this.adminService.saveWorkSettings(actor, settings);
                    }

                    // 8. Notification Templates
                    @Get('notification-templates')
                    @ApiOperation({ summary: 'Get notification templates from Table 14' })
                    getNotificationTemplates() {
                        return this.adminService.getNotificationTemplates();
                    }

                    @Post('notification-templates')
                    @ApiOperation({ summary: 'Save notification template toggle and message' })
                    saveNotificationTemplate(@CurrentUser() actor: User, @Body() template: any) {
                        return this.adminService.saveNotificationTemplate(actor, template);
                    }

                    // 10. Approvers & User Account Creation
                    @Get('approvers')
                    @RequirePermission('user.create', 'user.edit_profile', 'user.view_directory')
                    @ApiOperation({ summary: 'Get list of available approvers for employee assignment' })
                        getAvailableApprovers(@CurrentUser() actor: User) {
                            return this.adminService.getAvailableApprovers(actor);
                        }

                        @Post('create-user')
                        @RequirePermission('user.create')
                        @ApiOperation({ summary: 'Create user account (Authorized HR / Super Admin / user.create permission)' })
                        createUserAccount(@CurrentUser() actor: User, @Body() dto: any) {
                            return this.adminService.createUserAccount(actor, dto);
                        }
                    }

