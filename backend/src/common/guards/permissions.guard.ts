// backend/src/common/guards/permissions.guard.ts
import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY, RequiredPermissionsConfig } from '../decorators/require-permission.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
    constructor(private readonly reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const config = this.reflector.getAllAndOverride<RequiredPermissionsConfig>(PERMISSIONS_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        // Suggestion 4: If no permission decorator is present, the route is not permission-gated.
        // It only requires whatever authentication guard is on the route (e.g. JwtAuthGuard).
        if (!config || !config.keys || config.keys.length === 0) {
            return true;
        }

        const { user } = context.switchToHttp().getRequest();
        if (!user) {
            throw new ForbiddenException('Access denied. Authentication required.');
        }

        // Suggestion 2: Super Admin has protected recovery access with universal permissions
        const isSuperAdmin =
            user.role === 'Super Admin' ||
            (Array.isArray(user.roles) && user.roles.some((r: any) => r.name === 'Super Admin' || r.slug === 'super_admin'));

        if (isSuperAdmin) {
            return true;
        }

        // Collect all granular permissions from user's assigned roles AND direct permissions
        const userPermKeys = new Set<string>();
        if (Array.isArray(user.roles)) {
            for (const role of user.roles) {
                if (role.isActive !== false && Array.isArray(role.permissions)) {
                    for (const perm of role.permissions) {
                        userPermKeys.add(perm.key);
                    }
                }
            }
        }
        if (Array.isArray(user.directPermissions)) {
            for (const perm of user.directPermissions) {
                userPermKeys.add(perm.key);
            }
        }

        const { keys, mode } = config;

        // Suggestion 5: Deterministic ANY vs ALL evaluation
        if (mode === 'ALL') {
            const missing = keys.filter(k => !userPermKeys.has(k));
            if (missing.length > 0) {
                throw new ForbiddenException(
                    `Access denied. Missing required permission(s): ${missing.join(', ')}`
                );
            }
            return true;
        }

        // Default: ANY mode (having at least one permission is sufficient)
        const hasAny = keys.some(k => userPermKeys.has(k));
        if (!hasAny) {
            throw new ForbiddenException(
                `Access denied. Requires at least one permission of: ${keys.join(', ')}`
            );
        }

        return true;
    }
}
