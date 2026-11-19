// backend/src/modules/projects/projects.controller.ts
import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    UseGuards,
    HttpCode,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';
import { CreateProjectDto, UpdateProjectDto } from './dto/create-project.dto';

@ApiTags('08. Project Management & Portfolio')
@Controller('api/v1/projects')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth('jwt-auth')
export class ProjectsController {
    constructor(private readonly projectsService: ProjectsService) { }

    @Get('portfolio')
    @ApiOperation({ summary: 'Get Portfolio metrics, Green/Amber/Red health, and 30-day milestones (SCR-PJ-08)' })
    @ApiQuery({ name: 'department', required: false })
    @ApiQuery({ name: 'status', required: false })
    @ApiQuery({ name: 'health', required: false })
    @ApiQuery({ name: 'pmId', required: false })
    getPortfolio(
        @CurrentUser() user: User,
        @Query('department') department?: string,
        @Query('status') status?: string,
        @Query('health') health?: string,
        @Query('pmId') pmId?: string,
    ) {
        return this.projectsService.getPortfolio(user, { department, status, health, pmId });
    }

    @Get(':id/timeline')
    @ApiOperation({ summary: 'Get Project Timeline Gantt chart with Day/Week/Month, baselines & team leave (SCR-PJ-03)' })
    getProjectTimeline(@CurrentUser() user: User, @Param('id') id: string) {
        return this.projectsService.getProjectTimeline(id, user);
    }

    @Get(':id/members')
    @ApiOperation({ summary: 'Get list of members assigned to a project' })
    getProjectMembers(@CurrentUser() user: User, @Param('id') id: string) {
        return this.projectsService.getProjectMembers(user, id);
    }

    @Post()
    @HttpCode(201)
    @RequirePermission('project.create')
    @ApiOperation({ summary: 'Create a new project (SCR-PJ-04 / FRD Table 11)' })
    createProject(@CurrentUser() user: User, @Body() dto: CreateProjectDto) {
        return this.projectsService.createProject(user, dto);
    }

    @Patch(':id')
    @RequirePermission('project.edit')
    @ApiOperation({ summary: 'Update an existing project details, status, or health override' })
    updateProject(
        @CurrentUser() user: User,
        @Param('id') id: string,
        @Body() dto: UpdateProjectDto,
    ) {
        return this.projectsService.updateProject(user, id, dto);
    }

    @Post(':id/baseline')
    @RequirePermission('project.edit')
    @ApiOperation({ summary: 'Save a plan baseline snapshot for timeline variance tracking' })
    saveBaseline(
        @Param('id') id: string,
        @Body() dto: { label?: string },
    ) {
        return this.projectsService.saveBaseline(id, dto.label);
    }

    @Post(':id/close')
    @RequirePermission('project.edit')
    @ApiOperation({ summary: 'Close a project with closing note (FRD 8.5)' })
    closeProject(
        @CurrentUser() user: User,
        @Param('id') id: string,
        @Body() dto: { closingNotes: string },
    ) {
        return this.projectsService.closeProject(user, id, dto.closingNotes);
    }

    @Post(':id/status-update')
    @RequirePermission('project.edit')
    @ApiOperation({ summary: 'Post weekly status update / progress report' })
    createStatusUpdate(
        @CurrentUser() user: User,
        @Param('id') id: string,
        @Body() dto: { weekDate?: string; summary: string; achievements?: string; nextSteps?: string; risks?: string; actualProgress?: number },
    ) {
        return this.projectsService.createStatusUpdate(user, id, dto);
    }

    @Delete(':id')
    @RequirePermission('project.delete')
    @ApiOperation({ summary: 'Delete a project (Creator/PM or Super Admin only)' })
    deleteProject(
        @CurrentUser() user: User,
        @Param('id') id: string,
    ) {
        return this.projectsService.deleteProject(user, id);
    }
}
