// backend/src/modules/projects/projects.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { Project } from '../tasks/entities/project.entity';
import { Milestone } from './entities/milestone.entity';
import { ProjectMember } from './entities/project-member.entity';
import { ProjectBaseline } from './entities/project-baseline.entity';
import { ProjectStatusUpdate } from './entities/project-status-update.entity';
import { Task } from '../tasks/entities/task.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { LeaveRequest } from '../leave/entities/leave-request.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            Project,
            Milestone,
            ProjectMember,
            ProjectBaseline,
            ProjectStatusUpdate,
            Task,
            User,
            LeaveRequest,
        ]),
    ],
    controllers: [ProjectsController],
    providers: [ProjectsService],
    exports: [ProjectsService],
})
export class ProjectsModule { }

