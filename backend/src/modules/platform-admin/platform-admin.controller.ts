import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PlatformAdminService } from './platform-admin.service';
import { CreateCompanyDto } from './dto/create-company.dto';

@ApiTags('00. Platform Admin & Multi-Tenant SaaS')
@Controller('api/v1/platform')
export class PlatformAdminController {
    constructor(private readonly platformAdminService: PlatformAdminService) { }

    @Post('auth/login')
    @ApiOperation({ summary: 'Platform Admin login' })
    async login(@Body() dto: { email: string; password?: string }) {
        return this.platformAdminService.login(dto);
    }

    @Get('dashboard')
    @ApiOperation({ summary: 'Platform-wide cross-tenant metrics' })
    async getDashboardMetrics() {
        return this.platformAdminService.getDashboardMetrics();
    }

    @Get('companies')
    @ApiOperation({ summary: 'List all client companies with tenant statistics' })
    async getCompanies(
        @Query('status') status?: string,
        @Query('search') search?: string,
    ) {
        return this.platformAdminService.getCompanies(status, search);
    }

    @Post('companies')
    @ApiOperation({ summary: 'Create a new client company and its initial Super Admin' })
    async createCompany(@Body() dto: CreateCompanyDto) {
        return this.platformAdminService.createCompany(dto);
    }

    @Get('companies/:id')
    @ApiOperation({ summary: 'Get detailed company profile and members' })
    async getCompanyDetails(@Param('id') id: string) {
        return this.platformAdminService.getCompanyDetails(id);
    }

    @Patch('companies/:id/suspend')
    @ApiOperation({ summary: 'Suspend client company and its members' })
    async suspendCompany(@Param('id') id: string) {
        return this.platformAdminService.suspendCompany(id);
    }

    @Patch('companies/:id/activate')
    @ApiOperation({ summary: 'Reactivate suspended client company and its members' })
    async activateCompany(@Param('id') id: string) {
        return this.platformAdminService.activateCompany(id);
    }

    @Get('companies/:id/users')
    @ApiOperation({ summary: 'View members belonging to a client company' })
    async getCompanyUsers(@Param('id') id: string) {
        return this.platformAdminService.getCompanyUsers(id);
    }

    @Patch('super-admins/:id/password')
    @ApiOperation({ summary: 'Change password for a company Super Admin' })
    async updateSuperAdminPassword(
        @Param('id') id: string,
        @Body() dto: { newPassword: string },
    ) {
        return this.platformAdminService.updateSuperAdminPassword(id, dto.newPassword);
    }

    @Delete('super-admins/:id')
    @ApiOperation({ summary: 'Delete a company Super Admin' })
    async deleteSuperAdmin(@Param('id') id: string) {
        return this.platformAdminService.deleteSuperAdmin(id);
    }
}
