// backend/src/common/guards/roles.guard.ts
import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PERMISSIONS_KEY, RequiredPermissionsConfig } from '../decorators/require-permission.decorator';
import { UserRole } from '../constants/roles.enum';
import { DEFAULT_ROLE_PERMISSIONS_MAP } from '../../modules/auth-rbac/rbac-seed.service';

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        if (!requiredRoles || requiredRoles.length === 0) {
            return true;
        }

        const { user } = context.switchToHttp().getRequest();
        if (!user) {
            throw new ForbiddenException('Access denied. Authentication required.');
        }

        // 1. Super Admin universal bypass
        const isSuperAdmin =
            user.role === UserRole.SUPER_ADMIN ||
            user.role === 'Super Admin' ||
            (Array.isArray(user.roles) && user.roles.some((r: any) => (r.name || r.slug || r) === 'Super Admin' || (r.name || r.slug || r) === 'super_admin'));

        if (isSuperAdmin) {
            return true;
        }

        // 2. Check direct or assigned roles
        const userRoles: string[] = [];
        if (user.role) userRoles.push(user.role);
        if (Array.isArray(user.roles)) {
            for (const r of user.roles) {
                const name = r.name || r.slug || r;
                if (name && !userRoles.includes(name)) {
                    userRoles.push(name);
                }
            }
        }
        if (requiredRoles.some(r => userRoles.includes(r))) {
            return true;
        }

        // 3. Granular permission override: if the method or class specifies @RequirePermission and user has that permission, allow
        const permConfig = this.reflector.getAllAndOverride<RequiredPermissionsConfig>(PERMISSIONS_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (permConfig && permConfig.keys && permConfig.keys.length > 0) {
            const userPermKeys = new Set<string>();
            // Add default baseline permissions for user.role
            if (user.role && DEFAULT_ROLE_PERMISSIONS_MAP[user.role]) {
                for (const p of DEFAULT_ROLE_PERMISSIONS_MAP[user.role]) {
                    userPermKeys.add(p);
                }
            }
            if (Array.isArray(user.roles)) {
                for (const r of user.roles) {
                    if (r.isActive !== false && Array.isArray(r.permissions)) {
                        for (const p of r.permissions) userPermKeys.add(p.key);
                    }
                }
            }
            if (Array.isArray(user.directPermissions)) {
                for (const p of user.directPermissions) userPermKeys.add(p.key);
            }
            if (permConfig.keys.some(k => userPermKeys.has(k))) {
                return true;
            }
        }

        throw new ForbiddenException(
            `Access denied. Required role(s): ${requiredRoles.join(', ')}`,
        );
    }
}
