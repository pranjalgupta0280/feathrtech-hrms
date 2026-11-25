// backend/src/common/utils/rbac.util.ts
import { User } from '../../modules/auth-rbac/entities/user.entity';
import { UserRole } from '../constants/roles.enum';
import { DEFAULT_ROLE_PERMISSIONS_MAP } from '../../modules/auth-rbac/rbac-seed.service';

export function isSuperAdminUser(user?: User | null): boolean {
    if (!user) return false;
    const directRole = (user.role as any);
    if (directRole === UserRole.SUPER_ADMIN || directRole === 'Super Admin' || directRole === 'super_admin') {
        return true;
    }
    if (Array.isArray(user.roles)) {
        return user.roles.some((r: any) => {
            const name = r.name || r.slug || r;
            return name === 'Super Admin' || name === 'super_admin' || name === UserRole.SUPER_ADMIN;
        });
    }
    return false;
}

export function userHasPermission(user?: User | null, permissionKey?: string | string[]): boolean {
    if (!user) return false;
    if (isSuperAdminUser(user)) return true;
    if (!permissionKey) return true;

    const keys = Array.isArray(permissionKey) ? permissionKey : [permissionKey];
    if (keys.length === 0) return true;

    const userPermKeys = new Set<string>();
    const permMap = DEFAULT_ROLE_PERMISSIONS_MAP as Record<string, string[]>;

    // 1. Role baseline defaults
    const roleKey = user.role as string;
    if (roleKey && permMap[roleKey]) {
        for (const p of permMap[roleKey]) {
            userPermKeys.add(p);
        }
    }

    // 2. Assigned roles
    if (Array.isArray(user.roles)) {
        for (const role of user.roles) {
            const roleName: string = typeof role === 'string' ? role : (role.name || role.slug || '');
            if (roleName && permMap[roleName]) {
                for (const p of permMap[roleName]) {
                    userPermKeys.add(p);
                }
            }
            if (role && (role as any).isActive !== false && Array.isArray(role.permissions)) {
                for (const perm of role.permissions) {
                    if (perm && perm.key) userPermKeys.add(perm.key);
                }
            }
        }
    }

    // 3. Direct permissions
    if (Array.isArray(user.directPermissions)) {
        for (const perm of user.directPermissions) {
            if (perm && perm.key) userPermKeys.add(perm.key);
        }
    }

    return keys.some(k => userPermKeys.has(k));
}
