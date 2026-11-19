// backend/src/modules/tasks/tasks.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { Task } from './entities/task.entity';
import { Subtask } from './entities/subtask.entity';
import { Project } from './entities/project.entity';
import { ProjectMember } from '../projects/entities/project-member.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { Holiday } from '../calendar/entities/holiday.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([Task, Subtask, Project, ProjectMember, User, LeaveRequest, Holiday]),
    ],
    controllers: [TasksController],
    providers: [TasksService],
    exports: [TasksService],
})
export class TasksModule {}

