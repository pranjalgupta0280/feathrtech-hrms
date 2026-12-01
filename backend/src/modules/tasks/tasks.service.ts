// backend/src/modules/tasks/tasks.service.ts
import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ForbiddenException,
    OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull } from 'typeorm';
import { Task } from './entities/task.entity';
import { Subtask } from './entities/subtask.entity';
import { Project } from './entities/project.entity';
import { ProjectMember } from '../projects/entities/project-member.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { Holiday } from '../calendar/entities/holiday.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { CreateSubtaskDto } from './dto/create-subtask.dto';
import { UserRole } from '../../common/constants/roles.enum';
import { userHasPermission, isSuperAdminUser } from '../../common/utils/rbac.util';
import { AuditService } from '../audit/audit.service';
import { AuditCategory, AuditSeverity } from '../audit/entities/audit-log.entity';

@Injectable()
export class TasksService implements OnModuleInit {
    constructor(
        @InjectRepository(Task) private taskRepo: Repository<Task>,
        @InjectRepository(Subtask) private subtaskRepo: Repository<Subtask>,
        @InjectRepository(Project) private projectRepo: Repository<Project>,
        @InjectRepository(ProjectMember) private memberRepo: Repository<ProjectMember>,
        @InjectRepository(User) private userRepo: Repository<User>,
        @InjectRepository(LeaveRequest) private leaveRepo: Repository<LeaveRequest>,
        @InjectRepository(Holiday) private holidayRepo: Repository<Holiday>,
        private readonly auditService: AuditService,
    ) { }
    private isProjectManager(task: Task, userId: string): boolean {
        return task.project?.pmId === userId;
    }

    private isTaskAssignee(task: Task, userId: string): boolean {
        return (
            task.assigneeId === userId ||
            task.assignees?.some((assignee) => assignee.id === userId) === true
        );
    }

    /**
     * Converts flat task subtasks into a nested parent->children hierarchy.
     */
    private buildSubtaskTree(flatSubtasks: Subtask[] = []): any[] {
        if (!Array.isArray(flatSubtasks) || flatSubtasks.length === 0) {
            return [];
        }

        const sorted = [...flatSubtasks].sort(
            (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime(),
        );

        const nodeMap = new Map<string, any>();
        for (const st of sorted) {
            nodeMap.set(st.id, { ...st, children: [] });
        }

        const roots: any[] = [];
        for (const st of sorted) {
            const node = nodeMap.get(st.id);
            if (st.parentSubtaskId && nodeMap.has(st.parentSubtaskId)) {
                nodeMap.get(st.parentSubtaskId).children.push(node);
            } else {
                roots.push(node);
            }
        }
        return roots;
    }

    /**
     * Recursively saves inline subtasks (including arbitrary nested children) when creating a task.
     */
    private async saveInlineSubtasksRecursive(
        taskId: string,
        items: any[],
        parentSubtaskId: string | null,
        defaultAssigneeId: string,
        defaultDueDate?: string,
    ): Promise<void> {
        for (const st of items) {
            if (!st?.title?.trim()) continue;
            const entity = this.subtaskRepo.create({
                taskId,
                parentSubtaskId,
                title: st.title.trim(),
                isCompleted: false,
                assigneeId: st.assigneeId || defaultAssigneeId,
                dueDate: st.dueDate || defaultDueDate,
            });
            const saved = await this.subtaskRepo.save(entity);
            if (Array.isArray(st.children) && st.children.length > 0) {
                await this.saveInlineSubtasksRecursive(
                    taskId,
                    st.children,
                    saved.id,
                    defaultAssigneeId,
                    defaultDueDate,
                );
            }
        }
    }

    /**
     * Reconciles ancestor subtask completion bottom-up and updates root Task status accordingly.
     */
    private async reconcileSubtaskHierarchy(taskId: string) {
        const allSubtasks = await this.subtaskRepo.find({
            where: { taskId },
            relations: ['assignee'],
            order: { createdAt: 'ASC' },
        });

        const childrenByParent = new Map<string, Subtask[]>();
        for (const st of allSubtasks) {
            if (st.parentSubtaskId) {
                const list = childrenByParent.get(st.parentSubtaskId) || [];
                list.push(st);
                childrenByParent.set(st.parentSubtaskId, list);
            }
        }

        const byId = new Map(allSubtasks.map((s) => [s.id, s]));
        const getDepth = (s: Subtask): number => {
            let depth = 0;
            let cur: Subtask | undefined = s;
            const visited = new Set<string>();
            while (cur?.parentSubtaskId && byId.has(cur.parentSubtaskId) && !visited.has(cur.id)) {
                visited.add(cur.id);
                depth++;
                cur = byId.get(cur.parentSubtaskId);
            }
            return depth;
        };

        const parentsBottomUp = [...allSubtasks]
            .filter((s) => (childrenByParent.get(s.id)?.length || 0) > 0)
            .sort((a, b) => getDepth(b) - getDepth(a));

        const now = new Date();
        for (const parent of parentsBottomUp) {
            const children = childrenByParent.get(parent.id) || [];
            const allDone = children.length > 0 && children.every((c) => c.isCompleted);
            if (parent.isCompleted !== allDone) {
                parent.isCompleted = allDone;
                parent.completedAt = allDone ? now : null;
                await this.subtaskRepo.update(parent.id, {
                    isCompleted: allDone,
                    completedAt: allDone ? now : null,
                });
            }
        }

        const totalSubtasks = allSubtasks.length;
        const completedSubtasks = allSubtasks.filter((s) => s.isCompleted).length;

        const parentTask = await this.taskRepo.findOne({ where: { id: taskId } });
        let taskStatus = parentTask?.status || 'To Do';

        if (parentTask && totalSubtasks > 0) {
            let reconciled = parentTask.status;
            if (completedSubtasks === totalSubtasks) {
                reconciled = 'Done';
            } else if (completedSubtasks > 0) {
                reconciled = 'In Progress';
            } else if (parentTask.status === 'Done') {
                reconciled = 'To Do';
            }
            if (reconciled !== parentTask.status) {
                parentTask.status = reconciled;
                await this.taskRepo.save(parentTask);
                taskStatus = reconciled;
            }
        }

        return {
            subtasks: this.buildSubtaskTree(allSubtasks),
            totalSubtasks,
            completedSubtasks,
            taskStatus,
        };
    }

    private isTaskWatcher(task: Task, userId: string): boolean {
        return (
            task.watchers?.some((watcher) => watcher.id === userId) === true
        );
    }

    private canViewTask(task: Task, userId: string): boolean {
        return (
            this.isProjectManager(task, userId) ||
            this.isTaskAssignee(task, userId) ||
            this.isTaskWatcher(task, userId)
        );
    }

    private assertCanViewTask(task: Task, user: User): void {
        if (!this.canViewTask(task, user.id)) {
            // Return 404 so unrelated users cannot discover task IDs.
            throw new NotFoundException('Task not found');
        }
    }

    private assertCanManageTask(task: Task, user: User): void {
        const isManager = this.isProjectManager(task, user.id);
        const isAssignee = this.isTaskAssignee(task, user.id);

        if (!isManager && !isAssignee) {
            throw new ForbiddenException(
                'Only the project manager or assigned task members can modify this task. Watchers have read-only access.',
            );
        }
    }
    async onModuleInit() {
        // Seed default projects if none exist
        const projectCount = await this.projectRepo.count();
        let hrmsProject: Project | null = null;
        let pmsProject: Project | null = null;

        if (projectCount === 0) {
            hrmsProject = await this.projectRepo.save({
                name: 'Feathr HRMS Mobile App',
                code: 'PRJ-HRMS',
                description: 'Core React Native mobile app covering HR, Leaves, and Calendar.',
                status: 'Active',
            });
            pmsProject = await this.projectRepo.save({
                name: 'PMS & Task Engine v3',
                code: 'PRJ-PMS',
                description: 'Project, Kanban board, and workload timesheet engine.',
                status: 'Active',
            });
            console.log('✅ Seeded default FeathrTech Projects (PRJ-HRMS, PRJ-PMS)');
        } else {
            hrmsProject = await this.projectRepo.findOne({ where: { code: 'PRJ-HRMS' } });
            pmsProject = await this.projectRepo.findOne({ where: { code: 'PRJ-PMS' } });
        }

        // Seed initial sample tasks with subtasks if none exist
        const taskCount = await this.taskRepo.count();
        if (taskCount === 0) {
            const firstUser = await this.userRepo.findOne({ where: {} });
            if (firstUser) {
                // 1. To Do task
                const task1 = await this.taskRepo.save({
                    taskCode: 'TK-101',
                    title: 'Implement biometric re-auth for admin actions',
                    description: 'Enforce fingerprint / FaceID before adjusting leave balances or company settings.',
                    status: 'To Do',
                    priority: 'High',
                    projectId: hrmsProject?.id || null,
                    assigneeId: firstUser.id,
                    assignees: [firstUser],
                    watchers: [],
                    reporterId: firstUser.id,
                    startDate: '2026-11-03',
                    dueDate: '2026-11-10',
                    estimatedHours: 6.0,
                });
                await this.subtaskRepo.save([
                    { taskId: task1.id, title: 'Check Expo LocalAuthentication support', isCompleted: false },
                    { taskId: task1.id, title: 'Add BiometricConfirmGuard on backend', isCompleted: true },
                ]);

                // 2. In Progress task
                const task2 = await this.taskRepo.save({
                    taskCode: 'TK-102',
                    title: 'Setup Multer storage and file upload endpoint',
                    description: 'Store sick leave medical certificates in uploads/attachments folder.',
                    status: 'In Progress',
                    priority: 'Medium',
                    projectId: hrmsProject?.id || null,
                    assigneeId: firstUser.id,
                    assignees: [firstUser],
                    watchers: [],
                    reporterId: firstUser.id,
                    startDate: '2026-11-02',
                    dueDate: '2026-11-06',
                    estimatedHours: 4.5,
                });
                await this.subtaskRepo.save([
                    { taskId: task2.id, title: 'Configure diskStorage destination & limits', isCompleted: true },
                    { taskId: task2.id, title: 'Serve static assets via useStaticAssets', isCompleted: true },
                    { taskId: task2.id, title: 'Hook expo-document-picker in mobile UI', isCompleted: false },
                ]);

                // 3. In Review task
                const task3 = await this.taskRepo.save({
                    taskCode: 'TK-103',
                    title: 'Company Calendar SCR-CA-01 coloured dots',
                    description: 'Support red holidays, brown optional offs, blue events and amber celebrations.',
                    status: 'In Review',
                    priority: 'High',
                    projectId: pmsProject?.id || null,
                    assigneeId: firstUser.id,
                    assignees: [firstUser],
                    watchers: [],
                    reporterId: firstUser.id,
                    startDate: '2026-11-01',
                    dueDate: '2026-11-04',
                    estimatedHours: 8.0,
                });
                await this.subtaskRepo.save([
                    { taskId: task3.id, title: 'Aggregate holidays and leaves in backend', isCompleted: true },
                    { taskId: task3.id, title: 'Implement filter chips on mobile view', isCompleted: true },
                ]);

                // 4. Done task
                const task4 = await this.taskRepo.save({
                    taskCode: 'TK-104',
                    title: 'Leave request detail and journey timeline display',
                    description: 'Full-screen mobile modal with visual approval journey and cancellation.',
                    status: 'Done',
                    priority: 'Critical',
                    projectId: hrmsProject?.id || null,
                    assigneeId: firstUser.id,
                    assignees: [firstUser],
                    watchers: [],
                    reporterId: firstUser.id,
                    startDate: '2026-10-28',
                    dueDate: '2026-11-02',
                    estimatedHours: 12.0,
                    loggedHours: 11.5,
                });
                await this.subtaskRepo.save([
                    { taskId: task4.id, title: 'Design mobile cards matching mock spec', isCompleted: true },
                    { taskId: task4.id, title: 'Add cancel request quota restoration', isCompleted: true },
                ]);

                console.log('✅ Seeded initial Task Engine tasks (TK-101 to TK-104) with subtasks');
            }
        }
    }

    // CREATE TASK WITH MULTIPLE ASSIGNEES (UP TO 10), WATCHERS (UP TO 10), & DUE DATE AVAILABILITY
    async createTask(currentUser: User, dto: CreateTaskDto) {
        // 1. Mandatory Due Date validation
        if (!dto.dueDate) {
            throw new BadRequestException('Due date must be selected before assigning tasks to evaluate team availability.');
        }

        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const todayStr = `${yyyy}-${mm}-${dd}`;

        if (dto.dueDate < todayStr) {
            throw new BadRequestException(
                `Due date cannot be in the past (${dto.dueDate}). Please select today (${todayStr}) or a future date.`
            );
        }

        // Project-level estimate requirement validation
        if (dto.projectId) {
            const project = await this.projectRepo.findOne({ where: { id: dto.projectId } });
            if (project && project.requiresEstimate && (!dto.estimatedHours || dto.estimatedHours <= 0)) {
                throw new BadRequestException(
                    `Estimated hours is mandatory for project tasks (${project.name}). Standalone tasks can leave estimate optional.`
                );
            }
        }

        // 2. Resolve multiple assignees (up to 10)
        let assigneeIds: string[] = [];
        if (dto.assigneeIds && dto.assigneeIds.length > 0) {
            assigneeIds = dto.assigneeIds;
        } else if (dto.assigneeId) {
            assigneeIds = [dto.assigneeId];
        } else {
            assigneeIds = [currentUser.id];
        }

        // Deduplicate
        assigneeIds = Array.from(new Set(assigneeIds));

        if (assigneeIds.length > 10) {
            throw new BadRequestException('A task can have a maximum of 10 assignees.');
        }

        // 3. Resolve watchers (up to 10)
        let watcherIds: string[] = [];
        if (dto.watcherIds && dto.watcherIds.length > 0) {
            watcherIds = Array.from(new Set(dto.watcherIds));
        }

        if (watcherIds.length > 10) {
            throw new BadRequestException('A task can have a maximum of 10 watchers.');
        }

        // 4. RBAC: Check if assigning to others
        const hasOtherAssignees = assigneeIds.some((id) => id !== currentUser.id);
        if (hasOtherAssignees) {
            const allowedRoles = [
                UserRole.REPORTING_MANAGER,
                UserRole.PROJECT_MANAGER,
                UserRole.MANAGEMENT,
                UserRole.HR_ADMIN,
                UserRole.SUPER_ADMIN,
            ];
            if (!allowedRoles.includes(currentUser.role)) {
                throw new ForbiddenException(
                    'Regular employees can only assign tasks to themselves. Managers, Project Managers, and Admins can assign others.',
                );
            }
        }

        // 5. Verify all assignees exist
        const assigneeEntities = await this.userRepo.findBy({ id: In(assigneeIds) });
        if (assigneeEntities.length !== assigneeIds.length) {
            throw new NotFoundException('One or more assignee users could not be found.');
        }

        // 5.1 Enforce Project Membership: Assignees must be members or PM of the selected project
        if (dto.projectId) {
            const projectMembers = await this.memberRepo.find({ where: { projectId: dto.projectId } });
            const project = await this.projectRepo.findOne({ where: { id: dto.projectId } });
            const validMemberIds = new Set<string>(projectMembers.map((m) => m.userId));
            if (project?.pmId) validMemberIds.add(project.pmId);

            if (validMemberIds.size > 0) {
                const invalidAssignees = assigneeEntities.filter((u) => !validMemberIds.has(u.id));
                if (invalidAssignees.length > 0) {
                    const invalidNames = invalidAssignees.map((u) => u.fullName).join(', ');
                    throw new BadRequestException(
                        `The following assignees are not members of project ${project?.code || dto.projectId}: ${invalidNames}. Only project members can be assigned.`
                    );
                }
            }
        }

        // 6. Verify all watchers exist
        let watcherEntities: User[] = [];
        if (watcherIds.length > 0) {
            watcherEntities = await this.userRepo.findBy({ id: In(watcherIds) });
            if (watcherEntities.length !== watcherIds.length) {
                throw new NotFoundException('One or more watcher users could not be found.');
            }
        }

        // 7. STRICT DUE DATE AVAILABILITY CHECK: Assignees must be free on the chosen due date!
        const conflictingLeaves = await this.leaveRepo.createQueryBuilder('lr')
            .leftJoinAndSelect('lr.user', 'user')
            .leftJoinAndSelect('lr.leaveType', 'leaveType')
            .where('lr.userId IN (:...assigneeIds)', { assigneeIds })
            .andWhere('lr.status IN (:...statuses)', { statuses: ['Approved', 'Pending', 'Pending HR'] })
            .andWhere('lr.startDate <= :dueDate AND lr.endDate >= :dueDate', { dueDate: dto.dueDate })
            .getMany();

        if (conflictingLeaves.length > 0) {
            const conflictDetails = conflictingLeaves.map(
                (l) => `${l.user?.fullName || 'User'} (${l.leaveType?.name || 'Leave'}: ${l.startDate} to ${l.endDate})`
            ).join(', ');
            throw new BadRequestException(
                `Assignee(s) must be free on the due date (${dto.dueDate}). The following assignee(s) have active leaves: ${conflictDetails}`,
            );
        }

        // Company Holiday notification
        let warning: string | null = null;
        const holiday = await this.holidayRepo.findOne({ where: { date: dto.dueDate } });
        if (holiday) {
            warning = `⚠️ Note: Due date ${dto.dueDate} falls on company ${holiday.type?.toLowerCase() || 'holiday'} '${holiday.name}'.`;
        }

        // 8. Generate next sequential unique task code: TK-101, TK-102...
        const allTkTasks = await this.taskRepo
            .createQueryBuilder('task')
            .select(['task.id', 'task.taskCode'])
            .where("task.taskCode LIKE 'TK-%'")
            .getMany();

        let maxNum = 100;
        for (const t of allTkTasks) {
            const match = t.taskCode?.match(/TK-(\d+)/);
            if (match) {
                const num = parseInt(match[1], 10);
                if (num > maxNum) maxNum = num;
            }
        }
        let nextNum = maxNum + 1;
        let taskCode = `TK-${nextNum}`;
        while (await this.taskRepo.findOne({ where: { taskCode } })) {
            nextNum++;
            taskCode = `TK-${nextNum}`;
        }

        const primaryAssigneeId = assigneeIds[0] || currentUser.id;

        const task = this.taskRepo.create({
            taskCode,
            title: dto.title.trim(),
            description: dto.description?.trim() || null,
            status: 'To Do',
            priority: dto.priority || 'Medium',
            projectId: dto.projectId || null,
            assigneeId: primaryAssigneeId,
            assignees: assigneeEntities,
            watchers: watcherEntities,
            reporterId: currentUser.id,
            companyId: currentUser.companyId || null,
            startDate: dto.startDate || null,
            dueDate: dto.dueDate,
            estimatedHours: dto.estimatedHours || null,
            loggedHours: 0,
        });

        const savedTask = await this.taskRepo.save(task);

        // 9. Add inline subtasks (supports arbitrary nesting) if provided
        if (dto.subtasks && dto.subtasks.length > 0) {
            await this.saveInlineSubtasksRecursive(
                savedTask.id,
                dto.subtasks,
                null,
                primaryAssigneeId,
                dto.dueDate,
            );
        }

        const fullTask = await this.getTaskDetail(savedTask.id);

        this.auditService.log({
            companyId: currentUser.companyId,
            user: currentUser,
            category: AuditCategory.TASK,
            action: 'TASK_CREATED',
            entityType: 'Task',
            entityId: savedTask.taskCode || savedTask.id,
            summary: `Task created: [${savedTask.taskCode}] "${savedTask.title}" (${savedTask.priority} priority, ${savedTask.estimatedHours || 0}h est)`,
            details: {
                taskCode: savedTask.taskCode,
                title: savedTask.title,
                priority: savedTask.priority,
                estimatedHours: savedTask.estimatedHours,
                dueDate: savedTask.dueDate,
                projectId: savedTask.projectId,
            },
            severity: AuditSeverity.INFO,
        });

        return {
            message: 'Task created successfully',
            task: fullTask,
            warning,
        };
    }

    // UPDATE TASK (PM, PROJECT CREATOR & MANAGEMENT ONLY)
    async updateTask(currentUser: User, taskId: string, dto: UpdateTaskDto) {
        const task = await this.taskRepo.findOne({
            where: { id: taskId },
            relations: ['assignees', 'watchers', 'project'],
        });
        if (!task) throw new NotFoundException('Task not found');

        const allowedRoles = [
            UserRole.PROJECT_MANAGER,
            UserRole.REPORTING_MANAGER,
            UserRole.MANAGEMENT,
            UserRole.HR_ADMIN,
            UserRole.SUPER_ADMIN,
        ];
        const isProjectCreatorOrPm = !!(task.project && (task.project.createdById === currentUser.id || task.project.pmId === currentUser.id));
        const isTaskCreator = task.reporterId === currentUser.id;
        const isAllowedRole = allowedRoles.includes(currentUser.role);

        if (!isAllowedRole && !isProjectCreatorOrPm && !isTaskCreator) {
            throw new ForbiddenException(
                'Only Project Managers, Project Creators, and Task Creators can edit task details.',
            );
        }

        const targetDueDate = dto.dueDate !== undefined ? dto.dueDate : task.dueDate;

        if (dto.dueDate && dto.dueDate !== task.dueDate) {
            const now = new Date();
            const yyyy = now.getFullYear();
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const dd = String(now.getDate()).padStart(2, '0');
            const todayStr = `${yyyy}-${mm}-${dd}`;

            if (dto.dueDate < todayStr && task.status !== 'Done') {
                throw new BadRequestException(
                    `Due date cannot be set to a past date (${dto.dueDate}). Please select today (${todayStr}) or a future date.`
                );
            }
        }

        // 1. If assignees are updated
        if (dto.assigneeIds !== undefined) {
            const assigneeIds = Array.from(new Set(dto.assigneeIds));
            if (assigneeIds.length > 10) {
                throw new BadRequestException('A task can have a maximum of 10 assignees.');
            }
            if (assigneeIds.length === 0) {
                throw new BadRequestException('A task must have at least one assignee.');
            }

            // Verify assignee availability on targetDueDate
            if (targetDueDate) {
                const conflictingLeaves = await this.leaveRepo.createQueryBuilder('lr')
                    .leftJoinAndSelect('lr.user', 'user')
                    .leftJoinAndSelect('lr.leaveType', 'leaveType')
                    .where('lr.userId IN (:...assigneeIds)', { assigneeIds })
                    .andWhere('lr.status IN (:...statuses)', { statuses: ['Approved', 'Pending', 'Pending HR'] })
                    .andWhere('lr.startDate <= :targetDueDate AND lr.endDate >= :targetDueDate', { targetDueDate })
                    .getMany();

                if (conflictingLeaves.length > 0) {
                    const conflictDetails = conflictingLeaves.map(
                        (l) => `${l.user?.fullName || 'User'} (${l.leaveType?.name || 'Leave'}: ${l.startDate} to ${l.endDate})`
                    ).join(', ');
                    throw new BadRequestException(
                        `Assignee(s) must be free on the due date (${targetDueDate}). Active leave: ${conflictDetails}`,
                    );
                }
            }

            const assigneeEntities = await this.userRepo.findBy({ id: In(assigneeIds) });
            task.assignees = assigneeEntities;
            task.assigneeId = assigneeIds[0];
        } else if (dto.dueDate && dto.dueDate !== task.dueDate && task.assignees?.length > 0) {
            // Due date changed, verify existing assignees on new due date
            const currentAssigneeIds = task.assignees.map((a) => a.id);
            const conflictingLeaves = await this.leaveRepo.createQueryBuilder('lr')
                .leftJoinAndSelect('lr.user', 'user')
                .leftJoinAndSelect('lr.leaveType', 'leaveType')
                .where('lr.userId IN (:...currentAssigneeIds)', { currentAssigneeIds })
                .andWhere('lr.status IN (:...statuses)', { statuses: ['Approved', 'Pending', 'Pending HR'] })
                .andWhere('lr.startDate <= :newDue AND lr.endDate >= :newDue', { newDue: dto.dueDate })
                .getMany();

            if (conflictingLeaves.length > 0) {
                const conflictDetails = conflictingLeaves.map(
                    (l) => `${l.user?.fullName || 'User'} (${l.leaveType?.name || 'Leave'}: ${l.startDate} to ${l.endDate})`
                ).join(', ');
                throw new BadRequestException(
                    `Assignee(s) must be free on the due date (${dto.dueDate}). Active leave: ${conflictDetails}`,
                );
            }
        }

        // 2. If watchers are updated
        if (dto.watcherIds !== undefined) {
            const watcherIds = Array.from(new Set(dto.watcherIds));
            if (watcherIds.length > 10) {
                throw new BadRequestException('A task can have a maximum of 10 watchers.');
            }
            if (watcherIds.length > 0) {
                task.watchers = await this.userRepo.findBy({ id: In(watcherIds) });
            } else {
                task.watchers = [];
            }
        }

        // 3. Other metadata
        if (dto.title !== undefined) task.title = dto.title.trim();
        if (dto.description !== undefined) task.description = dto.description?.trim() || null;
        if (dto.priority !== undefined) task.priority = dto.priority;
        if (dto.status !== undefined) task.status = dto.status;
        if (dto.projectId !== undefined) task.projectId = dto.projectId || null;
        if (dto.dueDate !== undefined) task.dueDate = dto.dueDate;
        if (dto.estimatedHours !== undefined) task.estimatedHours = dto.estimatedHours;
        if (dto.blockedReason !== undefined) task.blockedReason = dto.blockedReason;

        await this.taskRepo.save(task);

        const updated = await this.getTaskDetail(task.id);
        return {
            message: 'Task updated successfully',
            task: updated,
        };
    }

    // GET TASKS WITH ASSIGNEES, WATCHERS & SUBTASK PROGRESS
    async getTasks(
        currentUser: User,
        filters: {
            projectId?: string;
            status?: string;
            assigneeId?: string;
            priority?: string;
            search?: string;
        },) {
        const query = this.taskRepo
            .createQueryBuilder('task')
            .leftJoinAndSelect('task.project', 'project')
            .leftJoinAndSelect('task.assignee', 'assignee')
            .leftJoinAndSelect('task.assignees', 'assignees')
            .leftJoinAndSelect('task.watchers', 'watchers')
            .leftJoinAndSelect('task.reporter', 'reporter')
            .leftJoinAndSelect('task.subtasks', 'subtask')
            .distinct(true)
            .where(
                `(
                task.assigneeId = :userId
                OR assignees.id = :userId
                OR watchers.id = :userId
                OR project.pmId = :userId
                OR project.createdById = :userId
                OR task.reporterId = :userId
            )`,
                { userId: currentUser.id },
            )
            .orderBy('task.createdAt', 'DESC');

        if (filters.projectId) {
            query.andWhere('task.projectId = :projectId', {
                projectId: filters.projectId,
            });
        }

        if (filters.status) {
            query.andWhere('task.status = :status', {
                status: filters.status,
            });
        }

        if (filters.assigneeId) {
            query.andWhere(
                '(task.assigneeId = :assigneeId OR assignees.id = :assigneeId)',
                { assigneeId: filters.assigneeId },
            );
        }

        if (filters.priority) {
            query.andWhere('task.priority = :priority', {
                priority: filters.priority,
            });
        }

        if (filters.search) {
            query.andWhere(
                '(task.title ILIKE :search OR task.taskCode ILIKE :search)',
                { search: `%${filters.search}%` },
            );
        }

        if (currentUser.companyId) {
            query.andWhere('task.companyId = :companyId', {
                companyId: currentUser.companyId,
            });
        }

        const tasks = await query.getMany();

        return tasks.map((task) => {
            const totalSubtasks = task.subtasks?.length || 0;
            const completedSubtasks =
                task.subtasks?.filter((subtask) => subtask.isCompleted).length || 0;
            const isDone = ['done', 'completed'].includes((task.status || '').trim().toLowerCase());
            const percent = totalSubtasks > 0
                ? Math.round((completedSubtasks / totalSubtasks) * 100)
                : (isDone ? 100 : 0);

            return {
                ...task,
                subtasks: this.buildSubtaskTree(task.subtasks),
                totalSubtasks,
                completedSubtasks,
                percent,
                completionPercentage: percent,
                subtaskProgress:
                    totalSubtasks > 0
                        ? `${completedSubtasks}/${totalSubtasks}`
                        : null,
            };
        });
    }



    // KANBAN BOARD AGGREGATION (SCR-TK-02)
    async getKanbanBoard(currentUser: User, projectId?: string) {
        const tasks = await this.getTasks(currentUser, { projectId });

        const columns: Record<string, any[]> = {
            'To Do': [],
            'In Progress': [],
            'In Review': [],
            'Done': [],
            'Blocked': [],
        };

        tasks.forEach((t) => {
            if (columns[t.status]) {
                columns[t.status].push(t);
            } else {
                columns['To Do'].push(t);
            }
        });

        return {
            columns,
            counts: {
                todo: columns['To Do'].length,
                inProgress: columns['In Progress'].length,
                inReview: columns['In Review'].length,
                done: columns['Done'].length,
                blocked: columns['Blocked'].length,
                total: tasks.length,
            },
        };
    }

    // GET DEEP TASK DETAIL (WITH RBAC ACCESS CHECK)
    async getTaskDetail(taskId: string, currentUser?: User) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskId);
        const task = await this.taskRepo.findOne({
            where: isUuid ? { id: taskId } : { taskCode: taskId.toUpperCase() },
            relations: [
                'project',
                'assignee',
                'assignees',
                'watchers',
                'reporter',
                'subtasks',
                'subtasks.assignee',
            ],
        });

        if (!task) throw new NotFoundException('Task not found');

        // Access Control: Only assignees, watchers, PM, Admins, or task.view_all permission can view details
        if (currentUser) {
            const isSuperAdminOrMgmt = [UserRole.SUPER_ADMIN, UserRole.MANAGEMENT, UserRole.HR_ADMIN].includes(currentUser.role) || userHasPermission(currentUser, 'task.view_all');
            const isPM = (task.project && (task.project.pmId === currentUser.id || task.project.createdById === currentUser.id)) ||
                task.reporterId === currentUser.id ||
                currentUser.role === UserRole.PROJECT_MANAGER ||
                currentUser.role === UserRole.REPORTING_MANAGER;
            const isAssignee = task.assigneeId === currentUser.id ||
                task.assignees?.some((a) => a.id === currentUser.id);
            const isWatcher = task.watchers?.some((w) => w.id === currentUser.id);

            if (!isSuperAdminOrMgmt && !isPM && !isAssignee && !isWatcher) {
                throw new ForbiddenException('Access denied. Only task assignees, watchers, the project manager, or users with task.view_all permission can view this task.');
            }
        }

        const totalSubtasks = task.subtasks?.length || 0;
        const completedSubtasks = task.subtasks?.filter((s) => s.isCompleted).length || 0;
        const isDone = ['done', 'completed'].includes((task.status || '').trim().toLowerCase());
        const percent = totalSubtasks > 0
            ? Math.round((completedSubtasks / totalSubtasks) * 100)
            : (isDone ? 100 : 0);

        return {
            ...task,
            subtasks: this.buildSubtaskTree(task.subtasks),
            totalSubtasks,
            completedSubtasks,
            percent,
            completionPercentage: percent,
            subtaskProgress: totalSubtasks > 0 ? `${completedSubtasks}/${totalSubtasks}` : null,
        };
    }

    // STATUS TRANSITION STATE MACHINE (FRD Section 7.1 Table 7)
    async updateTaskStatus(currentUser: User, taskId: string, dto: UpdateTaskStatusDto) {
        const task = await this.taskRepo.findOne({
            where: { id: taskId },
            relations: ['project', 'assignees', 'watchers'],
        });
        if (!task) throw new NotFoundException('Task not found');

        const isSuperAdmin = [UserRole.SUPER_ADMIN, UserRole.MANAGEMENT].includes(currentUser.role) || isSuperAdminUser(currentUser);
        const hasEditAll = userHasPermission(currentUser, 'task.edit_all');
        const isPM = (task.project && (task.project.pmId === currentUser.id || task.project.createdById === currentUser.id)) ||
            task.reporterId === currentUser.id ||
            currentUser.role === UserRole.PROJECT_MANAGER ||
            currentUser.role === UserRole.REPORTING_MANAGER;
        const isAssignee = task.assigneeId === currentUser.id ||
            task.assignees?.some((a) => a.id === currentUser.id);
        const isWatcher = task.watchers?.some((w) => w.id === currentUser.id);

        // Watchers can only watch not change
        if (isWatcher && !isPM && !isSuperAdmin && !isAssignee && !hasEditAll) {
            throw new ForbiddenException('Watchers have view-only access and cannot change task status.');
        }

        if (!isSuperAdmin && !isPM && !isAssignee && !hasEditAll) {
            throw new ForbiddenException('Only assignees, the Project Manager, or users with task.edit_all permission can transition task status.');
        }

        const currentStatus = task.status;
        const targetStatus = dto.status;

        if (currentStatus === targetStatus) {
            return task;
        }

        // Transition validation rules
        if (currentStatus === 'To Do' && targetStatus !== 'In Progress' && targetStatus !== 'Cancelled') {
            throw new BadRequestException("Tasks in 'To Do' can only transition to 'In Progress' or 'Cancelled'");
        }

        if (currentStatus === 'Blocked' && targetStatus !== 'In Progress' && targetStatus !== 'Cancelled') {
            throw new BadRequestException("Blocked tasks must be unblocked to 'In Progress' first");
        }

        if (targetStatus === 'Blocked') {
            if (!dto.blockedReason && !dto.comment) {
                throw new BadRequestException('A reason or comment is required when marking a task Blocked');
            }
            task.blockedReason = dto.blockedReason || dto.comment || 'Blocked by dependency';
        } else if (currentStatus === 'Blocked') {
            task.blockedReason = null;
        }

        task.status = targetStatus;
        await this.taskRepo.save(task);

        const isCompleted = targetStatus === 'Done';
        this.auditService.log({
            companyId: currentUser.companyId,
            user: currentUser,
            category: AuditCategory.TASK,
            action: isCompleted ? 'TASK_COMPLETED' : 'STATUS_CHANGED',
            entityType: 'Task',
            entityId: task.taskCode || task.id,
            summary: isCompleted
                ? `Task completed: [${task.taskCode}] "${task.title}" (Status: Done)`
                : `Task [${task.taskCode}] status changed from '${currentStatus}' to '${targetStatus}'`,
            details: {
                taskCode: task.taskCode,
                title: task.title,
                previousStatus: currentStatus,
                newStatus: targetStatus,
                blockedReason: task.blockedReason,
            },
            severity: isCompleted ? AuditSeverity.INFO : (targetStatus === 'Blocked' ? AuditSeverity.WARNING : AuditSeverity.INFO),
        });

        // Auto-reconcile subtasks if status changed to 'Done' or 'To Do'
        if (targetStatus === 'Done') {
            await this.subtaskRepo.update(
                { taskId: task.id },
                { isCompleted: true, completedAt: new Date() },
            );
        } else if (targetStatus === 'To Do') {
            await this.subtaskRepo.update(
                { taskId: task.id },
                { isCompleted: false, completedAt: null as any },
            );
        }

        return {
            message: `Task status updated to '${targetStatus}'`,
            task: await this.getTaskDetail(task.id, currentUser),
        };
    }

    // ADD SUBTASK OR NESTED SUBTASK (PM / SUPER ADMIN ONLY; WATCHERS BLOCKED)
    async createSubtask(currentUser: User, taskId: string, dto: CreateSubtaskDto) {
        const task = await this.taskRepo.findOne({
            where: { id: taskId },
            relations: ['project', 'assignees', 'watchers'],
        });
        if (!task) throw new NotFoundException('Parent task not found');

        const isSuperAdmin = currentUser.role === UserRole.SUPER_ADMIN;
        const isPM = (task.project && (task.project.pmId === currentUser.id || task.project.createdById === currentUser.id)) ||
            task.reporterId === currentUser.id ||
            currentUser.role === UserRole.PROJECT_MANAGER ||
            currentUser.role === UserRole.REPORTING_MANAGER;
        const isWatcher = task.watchers?.some((w) => w.id === currentUser.id);

        if (isWatcher && !isPM && !isSuperAdmin && !userHasPermission(currentUser, ['task.create', 'task.edit_all'])) {
            throw new ForbiddenException('Watchers have view-only access and cannot add subtasks.');
        }

        if (!isPM && !isSuperAdmin && !userHasPermission(currentUser, ['task.create', 'task.edit_all'])) {
            throw new ForbiddenException('Only the Project Manager or users with task create/edit permissions can add subtasks to this task.');
        }

        let parentSubtaskId: string | null = null;
        if (dto.parentSubtaskId) {
            const parentSubtask = await this.subtaskRepo.findOne({ where: { id: dto.parentSubtaskId } });
            if (!parentSubtask) {
                throw new NotFoundException('Parent subtask not found');
            }
            if (parentSubtask.taskId !== taskId) {
                throw new BadRequestException('Parent subtask does not belong to this task');
            }
            parentSubtaskId = parentSubtask.id;
        }

        const subtask = this.subtaskRepo.create({
            taskId,
            parentSubtaskId,
            title: dto.title.trim(),
            isCompleted: false,
            assigneeId: dto.assigneeId || task.assigneeId,
            dueDate: dto.dueDate || task.dueDate,
        });

        const saved = await this.subtaskRepo.save(subtask);
        const reconciled = await this.reconcileSubtaskHierarchy(taskId);

        return {
            message: parentSubtaskId ? 'Nested subtask added successfully' : 'Subtask added successfully',
            subtask: saved,
            subtasks: reconciled.subtasks,
            taskStatus: reconciled.taskStatus,
        };
    }

    // TOGGLE SUBTASK CHECKBOX (CASCADES DOWN TO DESCENDANTS & BUBBLES UP TO ANCESTORS)
    async toggleSubtask(currentUser: User, subtaskId: string) {
        const subtask = await this.subtaskRepo.findOne({
            where: { id: subtaskId },
            relations: ['task', 'task.project', 'task.assignees', 'task.watchers'],
        });
        if (!subtask) throw new NotFoundException('Subtask not found');

        const task = subtask.task;
        const isSuperAdmin = currentUser.role === UserRole.SUPER_ADMIN;
        const isPM = (task?.project && task.project.pmId === currentUser.id) ||
            task?.reporterId === currentUser.id ||
            currentUser.role === UserRole.PROJECT_MANAGER;
        const isRespectiveAssignee = subtask.assigneeId === currentUser.id || (!subtask.assigneeId && task?.assigneeId === currentUser.id);
        const isWatcher = task?.watchers?.some((w) => w.id === currentUser.id);

        if (isWatcher && !isPM && !isSuperAdmin && !isRespectiveAssignee && !userHasPermission(currentUser, 'task.edit_all')) {
            throw new ForbiddenException('Watchers have view-only access and cannot check or uncheck subtasks.');
        }

        if (!isPM && !isSuperAdmin && !isRespectiveAssignee && !userHasPermission(currentUser, 'task.edit_all')) {
            throw new ForbiddenException('Only the Project Manager, the respective assignee, or users with task.edit_all can check or uncheck this subtask.');
        }

        const nextCompleted = !subtask.isCompleted;
        const completedAt = nextCompleted ? new Date() : null;
        subtask.isCompleted = nextCompleted;
        subtask.completedAt = completedAt;

        const saved = await this.subtaskRepo.save(subtask);

        // Cascade completion status to all nested descendants of this subtask
        const allTaskSubtasks = await this.subtaskRepo.find({ where: { taskId: subtask.taskId } });
        const childrenByParent = new Map<string, string[]>();
        for (const s of allTaskSubtasks) {
            if (s.parentSubtaskId) {
                const list = childrenByParent.get(s.parentSubtaskId) || [];
                list.push(s.id);
                childrenByParent.set(s.parentSubtaskId, list);
            }
        }

        const descendantIds: string[] = [];
        const queue = [...(childrenByParent.get(subtask.id) || [])];
        while (queue.length > 0) {
            const childId = queue.shift()!;
            descendantIds.push(childId);
            const grandChildren = childrenByParent.get(childId);
            if (grandChildren) queue.push(...grandChildren);
        }

        if (descendantIds.length > 0) {
            await this.subtaskRepo.update(
                { id: In(descendantIds) },
                { isCompleted: nextCompleted, completedAt },
            );
        }

        const reconciled = await this.reconcileSubtaskHierarchy(subtask.taskId);

        return {
            message: saved.isCompleted ? 'Subtask marked completed' : 'Subtask marked pending',
            subtask: saved,
            subtasks: reconciled.subtasks,
            taskStatus: reconciled.taskStatus,
        };
    }

    // DELETE SUBTASK & ITS NESTED DESCENDANTS (PM / SUPER ADMIN ONLY; WATCHERS BLOCKED)
    async deleteSubtask(currentUser: User, subtaskId: string) {
        const subtask = await this.subtaskRepo.findOne({
            where: { id: subtaskId },
            relations: ['task', 'task.project', 'task.watchers'],
        });
        if (!subtask) throw new NotFoundException('Subtask not found');

        const isSuperAdmin = currentUser.role === UserRole.SUPER_ADMIN;
        const isPM = (subtask.task?.project && (subtask.task.project.pmId === currentUser.id || subtask.task.project.createdById === currentUser.id)) ||
            subtask.task?.reporterId === currentUser.id ||
            currentUser.role === UserRole.PROJECT_MANAGER ||
            currentUser.role === UserRole.REPORTING_MANAGER;

        if (!isPM && !isSuperAdmin && !userHasPermission(currentUser, ['task.delete', 'task.edit_all'])) {
            throw new ForbiddenException('Only the Project Manager or users with task delete/edit permissions can delete subtasks.');
        }

        const taskId = subtask.taskId;
        await this.subtaskRepo.delete(subtaskId);

        const reconciled = taskId ? await this.reconcileSubtaskHierarchy(taskId) : null;

        return {
            message: 'Subtask removed successfully',
            subtasks: reconciled?.subtasks || [],
            taskStatus: reconciled?.taskStatus,
        };
    }

    // GET ALL PROJECTS
    async getProjects(currentUser?: User) {
        if (currentUser?.role === 'Super Admin') {
            return this.projectRepo.find({ order: { name: 'ASC' } });
        }
        if (currentUser?.companyId) {
            return this.projectRepo.find({
                where: [
                    { companyId: currentUser.companyId },
                    { companyId: IsNull() },
                ],
                order: { name: 'ASC' },
            });
        }
        return this.projectRepo.find({ order: { name: 'ASC' } });
    }

    // GET ASSIGNEES (TEAM MEMBERS WITH AVAILABILITY ON A TARGET DUE DATE)
    async getAssignees(currentUser?: User, date?: string, projectId?: string) {
        let allowedUserIds: Set<string> | null = null;

        if (projectId && projectId.trim() && projectId !== 'all' && projectId !== 'standalone') {
            const members = await this.memberRepo.find({ where: { projectId } });
            const project = await this.projectRepo.findOne({ where: { id: projectId } });
            allowedUserIds = new Set<string>();
            members.forEach((m) => allowedUserIds!.add(m.userId));
            if (project?.pmId) allowedUserIds.add(project.pmId);

            // If project is specified but has no members and no PM assigned, return empty list
            if (allowedUserIds.size === 0) {
                return [];
            }
        }

        const userWhere: any = { isActive: true };
        if (currentUser?.companyId) {
            userWhere.companyId = currentUser.companyId;
        }

        let users = await this.userRepo.find({
            where: userWhere,
            select: ['id', 'fullName', 'designation', 'department', 'role', 'email'],
            order: { fullName: 'ASC' },
        });

        if (allowedUserIds) {
            users = users.filter((u) => allowedUserIds!.has(u.id));
        }

        if (!date) {
            return users.map((u) => ({
                ...u,
                isFree: true,
                leaveInfo: null,
            }));
        }

        const leaves = await this.leaveRepo.createQueryBuilder('lr')
            .leftJoinAndSelect('lr.leaveType', 'leaveType')
            .where('lr.status IN (:...statuses)', { statuses: ['Approved', 'Pending', 'Pending HR'] })
            .andWhere('lr.startDate <= :date AND lr.endDate >= :date', { date })
            .getMany();

        const leaveMap = new Map<string, any>();
        for (const l of leaves) {
            leaveMap.set(l.userId, {
                type: l.leaveType?.name || 'Leave',
                startDate: l.startDate,
                endDate: l.endDate,
                status: l.status,
            });
        }

        return users.map((u) => {
            const leaveInfo = leaveMap.get(u.id) || null;
            return {
                ...u,
                isFree: !leaveInfo,
                leaveInfo,
            };
        });
    }

    // GET WATCHERS (ACTIVE TEAM MEMBERS)
    async getWatchers(currentUser?: User) {
        const userWhere: any = { isActive: true };
        if (currentUser?.companyId) {
            userWhere.companyId = currentUser.companyId;
        }
        return this.userRepo.find({
            where: userWhere,
            select: ['id', 'fullName', 'designation', 'department', 'role', 'email'],
            order: { fullName: 'ASC' },
        });
    }

    // CREATE PROJECT
    async createProject(dto: { name: string; code: string; description?: string; pmId?: string }) {
        if (!dto.name || !dto.code) throw new BadRequestException('Project name and code are required');
        const proj = this.projectRepo.create({
            name: dto.name.trim(),
            code: dto.code.trim().toUpperCase(),
            description: dto.description || null,
            pmId: dto.pmId || null,
            status: 'Active',
        });
        return this.projectRepo.save(proj);
    }
    // DELETE TASK (CREATOR / REPORTER OR SUPER ADMIN ONLY)
    async deleteTask(currentUser: User, taskId: string) {
        const task = await this.taskRepo.findOne({
            where: { id: taskId },
            relations: ['subtasks'],
        });
        if (!task) throw new NotFoundException('Task not found');

        const isSuperAdmin = isSuperAdminUser(currentUser);
        const isCreator = task.reporterId === currentUser.id;
        const canDelete = isCreator || isSuperAdmin || userHasPermission(currentUser, 'task.delete');

        if (!canDelete) {
            throw new ForbiddenException('Only the creator of this task or users with task.delete permission can delete it.');
        }

        // Delete associated subtasks first
        await this.subtaskRepo.delete({ taskId });
        // Delete task
        await this.taskRepo.delete(taskId);

        return {
            message: `Task ${task.taskCode} deleted successfully`,
            taskId,
        };
    }
}
