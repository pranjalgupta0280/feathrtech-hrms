// backend/src/modules/auth-rbac/auth.service.ts
import { Injectable, OnModuleInit, UnauthorizedException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'crypto';
import { User } from './entities/user.entity';
import { UserRole } from '../../common/constants/roles.enum';
import { LoginDto, SwitchRoleDto, BiometricStepUpDto } from './dto/auth.dto';
import { SYSTEM_PERMISSIONS } from './rbac-seed.service';

@Injectable()
export class AuthService implements OnModuleInit {
    constructor(
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        private readonly jwtService: JwtService,
    ) { }

    async onModuleInit() {
        // Ensure all legacy accounts with 'password123' are updated to default '12345678'
        try {
            await this.userRepo
                .createQueryBuilder()
                .update(User)
                .set({ passwordHash: '12345678' })
                .where("password_hash = 'password123' OR password_hash IS NULL")
                .execute();
        } catch { }

        const count = await this.userRepo.count();
        if (count === 0) {
            await this.seedAllPersonas();
        } else {
            // Self-heal: ensure existing users have reportingManagerIds populated
            const users = await this.userRepo.find();
            for (const u of users) {
                let modified = false;
                if (!Array.isArray(u.reportingManagerIds) || u.reportingManagerIds.length === 0) {
                    if (u.role === UserRole.SUPER_ADMIN) {
                        u.reportingManagerIds = [];
                        u.reportingManagerId = null;
                        modified = true;
                    } else if (u.reportingManagerId) {
                        u.reportingManagerIds = [u.reportingManagerId];
                        modified = true;
                    } else {
                        u.reportingManagerIds = [];
                        modified = true;
                    }
                }
                if (modified) {
                    await this.userRepo.save(u);
                }
            }
        }
    }

    public async seedAllPersonas() {
        try {
            // 1. Super Admin (1 user)
            const superAdmin = await this.userRepo.save(
                this.userRepo.create({
                    employeeCode: 'FT-SUP-01',
                    fullName: 'Vikram Rathore (Super Admin)',
                    email: 'super.admin@feathrtech.internal',
                    passwordHash: '12345678',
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
                        passwordHash: '12345678',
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
                        passwordHash: '12345678',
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
                        passwordHash: '12345678',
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
                        passwordHash: '12345678',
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
                        passwordHash: '12345678',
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
        } catch (err: any) {
            console.error('❌ SEED ERROR:', err);
            throw err;
        }
    }

    public generateTokens(userId: string, email: string, role: string, isPlatformAdmin?: boolean) {
        const accessPayload = { sub: userId, email, role, isPlatformAdmin: !!isPlatformAdmin };
        const refreshPayload = { sub: userId, email, type: 'refresh' };

        // Short-lived access token (15 minutes) and long-lived refresh token (30 days)
        const accessToken = this.jwtService.sign(accessPayload, { expiresIn: '15m' });
        const refreshToken = this.jwtService.sign(refreshPayload, { expiresIn: '90d' });

        return { accessToken, refreshToken, expiresIn: 900 };
    }

    private hashToken(token: string): string {
        return crypto.createHash('sha256').update(token).digest('hex');
    }

    async refreshTokens(refreshToken: string) {
        if (!refreshToken) {
            throw new UnauthorizedException('Refresh token is required');
        }

        try {
            const payload = this.jwtService.verify(refreshToken);
            if (payload.type !== 'refresh') {
                throw new UnauthorizedException('Invalid token type');
            }

            const userId = payload.sub;
            if (userId === 'platform-dev-master') {
                return this.generateTokens('platform-dev-master', payload.email, 'Platform Admin', true);
            }

            const user = await this.userRepo
                .createQueryBuilder('u')
                .addSelect('u.refreshTokenHash')
                .where('u.id = :id', { id: userId })
                .getOne();

            if (!user || !user.refreshTokenHash) {
                throw new UnauthorizedException('Access denied or session terminated');
            }

            const hash = this.hashToken(refreshToken);
            if (user.refreshTokenHash !== hash) {
                throw new UnauthorizedException('Invalid refresh token');
            }

            // Issue rotated tokens
            const tokens = this.generateTokens(user.id, user.email, user.role);
            const newHash = this.hashToken(tokens.refreshToken);
            await this.userRepo.update(user.id, { refreshTokenHash: newHash });

            return tokens;
        } catch (err: any) {
            throw new UnauthorizedException(err.message || 'Invalid or expired refresh token');
        }
    }

    async logout(userId: string) {
        if (userId && userId !== 'platform-dev-master') {
            await this.userRepo.update(userId, { refreshTokenHash: null });
        }
        return { success: true, message: 'Logged out successfully' };
    }

    async login(dto: LoginDto) {
        const count = await this.userRepo.count();
        if (count === 0) {
            await this.seedAllPersonas();
        }

        let inputEmail = (dto.email || '').trim().toLowerCase();
        const inputPassword = (dto.password || '').trim();

        // Shorthand aliases resolution
        const aliases: Record<string, string> = {
            'admin': 'super.admin@feathrtech.com',
            'superadmin': 'super.admin@feathrtech.com',
            'super.admin': 'super.admin@feathrtech.com',
            'super.admin@feathrtech.internal': 'super.admin@feathrtech.com',
            'super.admin@feathrtech.com': 'super.admin@feathrtech.com',
            'admin@feathrtech.internal': 'super.admin@feathrtech.com',
            'admin@feathrtech.com': 'super.admin@feathrtech.com',
            'hr': 'hr.admin.01@feathrtech.com',
            'hr.admin': 'hr.admin.01@feathrtech.com',
            'hr.admin.01': 'hr.admin.01@feathrtech.com',
            'hr.admin.01@feathrtech.internal': 'hr.admin.01@feathrtech.com',
            'hr.admin.01@feathrtech.com': 'hr.admin.01@feathrtech.com',
            'hr@feathrtech.internal': 'hr.admin.01@feathrtech.com',
            'hr@feathrtech.com': 'hr.admin.01@feathrtech.com',
            'manager': 'manager.01@feathrtech.com',
            'manager.01': 'manager.01@feathrtech.com',
            'manager.01@feathrtech.internal': 'manager.01@feathrtech.com',
            'manager.01@feathrtech.com': 'manager.01@feathrtech.com',
            'manager@feathrtech.internal': 'manager.01@feathrtech.com',
            'manager@feathrtech.com': 'manager.01@feathrtech.com',
            'employee': 'emp.01@feathrtech.com',
            'emp.01': 'emp.01@feathrtech.com',
            'emp.01@feathrtech.com': 'emp.01@feathrtech.com',
            'emp.01@feathrtech.internal': 'emp.01@feathrtech.com',
            'employee.01': 'emp.01@feathrtech.com',
            'employee.01@feathrtech.internal': 'emp.01@feathrtech.com',
            'employee.01@feathrtech.com': 'emp.01@feathrtech.com',
            'employee@feathrtech.internal': 'emp.01@feathrtech.com',
            'employee@feathrtech.com': 'emp.01@feathrtech.com',
            'aarav.mehta': 'aarav.mehta@feathrtech.com',
            'aarav.mehta@feathrtech.internal': 'aarav.mehta@feathrtech.com',
            'aarav.mehta@feathrtech.com': 'aarav.mehta@feathrtech.com',
        };

        if (aliases[inputEmail]) {
            inputEmail = aliases[inputEmail];
        } else if (inputEmail.endsWith('@feathrtech.internal')) {
            inputEmail = inputEmail.replace('@feathrtech.internal', '@feathrtech.com');
        } else if (!inputEmail.includes('@')) {
            inputEmail = `${inputEmail}@feathrtech.com`;
        }

        if (inputEmail.startsWith('employee.')) {
            inputEmail = inputEmail.replace('employee.', 'emp.');
        }

        // Dedicated Platform Admin check (dev@gmail.com / dev@mail.com)
        if (inputEmail === 'dev@gmail.com' || inputEmail === 'dev@mail.com') {
                if (inputPassword === '12345678') {
                    const tokens = this.generateTokens('platform-dev-master', inputEmail, 'Platform Admin', true);
                    return {
                        ...tokens,
                        user: {
                            id: 'platform-dev-master',
                            email: inputEmail,
                            fullName: 'Platform Admin / Developer',
                            role: 'Platform Admin',
                            isPlatformAdmin: true,
                            permissions: SYSTEM_PERMISSIONS.map((p) => p.key),
                        },
                        isPlatformAdmin: true,
                    };
                }
            }

            let user = await this.userRepo
                .createQueryBuilder('u')
                .leftJoinAndSelect('u.roles', 'roles')
                .leftJoinAndSelect('roles.permissions', 'permissions')
                .leftJoinAndSelect('u.directPermissions', 'directPermissions')
                .addSelect('u.passwordHash')
                .where('LOWER(TRIM(u.email)) = :email', { email: inputEmail })
                .getOne();

            // If not found, try fuzzy match on email prefix
            if (!user) {
                user = await this.userRepo
                    .createQueryBuilder('u')
                    .leftJoinAndSelect('u.roles', 'roles')
                    .leftJoinAndSelect('roles.permissions', 'permissions')
                    .leftJoinAndSelect('u.directPermissions', 'directPermissions')
                    .addSelect('u.passwordHash')
                    .where('LOWER(u.email) LIKE :pattern', { pattern: `%${inputEmail.split('@')[0]}%` })
                    .getOne();
            }

            if (!user) {
                throw new UnauthorizedException('Invalid email or password');
            }

            const storedPassword = (user.passwordHash || '').trim();
            const isPasswordMatch = storedPassword === inputPassword;

            if (!isPasswordMatch) {
                throw new UnauthorizedException('Invalid email or password');
            }

            const tokens = this.generateTokens(user.id, user.email, user.role);
            const refreshHash = this.hashToken(tokens.refreshToken);
            await this.userRepo.update(user.id, { refreshTokenHash: refreshHash });

            const { passwordHash, ...safeUser } = user;
            (safeUser as any).permissions = this.getUserPermissions(user);
            return {
                ...tokens,
                user: safeUser,
                navigation: this.getNavigationMatrix(user.role),
            };
        }

        getUserPermissions(user: User): string[] {
            if (user.role === UserRole.SUPER_ADMIN || (Array.isArray(user.roles) && user.roles.some(r => r.name === 'Super Admin' || r.slug === 'super_admin'))) {
                return SYSTEM_PERMISSIONS.map(p => p.key);
            }
            const permKeys = new Set<string>();
            if (Array.isArray(user.roles)) {
                for (const role of user.roles) {
                    if (role.isActive !== false && Array.isArray(role.permissions)) {
                        for (const p of role.permissions) permKeys.add(p.key);
                    }
                }
            }
            if (Array.isArray(user.directPermissions)) {
                for (const p of user.directPermissions) permKeys.add(p.key);
            }
            return Array.from(permKeys);
        }

    async findById(id: string): Promise < User | null > {
            if(!id || typeof id !== 'string') return null;
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        if (!isUuid) return null;
        return this.userRepo.findOne({
            where: { id },
            relations: { roles: { permissions: true }, directPermissions: true },
        });
    }

    async findByRole(role: string): Promise<User | null> {
        return this.userRepo.findOne({
            where: { role: role as UserRole },
            relations: { roles: { permissions: true }, directPermissions: true },
        });
    }

    async findByEmail(email: string): Promise<User | null> {
        return this.userRepo.findOne({
            where: { email },
            relations: { roles: { permissions: true }, directPermissions: true },
        });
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

        const tokens = this.generateTokens(user.id, user.email, user.role);
        const refreshHash = this.hashToken(tokens.refreshToken);
        await this.userRepo.update(user.id, { refreshTokenHash: refreshHash });

        const { passwordHash, ...safeUser } = user;
        return {
            ...tokens,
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

    async changePassword(userId: string, currentPass: string, newPass: string) {
        if (!newPass || newPass.trim().length < 6) {
            throw new BadRequestException('New password must be at least 6 characters long');
        }
        const user = await this.userRepo
            .createQueryBuilder('u')
            .addSelect('u.passwordHash')
            .where('u.id = :userId', { userId })
            .getOne();
        if (!user) throw new NotFoundException('User not found');

        const stored = (user.passwordHash || '').trim();
            if (stored && stored !== currentPass.trim()) {
                throw new UnauthorizedException('Current password does not match');
            }

            user.passwordHash = newPass.trim();
            await this.userRepo.save(user);
            return { message: 'Password changed successfully' };
        }

    async getSuperAdminContact(currentUser ?: User) {
            let superAdmin: User | null = null;
            if (currentUser?.companyId) {
                superAdmin = await this.userRepo.findOne({
                    where: { role: UserRole.SUPER_ADMIN, companyId: currentUser.companyId, isActive: true },
                    select: ['id', 'fullName', 'email', 'designation'],
                });
            }
            if (!superAdmin) {
                superAdmin = await this.userRepo.findOne({
                    where: { role: UserRole.SUPER_ADMIN, isActive: true },
                    select: ['id', 'fullName', 'email', 'designation'],
                });
            }
            return {
                name: superAdmin?.fullName || 'Vikram Rathore (Super Admin)',
                email: superAdmin?.email || 'super.admin@feathrtech.com',
                designation: superAdmin?.designation || 'Super Administrator',
            };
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
