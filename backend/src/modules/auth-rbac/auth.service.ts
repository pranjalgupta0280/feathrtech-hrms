// backend/src/modules/auth-rbac/auth.service.ts
import { Injectable, OnModuleInit, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { User } from './entities/user.entity';
import { UserRole } from '../../common/constants/roles.enum';
import { LoginDto, SwitchRoleDto, BiometricStepUpDto } from './dto/auth.dto';

@Injectable()
export class AuthService implements OnModuleInit {
    constructor(
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        private readonly jwtService: JwtService,
    ) { }

    async onModuleInit() {
        const count = await this.userRepo.count();
        if (count === 0) {
            await this.seedAllPersonas();
        }
    }

    private async seedAllPersonas() {
        // 1. Super Admin (1 user)
        const superAdmin = await this.userRepo.save(
            this.userRepo.create({
                employeeCode: 'FT-SUP-01',
                fullName: 'Vikram Rathore (Super Admin)',
                email: 'super.admin@feathrtech.internal',
                passwordHash: 'password123',
                role: UserRole.SUPER_ADMIN,
                department: 'Executive',
                designation: 'VP of Engineering',
                location: 'Noida',
                joiningDate: '2015-01-10',
                dateOfBirth: '1982-05-14',
                gender: 'Male',
            }),
        );

        // 2. Management (5 users)
        const managementUsers = [];
        for (let i = 1; i <= 5; i++) {
            const mgmt = await this.userRepo.save(
                this.userRepo.create({
                    employeeCode: `FT-MGMT-0${i}`,
                    fullName: `Management Executive ${i}`,
                    email: `management.0${i}@feathrtech.internal`,
                    passwordHash: 'password123',
                    role: UserRole.MANAGEMENT,
                    department: 'Executive',
                    designation: `Director of Unit ${i}`,
                    location: i % 2 === 0 ? 'Bengaluru' : 'Noida',
                    reportingManagerId: superAdmin.id,
                    joiningDate: '2018-03-15',
                    dateOfBirth: '1985-08-20',
                    gender: i % 2 === 0 ? 'Female' : 'Male',
                }),
            );
            managementUsers.push(mgmt);
        }

        // 3. HR Admins (5 users)
        const hrUsers = [];
        for (let i = 1; i <= 5; i++) {
            const hr = await this.userRepo.save(
                this.userRepo.create({
                    employeeCode: `FT-HR-0${i}`,
                    fullName: `HR Officer ${i}`,
                    email: `hr.admin.0${i}@feathrtech.internal`,
                    passwordHash: 'password123',
                    role: UserRole.HR_ADMIN,
                    department: 'Human Resources',
                    designation: `HR Business Partner ${i}`,
                    location: 'Noida',
                    reportingManagerId: managementUsers[0].id,
                    joiningDate: '2020-06-01',
                    dateOfBirth: '1990-11-10',
                    gender: 'Female',
                }),
            );
            hrUsers.push(hr);
        }

        // 4. Project Managers (5 users)
        const pmUsers = [];
        for (let i = 1; i <= 5; i++) {
            const pm = await this.userRepo.save(
                this.userRepo.create({
                    employeeCode: `FT-PM-0${i}`,
                    fullName: `Project Manager ${i}`,
                    email: `pm.0${i}@feathrtech.internal`,
                    passwordHash: 'password123',
                    role: UserRole.PROJECT_MANAGER,
                    department: 'Delivery',
                    designation: `Technical Project Manager ${i}`,
                    location: 'Bengaluru',
                    reportingManagerId: managementUsers[1].id,
                    joiningDate: '2021-02-14',
                    dateOfBirth: '1992-04-25',
                    gender: i % 2 === 0 ? 'Male' : 'Female',
                }),
            );
            pmUsers.push(pm);
        }

        // 5. Reporting Managers / Approvers (5 users)
        const approverUsers = [];
        for (let i = 1; i <= 5; i++) {
            const approver = await this.userRepo.save(
                this.userRepo.create({
                    employeeCode: `FT-MGR-0${i}`,
                    fullName: `Reporting Manager ${i}`,
                    email: `manager.0${i}@feathrtech.internal`,
                    passwordHash: 'password123',
                    role: UserRole.REPORTING_MANAGER,
                    department: 'Engineering',
                    designation: `Engineering Manager ${i}`,
                    location: 'Noida',
                    reportingManagerId: managementUsers[2].id,
                    joiningDate: '2021-09-20',
                    dateOfBirth: '1991-12-05',
                    gender: i % 2 === 0 ? 'Female' : 'Male',
                }),
            );
            approverUsers.push(approver);
        }

        // 6. Employees (5 users, assigned across the 5 managers)
        for (let i = 1; i <= 5; i++) {
            const assignedManager = approverUsers[(i - 1) % approverUsers.length];
            await this.userRepo.save(
                this.userRepo.create({
                    employeeCode: `FT-EMP-0${i}`,
                    fullName: `Employee Test ${i}`,
                    email: `employee.0${i}@feathrtech.internal`,
                    passwordHash: 'password123',
                    role: UserRole.EMPLOYEE,
                    department: 'Engineering',
                    designation: `Software Engineer ${i}`,
                    location: 'Noida',
                    reportingManagerId: assignedManager.id,
                    joiningDate: '2023-05-10',
                    dateOfBirth: '1998-07-15',
                    gender: i % 2 === 0 ? 'Male' : 'Female',
                }),
            );
        }

        console.log('✅ Successfully seeded all 26 FeathrTech test personas (1 Super Admin, 5 Management, 5 HR, 5 PM, 5 Approvers, 5 Employees)');
    }

    async login(dto: LoginDto) {
        const user = await this.userRepo
            .createQueryBuilder('u')
            .addSelect('u.passwordHash')
            .where('LOWER(u.email) = LOWER(:email)', { email: dto.email })
            .getOne();

        if (!user || user.passwordHash !== dto.password) {
            throw new UnauthorizedException('Invalid email or password');
        }

        const payload = { sub: user.id, email: user.email, role: user.role };
        const accessToken = this.jwtService.sign(payload);

        const { passwordHash, ...safeUser } = user;
        return {
            accessToken,
            user: safeUser,
            navigation: this.getNavigationMatrix(user.role),
        };
    }

    async findById(id: string): Promise<User | null> {
        return this.userRepo.findOne({ where: { id } });
    }

    async findByEmail(email: string): Promise<User | null> {
        return this.userRepo.findOne({ where: { email } });
    }

    async getPersonas() {
        return this.userRepo.find({
            order: { role: 'ASC', employeeCode: 'ASC' },
        });
    }

    async switchRole(userId: string, role: UserRole) {
        const user = await this.findById(userId);
        if (!user) throw new NotFoundException('User not found');

        user.role = role;
        await this.userRepo.save(user);

        const accessToken = this.jwtService.sign({
            sub: user.id,
            email: user.email,
            role: user.role,
        });

        const { passwordHash, ...safeUser } = user;
        return {
            accessToken,
            user: safeUser,
            navigation: this.getNavigationMatrix(user.role),
        };
    }

    issueBiometricToken(user: User) {
        const biometricToken = this.jwtService.sign(
            {
                sub: user.id,
                email: user.email,
                role: user.role,
                biometricVerified: true,
            },
            { expiresIn: '15m' },
        );

        return {
            biometricToken,
            expiresIn: 900,
        };
    }

    async generateBiometricToken(userId: string, _dto?: BiometricStepUpDto) {
        const user = await this.findById(userId);
        if (!user) {
            throw new NotFoundException('User not found');
        }
        return this.issueBiometricToken(user);
    }

    verifyToken(token: string) {
        return this.jwtService.verify(token);
    }

    getNavigationMatrix(role: UserRole) {
        const isManager = [
            UserRole.REPORTING_MANAGER,
            UserRole.MANAGEMENT,
            UserRole.HR_ADMIN,
            UserRole.SUPER_ADMIN,
        ].includes(role);

        const isPM = [
            UserRole.PROJECT_MANAGER,
            UserRole.MANAGEMENT,
            UserRole.SUPER_ADMIN,
        ].includes(role);

        const isAdmin = [UserRole.HR_ADMIN, UserRole.SUPER_ADMIN].includes(role);

        return {
            role,
            bottomTabs: ['Home', 'Leave', 'Tasks', 'Calendar', 'More'],
            conditionalScreens: {
                teamLeaveCalendar: isManager,
                teamMonitoring: isManager || isPM,
                approvalsInbox: isManager || isAdmin,
                projectsAndGantt: true,
                portfolioDashboard: isPM || isAdmin,
                adminHub: isAdmin,
                reports: true,
            },
        };
    }
}
