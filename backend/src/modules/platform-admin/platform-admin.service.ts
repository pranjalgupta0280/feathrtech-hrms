import { Injectable, OnModuleInit, UnauthorizedException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { Company, CompanyStatus } from './entities/company.entity';
import { PlatformAdmin } from './entities/platform-admin.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Role } from '../auth-rbac/entities/role.entity';
import { Permission } from '../auth-rbac/entities/permission.entity';
import { UserRole } from '../../common/constants/roles.enum';
import { SYSTEM_PERMISSIONS } from '../auth-rbac/rbac-seed.service';
import { CreateCompanyDto } from './dto/create-company.dto';

@Injectable()
export class PlatformAdminService implements OnModuleInit {
    constructor(
        @InjectRepository(Company)
        private readonly companyRepo: Repository<Company>,
        @InjectRepository(PlatformAdmin)
        private readonly platformAdminRepo: Repository<PlatformAdmin>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(Role)
        private readonly roleRepo: Repository<Role>,
        @InjectRepository(Permission)
        private readonly permRepo: Repository<Permission>,
        private readonly jwtService: JwtService,
    ) { }

    async onModuleInit() {
        await this.seedPlatformDefaults();
    }

    private async seedPlatformDefaults() {
        // 1. Seed Master Platform Admin (dev@gmail.com & dev@mail.com)
        for (const devEmail of ['dev@gmail.com', 'dev@mail.com']) {
            let devAdmin = await this.platformAdminRepo.findOne({ where: { email: devEmail } });
            if (!devAdmin) {
                devAdmin = this.platformAdminRepo.create({
                    email: devEmail,
                    password: '12345678',
                    fullName: 'Platform Admin / Developer',
                    isActive: true,
                });
                await this.platformAdminRepo.save(devAdmin);
            } else if (devAdmin.password === 'password123') {
                devAdmin.password = '12345678';
                await this.platformAdminRepo.save(devAdmin);
            }
        }

        // 2. Seed Default Company (FeathrTech Solutions)
        let defaultCompany = await this.companyRepo.findOne({ where: { name: 'FeathrTech Solutions' } });
        if (!defaultCompany) {
            defaultCompany = this.companyRepo.create({
                name: 'FeathrTech Solutions',
                email: 'contact@feathrtech.com',
                industry: 'Information Technology',
                companySize: '50-100',
                status: CompanyStatus.ACTIVE,
            });
            defaultCompany = await this.companyRepo.save(defaultCompany);
        }

        // 3. Associate any existing unassigned users with default company
        await this.userRepo
            .createQueryBuilder()
            .update(User)
            .set({ companyId: defaultCompany.id })
            .where('company_id IS NULL')
            .execute();

        try {
            await this.userRepo.manager.query(`UPDATE projects SET company_id = $1 WHERE company_id IS NULL`, [defaultCompany.id]);
            await this.userRepo.manager.query(`UPDATE tasks SET company_id = $1 WHERE company_id IS NULL`, [defaultCompany.id]);
            await this.userRepo.manager.query(`UPDATE holidays SET company_id = $1 WHERE company_id IS NULL`, [defaultCompany.id]);
            await this.userRepo.manager.query(`UPDATE leave_requests SET company_id = $1 WHERE company_id IS NULL`, [defaultCompany.id]);
            await this.userRepo.manager.query(`UPDATE leave_types SET company_id = $1 WHERE company_id IS NULL`, [defaultCompany.id]);
        } catch (e) {
            // Non-blocking in case tables are creating
        }
    }

    async login(dto: { email: string; password?: string }) {
        const inputEmail = (dto.email || '').trim().toLowerCase();
        const inputPassword = (dto.password || '').trim();

        const admin = await this.platformAdminRepo.findOne({ where: { email: inputEmail } });
        if (!admin || !admin.isActive) {
            // Also allow direct fallback if dev@gmail.com or dev@mail.com matches
                if ((inputEmail === 'dev@gmail.com' || inputEmail === 'dev@mail.com') && inputPassword === '12345678') {
                    const token = this.jwtService.sign({
                        sub: 'platform-dev-master',
                        email: inputEmail,
                        isPlatformAdmin: true,
                    });
                    return {
                        accessToken: token,
                        admin: {
                            id: 'platform-dev-master',
                            email: inputEmail,
                            fullName: 'Platform Admin / Developer',
                        },
                    };
                }
                throw new UnauthorizedException('Invalid platform admin credentials');
            }

            const isMatch = admin.password === inputPassword;
            if (!isMatch) {
                throw new UnauthorizedException('Invalid platform admin credentials');
            }

            const token = this.jwtService.sign({
                sub: admin.id,
                email: admin.email,
                isPlatformAdmin: true,
            });

            return {
                accessToken: token,
                admin: {
                    id: admin.id,
                    email: admin.email,
                    fullName: admin.fullName,
                },
            };
        }

    async getDashboardMetrics() {
            const totalCompanies = await this.companyRepo.count();
            const activeCompanies = await this.companyRepo.count({ where: { status: CompanyStatus.ACTIVE } });
            const suspendedCompanies = await this.companyRepo.count({ where: { status: CompanyStatus.SUSPENDED } });
            const totalUsers = await this.userRepo.count();
            const totalSuperAdmins = await this.userRepo.count({ where: { role: UserRole.SUPER_ADMIN } });

            const newCompanies = await this.companyRepo.find({
                order: { createdAt: 'DESC' },
                take: 5,
            });

            return {
                totalCompanies,
                activeCompanies,
                suspendedCompanies,
                totalUsers,
                totalSuperAdmins,
                newCompaniesCount: newCompanies.length,
                recentCompanies: newCompanies,
            };
        }

    async getCompanies(statusFilter ?: string, search ?: string) {
            const qb = this.companyRepo.createQueryBuilder('c');

            if (statusFilter && statusFilter !== 'ALL') {
                qb.andWhere('c.status = :status', { status: statusFilter });
            }

            if (search && search.trim()) {
                qb.andWhere('LOWER(c.name) LIKE :search OR LOWER(c.email) LIKE :search', {
                    search: `%${search.trim().toLowerCase()}%`,
                });
            }

            qb.orderBy('c.createdAt', 'DESC');
            const companies = await qb.getMany();

            const result = [];
            for (const company of companies) {
                const users = await this.userRepo.find({
                    where: { companyId: company.id },
                    relations: { roles: true },
                    order: { createdAt: 'ASC' },
                });

                const superAdmins = users.filter((u) =>
                    u.role === UserRole.SUPER_ADMIN ||
                    u.roles?.some((r) => r.name === 'Super Admin' || r.slug === 'super-admin' || r.slug === 'super_admin')
                );
                const initialAdmin = superAdmins[0] || null;

                result.push({
                    ...company,
                    totalMembers: users.length,
                    superAdminCount: superAdmins.length,
                    initialSuperAdmin: initialAdmin
                        ? {
                            id: initialAdmin.id,
                            fullName: initialAdmin.fullName,
                            email: initialAdmin.email,
                            employeeCode: initialAdmin.employeeCode,
                            designation: initialAdmin.designation,
                            role: initialAdmin.role,
                            createdAt: initialAdmin.createdAt,
                        }
                        : null,
                    superAdmins: superAdmins.map((sa) => ({
                        id: sa.id,
                        fullName: sa.fullName,
                        email: sa.email,
                        employeeCode: sa.employeeCode,
                        designation: sa.designation,
                        role: sa.role,
                        createdAt: sa.createdAt,
                    })),
                });
            }

            return result;
        }

    async getCompanyDetails(id: string) {
            const company = await this.companyRepo.findOne({ where: { id } });
            if (!company) throw new NotFoundException('Company not found');

            const users = await this.userRepo.find({
                where: { companyId: id },
                order: { createdAt: 'ASC' },
            });

            const superAdmins = users.filter((u) => u.role === UserRole.SUPER_ADMIN);

            return {
                company,
                totalMembers: users.length,
                superAdminCount: superAdmins.length,
                superAdmins,
                members: users,
            };
        }

    async createCompany(dto: CreateCompanyDto) {
            const compName = (dto.name || '').trim();
            const compEmail = (dto.email || '').trim().toLowerCase();
            const adminEmail = (dto.superAdminEmail || '').trim().toLowerCase();
            const adminName = (dto.superAdminFullName || '').trim();
            const adminPass = (dto.superAdminPassword || 'password123').trim();

            if (!compName) throw new BadRequestException('Company name is required');
            if (!adminEmail) throw new BadRequestException('Initial Super Admin email is required');
            if (!adminName) throw new BadRequestException('Initial Super Admin full name is required');

            // Check for existing user email
            const existingUser = await this.userRepo.findOne({ where: { email: adminEmail } });
            if (existingUser) {
                throw new BadRequestException(`A user with email ${adminEmail} already exists`);
            }

            // 1. Create and save Company record
            const company = this.companyRepo.create({
                name: compName,
                email: compEmail || adminEmail,
                contactNumber: dto.contactNumber || null,
                industry: dto.industry || null,
                companySize: dto.companySize || null,
                status: dto.status || CompanyStatus.ACTIVE,
            });
            const savedCompany = await this.companyRepo.save(company);

            // 2. Resolve Super Admin role & permissions
            let superAdminRole = await this.roleRepo.findOne({ where: { name: UserRole.SUPER_ADMIN } });
            if (!superAdminRole) {
                superAdminRole = await this.roleRepo.findOne({ where: { name: 'Super Admin' } });
            }

            const systemPerms = await this.permRepo.find();

            // 3. Create the first user for that company
            const codePrefix = compName.slice(0, 4).toUpperCase().replace(/[^A-Z]/g, 'CO');
            let employeeCode = (dto.employeeCode || `${codePrefix}-SA-01`).trim();
            let counter = 1;
            while (await this.userRepo.findOne({ where: { employeeCode } })) {
                counter++;
                employeeCode = `${codePrefix}-SA-${String(counter).padStart(2, '0')}`;
            }

            const newUser = this.userRepo.create({
                companyId: savedCompany.id,
                fullName: adminName,
                email: adminEmail,
                employeeCode,
                passwordHash: adminPass,
                role: UserRole.SUPER_ADMIN,
                roles: superAdminRole ? [superAdminRole] : [],
                directPermissions: systemPerms,
                department: 'Executive',
                designation: dto.designation || 'Founder & CEO',
                location: 'Headquarters',
                joiningDate: new Date().toISOString().split('T')[0],
                employmentType: 'Full-Time',
                isActive: true,
            });
            const savedUser = await this.userRepo.save(newUser);

            return {
                message: `Company '${savedCompany.name}' and initial Super Admin created successfully`,
                company: savedCompany,
                initialSuperAdmin: {
                    id: savedUser.id,
                    fullName: savedUser.fullName,
                    email: savedUser.email,
                    employeeCode: savedUser.employeeCode,
                    role: savedUser.role,
                    companyId: savedCompany.id,
                },
                credentials: {
                    companyName: savedCompany.name,
                    loginId: savedUser.email,
                    email: savedUser.email,
                    password: adminPass,
                    employeeCode: savedUser.employeeCode,
                },
            };
        }

    async suspendCompany(id: string) {
            const company = await this.companyRepo.findOne({ where: { id } });
            if (!company) throw new NotFoundException('Company not found');

            company.status = CompanyStatus.SUSPENDED;
            await this.companyRepo.save(company);

            // Deactivate all users of this company
            await this.userRepo
                .createQueryBuilder()
                .update(User)
                .set({ isActive: false })
                .where('company_id = :id', { id })
                .execute();

            return { message: `Company '${company.name}' suspended successfully`, company };
        }

    async activateCompany(id: string) {
            const company = await this.companyRepo.findOne({ where: { id } });
            if (!company) throw new NotFoundException('Company not found');

            company.status = CompanyStatus.ACTIVE;
            await this.companyRepo.save(company);

            // Reactivate all users of this company
            await this.userRepo
                .createQueryBuilder()
                .update(User)
                .set({ isActive: true })
                .where('company_id = :id', { id })
                .execute();

            return { message: `Company '${company.name}' reactivated successfully`, company };
        }

    async getCompanyUsers(id: string) {
            const company = await this.companyRepo.findOne({ where: { id } });
            if (!company) throw new NotFoundException('Company not found');

            return this.userRepo.find({
                where: { companyId: id },
                relations: { roles: true },
                order: { role: 'ASC', fullName: 'ASC' },
            });
        }

    async updateSuperAdminPassword(id: string, newPassword: string) {
            if (!newPassword || newPassword.trim().length < 6) {
                throw new BadRequestException('New password must be at least 6 characters long');
            }

            const user = await this.userRepo.findOne({
                where: { id },
                relations: { roles: true },
            });
            if (!user) {
                throw new NotFoundException('Super Admin not found');
            }

            user.passwordHash = newPassword.trim();
            await this.userRepo.save(user);

            return {
                message: `Password for ${user.fullName} (${user.email}) updated successfully.`,
                user: {
                    id: user.id,
                    fullName: user.fullName,
                    email: user.email,
                },
            };
        }

    async deleteSuperAdmin(id: string) {
            const user = await this.userRepo.findOne({
                where: { id },
                relations: { roles: true },
            });
            if (!user) {
                throw new NotFoundException('Super Admin not found');
            }

            const isSuperAdmin =
                user.role === UserRole.SUPER_ADMIN ||
                user.roles?.some((r) => r.name === 'Super Admin' || r.slug === 'super-admin' || r.slug === 'super_admin');

            if (!isSuperAdmin) {
                throw new BadRequestException('User is not a Super Admin');
            }

            // Clean up join tables explicitly to avoid constraint errors
            await this.userRepo.manager.query(`DELETE FROM user_roles WHERE user_id = $1`, [id]).catch(() => { });
            await this.userRepo.manager.query(`DELETE FROM user_permissions WHERE user_id = $1`, [id]).catch(() => { });

            // Nullify any reportingManagerId referencing this user
            await this.userRepo.update({ reportingManagerId: id }, { reportingManagerId: null }).catch(() => { });

            // Delete user
            await this.userRepo.remove(user);

            return {
                message: `Super Admin ${user.fullName} (${user.email}) deleted successfully.`,
                deletedId: id,
            };
        }
    }
