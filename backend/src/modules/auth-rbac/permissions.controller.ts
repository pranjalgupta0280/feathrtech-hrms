// backend/src/modules/auth-rbac/permissions.controller.ts
import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Permission } from './entities/permission.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';

@ApiTags('00. Roles & Permissions')
@ApiBearerAuth('jwt-auth')
@Controller('api/v1/permissions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PermissionsController {
    constructor(
        @InjectRepository(Permission)
        private readonly permissionRepo: Repository<Permission>,
    ) { }

    @Get()
    @ApiOperation({ summary: 'List all system permissions grouped by module' })
    @RequirePermission('role.view', 'role.assign_permissions')
    async findAll() {
        const permissions = await this.permissionRepo.find({
            order: { module: 'ASC', action: 'ASC' },
        });

        // Group permissions by module for fast frontend rendering
        const modules: Record<string, Permission[]> = {};
        for (const p of permissions) {
            if (!modules[p.module]) {
                modules[p.module] = [];
            }
            modules[p.module].push(p);
        }

        return {
            total: permissions.length,
            modules,
            permissions,
        };
    }
}
