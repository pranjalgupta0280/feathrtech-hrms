import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { AdminConfig } from './entities/admin-config.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Role } from '../auth-rbac/entities/role.entity';
import { Permission } from '../auth-rbac/entities/permission.entity';
import { LeaveBalance } from '../leave/entities/leave-balance.entity';
import { LeaveType } from '../leave/entities/leave-type.entity';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            AuditLog,
            AdminConfig,
            User,
            Role,
            Permission,
            LeaveBalance,
            LeaveType,
        ]),
    ],
    controllers: [AdminController],
    providers: [AdminService],
    exports: [AdminService],
})
export class AdminModule {}

