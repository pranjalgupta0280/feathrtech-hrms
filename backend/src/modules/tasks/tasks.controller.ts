
// backend/src/modules/tasks/tasks.controller.ts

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
} from '@nestjs/common';

import {
    ApiBearerAuth,
    ApiOperation,
    ApiQuery,
    ApiTags,
} from '@nestjs/swagger';

import { TasksService } from './tasks.service';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';

import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/constants/roles.enum';

import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { CreateSubtaskDto } from './dto/create-subtask.dto';

@ApiTags('05. Task & Project Engine')
@Controller('api/v1/tasks')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth('jwt-auth')
export class TasksController {
    constructor(
        private readonly tasksService: TasksService,
    ) { }

    // --------------------------------------------------
    // KANBAN BOARD
    // --------------------------------------------------

    @Get('kanban')
    @ApiOperation({
        summary:
            'Get Kanban Board columns (SCR-TK-02) with subtask progress indicators',
    })
    @ApiQuery({
        name: 'projectId',
        required: false,
    })
    getKanbanBoard(
        @CurrentUser() user: User,
        @Query('projectId') projectId?: string,
    ) {
        return this.tasksService.getKanbanBoard(user, projectId);
    }

    // --------------------------------------------------
    // PROJECTS
    // --------------------------------------------------

    @Get('projects')
    @ApiOperation({
        summary: 'List all active projects for task attribution',
    })
        getProjects(@CurrentUser() user: User) {
            return this.tasksService.getProjects(user);
        }

        // --------------------------------------------------
        // ASSIGNEES
        // --------------------------------------------------

        @Get('assignees')
        @ApiOperation({
            summary:
                'List all active team members available for task assignment with date availability (optionally scoped to project members)',
        })
        @ApiQuery({
            name: 'date',
            required: false,
            description: 'Target due date to evaluate availability',
        })
        @ApiQuery({
            name: 'projectId',
            required: false,
            description: 'Optional project ID to filter assignees to project members',
        })
        getAssignees(
            @CurrentUser() user: User,
            @Query('date') date ?: string,
            @Query('projectId') projectId ?: string,
        ) {
            return this.tasksService.getAssignees(user, date, projectId);
        }

        // --------------------------------------------------
        // WATCHERS
        // --------------------------------------------------

        @Get('watchers')
        @ApiOperation({
            summary:
                'List all active team members available to be watchers',
        })
            getWatchers(@CurrentUser() user: User) {
                return this.tasksService.getWatchers(user);
            }

            // --------------------------------------------------
            // GET TASKS
            // --------------------------------------------------

            @Get()
            @ApiOperation({
                summary:
                    'Get tasks with subtask progress and filters (SCR-TK-01 My Tasks)',
            })
            @ApiQuery({
                name: 'projectId',
                required: false,
            })
            @ApiQuery({
                name: 'status',
                required: false,
            })
            @ApiQuery({
                name: 'assigneeId',
                required: false,
            })
            @ApiQuery({
                name: 'priority',
                required: false,
            })
            @ApiQuery({
                name: 'search',
                required: false,
            })
            getTasks(
                @CurrentUser() user: User,
                @Query('projectId') projectId ?: string,
                @Query('status') status ?: string,
                @Query('assigneeId') assigneeId ?: string,
                @Query('priority') priority ?: string,
                @Query('search') search ?: string,
            ) {
                return this.tasksService.getTasks(user, {
                    projectId,
                    status,
                    assigneeId,
                    priority,
                    search,
                });
            }

            // --------------------------------------------------
            // CREATE TASK
            // --------------------------------------------------

            @Post()
            @RequirePermission('task.create')
            @ApiOperation({
                summary:
                    'Create a new task with multiple assignees, watchers & availability validation',
            })
            createTask(
                @CurrentUser() user: User,
                @Body() dto: CreateTaskDto,
            ) {
                return this.tasksService.createTask(user, dto);
            }

            // --------------------------------------------------
            // GET TASK DETAILS
            // --------------------------------------------------

            @Get(':id')
            @ApiOperation({
                summary:
                    'Get deep task detail with all assignees, watchers, subtasks (SCR-TK-03)',
            })
            getTaskDetail(
                @CurrentUser() user: User,
                @Param('id') id: string,
            ) {
                return this.tasksService.getTaskDetail(id, user);
            }

            // --------------------------------------------------
            // UPDATE TASK
            // --------------------------------------------------

            @Patch(':id')
            @RequirePermission('task.edit_all', 'task.edit_assigned', 'project.create')
            @ApiOperation({
                summary: 'Update full task details (PM, Creator & Management only)',
            })
            updateTask(
                @CurrentUser() user: User,
                @Param('id') id: string,
                @Body() dto: UpdateTaskDto,
            ) {
                return this.tasksService.updateTask(user, id, dto);
            }

            // --------------------------------------------------
            // UPDATE TASK STATUS
            // --------------------------------------------------

            @Patch(':id/status')
            @ApiOperation({
                summary:
                    'Transition task status along the Kanban state machine (FRD 7.1 Table 7)',
            })
            updateTaskStatus(
                @CurrentUser() user: User,
                @Param('id') id: string,
                @Body() dto: UpdateTaskStatusDto,
            ) {
                return this.tasksService.updateTaskStatus(user, id, dto);
            }

            // --------------------------------------------------
            // CREATE SUBTASK
            // --------------------------------------------------

            @Post(':id/subtasks')
            @ApiOperation({
                summary: 'Add a new subtask under an existing parent task',
            })
            createSubtask(
                @CurrentUser() user: User,
                @Param('id') id: string,
                @Body() dto: CreateSubtaskDto,
            ) {
                return this.tasksService.createSubtask(user, id, dto);
            }

            // --------------------------------------------------
            // TOGGLE SUBTASK
            // --------------------------------------------------

            @Patch('subtasks/:id/toggle')
            @ApiOperation({
                summary: 'Toggle subtask completion status (PM or respective assignee only; watchers read-only)',
            })
            toggleSubtask(
                @CurrentUser() user: User,
                @Param('id') id: string,
            ) {
                return this.tasksService.toggleSubtask(user, id);
            }

            // --------------------------------------------------
            // DELETE SUBTASK
            // --------------------------------------------------

            @Delete('subtasks/:id')
            @ApiOperation({
                summary: 'Remove a subtask (PM or Super Admin only)',
            })
            deleteSubtask(
                @CurrentUser() user: User,
                @Param('id') id: string,
            ) {
                return this.tasksService.deleteSubtask(user, id);
            }

            // --------------------------------------------------
            // DELETE TASK
            // --------------------------------------------------

            @Delete(':id')
            @RequirePermission('task.delete')
            @ApiOperation({
                summary: 'Delete a task (Creator/Reporter or Super Admin only)',
            })
            deleteTask(
                @CurrentUser() user: User,
                @Param('id') id: string,
            ) {
                return this.tasksService.deleteTask(user, id);
            }
        }
