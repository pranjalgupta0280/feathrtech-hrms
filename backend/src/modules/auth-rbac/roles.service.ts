// backend/src/modules/auth-rbac/roles.service.ts
import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, DataSource } from 'typeorm';
import { Role } from './entities/role.entity';
import { Permission } from './entities/permission.entity';
import { User } from './entities/user.entity';

export interface CreateRoleDto {
    name: string;
    description?: string;
    permissionIds?: string[];
}

export interface UpdateRoleDto {
    name?: string;
    description?: string;
    permissionIds?: string[];
    isActive?: boolean;
}

@Injectable()
export class RolesService {
    constructor(
        @InjectRepository(Role)
        private readonly roleRepo: Repository<Role>,

        @InjectRepository(Permission)
        private readonly permissionRepo: Repository<Permission>,

        @InjectRepository(User)
        private readonly userRepo: Repository<User>,

        private readonly dataSource: DataSource,
    ) { }

    /**
     * List all roles with eager permissions and active user count.
     */
    async findAll() {
        const roles = await this.roleRepo.find({
            relations: { permissions: true },
            order: { isSystem: 'DESC', name: 'ASC' },
        });

        // Compute assigned user counts for each role
        const userCounts = await this.userRepo
            .createQueryBuilder('u')
            .innerJoin('u.roles', 'r')
            .select('r.id', 'roleId')
            .addSelect('COUNT(u.id)', 'count')
            .groupBy('r.id')
            .getRawMany();

        const countMap = new Map<string, number>();
        for (const row of userCounts) {
            countMap.set(row.roleId, parseInt(row.count, 10));
        }

        return roles.map(r => ({
            ...r,
            userCount: countMap.get(r.id) || 0,
            permissionCount: r.permissions ? r.permissions.length : 0,
        }));
    }

    /**
     * Get a single role by ID.
     */
    async findOne(id: string) {
        const role = await this.roleRepo.findOne({
            where: { id },
            relations: { permissions: true },
        });

        if (!role) {
            throw new NotFoundException(`Role with ID '${id}' not found`);
        }

        const userCount = await this.userRepo
            .createQueryBuilder('u')
            .innerJoin('u.roles', 'r', 'r.id = :id', { id })
            .getCount();

        return {
            ...role,
            userCount,
            permissionCount: role.permissions ? role.permissions.length : 0,
        };
    }

    /**
     * Create a new custom role with atomic transaction and ID validation (Suggestion 7).
     */
    async create(dto: CreateRoleDto, actor: User) {
        const trimmedName = (dto.name || '').trim();
        if (!trimmedName) {
            throw new BadRequestException('Role name is required');
        }

        const slug = trimmedName
            .toLowerCase()
            .replace(/\s+/g, '_')
            .replace(/[^a-z0-9_]/g, '');

        const existing = await this.roleRepo.findOne({
            where: [{ name: trimmedName }, { slug }],
        });

        if (existing) {
            throw new BadRequestException(`A role with name '${trimmedName}' or slug '${slug}' already exists`);
        }

        // Suggestion 7: Validate every selected permission ID
        let permissions: Permission[] = [];
        if (dto.permissionIds && dto.permissionIds.length > 0) {
            permissions = await this.permissionRepo.find({
                where: { id: In(dto.permissionIds) },
            });

            if (permissions.length !== dto.permissionIds.length) {
                const foundIds = new Set(permissions.map(p => p.id));
                const invalidIds = dto.permissionIds.filter(id => !foundIds.has(id));
                throw new BadRequestException(
                    `Invalid permission IDs provided: ${invalidIds.join(', ')}`
                );
            }
        }

        // Execute in transaction so role and permissions are atomic
        return this.dataSource.transaction(async (manager) => {
            const role = manager.create(Role, {
                name: trimmedName,
                slug,
                description: dto.description?.trim() || null,
                isSystem: false,
                isActive: true,
                permissions,
            });

            return manager.save(Role, role);
        });
    }

    /**
     * Update an existing role.
     */
    async update(id: string, dto: UpdateRoleDto, actor: User) {
        const role = await this.roleRepo.findOne({
            where: { id },
            relations: { permissions: true },
        });

        if (!role) {
            throw new NotFoundException(`Role with ID '${id}' not found`);
        }

        // System role protection
        if (role.isSystem) {
            if (dto.name && dto.name.trim() !== role.name) {
                throw new ForbiddenException(`Predefined system role '${role.name}' cannot be renamed.`);
            }
        }

        // Suggestion 2: Super Admin must never have permissions removed
        if (role.name === 'Super Admin' && dto.permissionIds) {
            const totalPerms = await this.permissionRepo.count();
            if (dto.permissionIds.length < totalPerms) {
                throw new ForbiddenException('Cannot remove permissions from Super Admin full-access role.');
            }
        }

        // Validate permission IDs if updating permissions
        let updatedPermissions: Permission[] | undefined;
        if (dto.permissionIds !== undefined) {
            if (dto.permissionIds.length === 0) {
                updatedPermissions = [];
            } else {
                updatedPermissions = await this.permissionRepo.find({
                    where: { id: In(dto.permissionIds) },
                });

                if (updatedPermissions.length !== dto.permissionIds.length) {
                    const foundIds = new Set(updatedPermissions.map(p => p.id));
                    const invalidIds = dto.permissionIds.filter(pid => !foundIds.has(pid));
                    throw new BadRequestException(
                        `Invalid permission IDs provided: ${invalidIds.join(', ')}`
                    );
                }
            }
        }

        return this.dataSource.transaction(async (manager) => {
            if (dto.name && !role.isSystem) {
                const trimmedName = dto.name.trim();
                const slug = trimmedName.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');

                const conflict = await manager.findOne(Role, {
                    where: [{ name: trimmedName }, { slug }],
                });
                if (conflict && conflict.id !== id) {
                    throw new BadRequestException(`Role with name '${trimmedName}' already exists`);
                }

                role.name = trimmedName;
                role.slug = slug;
            }

            if (dto.description !== undefined) {
                role.description = dto.description.trim() || null;
            }

            if (dto.isActive !== undefined) {
                role.isActive = dto.isActive;
            }

            if (updatedPermissions !== undefined) {
                role.permissions = updatedPermissions;
            }

            return manager.save(Role, role);
        });
    }

    /**
     * Delete a role with safeguards (Suggestion 2 & 7).
     */
    async delete(id: string, actor: User) {
        const role = await this.roleRepo.findOne({ where: { id } });

        if (!role) {
            throw new NotFoundException(`Role with ID '${id}' not found`);
        }

        if (role.isSystem) {
            throw new ForbiddenException(`System default role '${role.name}' cannot be deleted.`);
        }

        // Prevent deletion if active users are assigned
        const userCount = await this.userRepo
            .createQueryBuilder('u')
            .innerJoin('u.roles', 'r', 'r.id = :id', { id })
            .getCount();

        if (userCount > 0) {
            throw new BadRequestException(
                `Cannot delete role '${role.name}' because ${userCount} employee(s) are currently assigned to it. Please reassign them first.`
            );
        }

        await this.roleRepo.remove(role);
        return { message: `Role '${role.name}' deleted successfully` };
    }

    /**
     * Assign permissions to role.
     */
    async assignPermissions(roleId: string, permissionIds: string[], actor: User) {
        return this.update(roleId, { permissionIds }, actor);
    }

    /**
     * Assign a role to a user.
     */
    async assignRoleToUser(userId: string, roleId: string) {
        const user = await this.userRepo.findOne({
            where: { id: userId },
            relations: { roles: true },
        });

        if (!user) throw new NotFoundException(`User with ID '${userId}' not found`);

        const role = await this.roleRepo.findOne({ where: { id: roleId } });
        if (!role) throw new NotFoundException(`Role with ID '${roleId}' not found`);

        if (!user.roles.some(r => r.id === role.id)) {
            user.roles.push(role);
            await this.userRepo.save(user);
        }

        return {
            message: `Role '${role.name}' assigned to ${user.fullName}`,
            user: {
                id: user.id,
                fullName: user.fullName,
                roles: user.roles.map(r => ({ id: r.id, name: r.name })),
            },
        };
    }

    /**
     * Remove a role from a user with last Super Admin protection.
     */
    async removeRoleFromUser(userId: string, roleId: string) {
        const user = await this.userRepo.findOne({
            where: { id: userId },
            relations: { roles: true },
        });

        if (!user) throw new NotFoundException(`User with ID '${userId}' not found`);

        const role = await this.roleRepo.findOne({ where: { id: roleId } });
        if (!role) throw new NotFoundException(`Role with ID '${roleId}' not found`);

        // Suggestion 2: Prevent removing the last Super Admin
        if (role.name === 'Super Admin') {
            const superAdminCount = await this.userRepo
                .createQueryBuilder('u')
                .innerJoin('u.roles', 'r', 'r.name = :name', { name: 'Super Admin' })
                .getCount();

            if (superAdminCount <= 1) {
                throw new ForbiddenException('Cannot remove Super Admin role from the last remaining administrator.');
            }
        }

        user.roles = user.roles.filter(r => r.id !== roleId);
        if (user.roles.length === 0) {
            // Assign default Employee role so user is never role-less
            const empRole = await this.roleRepo.findOne({ where: { name: 'Employee' } });
            if (empRole) user.roles.push(empRole);
        }

        await this.userRepo.save(user);

        return {
            message: `Role '${role.name}' removed from ${user.fullName}`,
            user: {
                id: user.id,
                fullName: user.fullName,
                roles: user.roles.map(r => ({ id: r.id, name: r.name })),
            },
        };
    }
}
