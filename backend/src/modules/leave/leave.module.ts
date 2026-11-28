// backend/src/modules/leave/leave.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LeaveType } from './entities/leave-type.entity';
import { LeaveBalance } from './entities/leave-balance.entity';
import { LeaveRequest } from './entities/leave-request.entity';
import { CompanyLeavePolicy } from './entities/company-leave-policy.entity';
import { Attendance } from '../attendance/attendance.entity';
import { LeaveLedger } from './entities/leave-ledger.entity';
import { LeaveService } from './leave.service';
import { LeaveController } from './leave.controller';
import { AuthModule } from '../auth-rbac/auth.module';

@Module({
    imports: [TypeOrmModule.forFeature([LeaveType, LeaveBalance, LeaveRequest, CompanyLeavePolicy, Attendance, LeaveLedger]), AuthModule],
    controllers: [LeaveController],
    providers: [LeaveService],
    exports: [LeaveService],
})
export class LeaveModule { }