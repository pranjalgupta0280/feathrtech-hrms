// backend/src/modules/auth-rbac/roles.controller.ts
import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { RolesService, CreateRoleDto, UpdateRoleDto } from './roles.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from './entities/user.entity';

@ApiTags('00. Roles & Permissions')
@ApiBearerAuth('jwt-auth')
@Controller('api/v1/roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
    constructor(private readonly rolesService: RolesService) { }

    @Get()
    @ApiOperation({ summary: 'List all system and custom roles with user counts' })
    @RequirePermission('role.view')
    findAll() {
        return this.rolesService.findAll();
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get details of a single role with attached permissions' })
    @RequirePermission('role.view')
    findOne(@Param('id') id: string) {
        return this.rolesService.findOne(id);
    }

    @Post()
    @ApiOperation({ summary: 'Create a new custom company role with permissions' })
    @RequirePermission('role.create')
    create(@Body() dto: CreateRoleDto, @CurrentUser() user: User) {
        return this.rolesService.create(dto, user);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update an existing role name, description, or permissions' })
    @RequirePermission('role.edit')
    update(
        @Param('id') id: string,
        @Body() dto: UpdateRoleDto,
        @CurrentUser() user: User,
    ) {
        return this.rolesService.update(id, dto, user);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete a custom role (blocked if system role or users assigned)' })
    @RequirePermission('role.delete')
    delete(@Param('id') id: string, @CurrentUser() user: User) {
        return this.rolesService.delete(id, user);
    }

    @Post(':id/permissions')
    @ApiOperation({ summary: 'Assign a list of permission IDs to a role' })
    @RequirePermission('role.assign_permissions')
    assignPermissions(
        @Param('id') roleId: string,
        @Body('permissionIds') permissionIds: string[],
        @CurrentUser() user: User,
    ) {
        return this.rolesService.assignPermissions(roleId, permissionIds, user);
    }

    @Post('assign-to-user')
    @ApiOperation({ summary: 'Assign a role to an employee account' })
    @RequirePermission('role.assign_to_user')
    assignRoleToUser(@Body() body: { userId: string; roleId: string }) {
        return this.rolesService.assignRoleToUser(body.userId, body.roleId);
    }

    @Post('remove-from-user')
    @ApiOperation({ summary: 'Remove a role from an employee account' })
    @RequirePermission('role.assign_to_user')
    removeRoleFromUser(@Body() body: { userId: string; roleId: string }) {
        return this.rolesService.removeRoleFromUser(body.userId, body.roleId);
    }
}
