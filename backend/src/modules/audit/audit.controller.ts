// backend/src/modules/audit/audit.controller.ts
import {
    Controller,
    Get,
    Patch,
    Post,
    Query,
    Body,
    UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../common/constants/roles.enum';
import { User } from '../auth-rbac/entities/user.entity';
import { AuditService } from './audit.service';
import { QueryAuditDto } from './dto/query-audit.dto';
import { UpdateAuditSettingDto } from './dto/update-audit-setting.dto';

@ApiTags('13. Audit & Compliance Logs')
@Controller('api/v1/audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
    UserRole.SUPER_ADMIN,
    UserRole.HR_ADMIN,
    UserRole.MANAGEMENT,
    UserRole.PROJECT_MANAGER,
    UserRole.REPORTING_MANAGER,
)
@ApiBearerAuth('jwt-auth')
export class AuditController {
    constructor(private readonly auditService: AuditService) { }

    @Get('logs')
    @ApiOperation({ summary: 'Get enterprise audit logs with category segregation & search' })
    async getLogs(
        @CurrentUser() actor: User,
        @Query() query: QueryAuditDto,
    ) {
        return this.auditService.getLogs(actor.companyId || undefined, query);
    }

    @Get('settings')
    @ApiOperation({ summary: 'Get company audit & compliance tracking settings' })
    async getSettings(@CurrentUser() actor: User) {
        return this.auditService.getSettings(actor.companyId || undefined);
    }

    @Patch('settings')
    @Roles(UserRole.SUPER_ADMIN, UserRole.HR_ADMIN)
    @ApiOperation({ summary: 'Update audit tracking toggles and retention policy' })
    async updateSettings(
        @CurrentUser() actor: User,
        @Body() dto: UpdateAuditSettingDto,
    ) {
        return this.auditService.updateSettings(actor.companyId || null, dto, actor);
    }

    @Get('export')
    @ApiOperation({ summary: 'Export audit logs for compliance review' })
    async exportLogs(
        @CurrentUser() actor: User,
        @Query() query: QueryAuditDto,
    ) {
        return this.auditService.exportLogs(actor.companyId || undefined, query);
    }

    @Post('seed')
    @Roles(UserRole.SUPER_ADMIN)
    @ApiOperation({ summary: 'Seed sample audit records for demonstration' })
    async seedLogs(@CurrentUser() actor: User) {
        await this.auditService.seedSampleLogs(actor.companyId || undefined);
        return { message: 'Audit sample logs seeded successfully' };
    }
}
