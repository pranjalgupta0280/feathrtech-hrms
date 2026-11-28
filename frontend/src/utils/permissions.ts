// frontend/src/utils/permissions.ts
// Centralized RBAC and granular permission checking utility

export function isSuperAdmin(user: any): boolean {
    if (!user) return false;
    if (typeof user.role === 'string' && user.role.toLowerCase().includes('super admin')) return true;
    if (Array.isArray(user.roles)) {
        return user.roles.some((r: any) => {
            const val = String(r.name || r.slug || r).toLowerCase();
            return val.includes('super admin') || val.includes('super_admin');
        });
    }
    return false;
}

/**
 * Checks if a user has a specific permission key or at least one of multiple permission keys.
 * Super Admin always returns true (bypass).
 */
export function hasPermission(user: any, permissionKey: string | string[]): boolean {
    if (!user) return false;
    if (isSuperAdmin(user)) return true;

    const keysToCheck = Array.isArray(permissionKey) ? permissionKey : [permissionKey];
    if (keysToCheck.length === 0) return true;

    // Collect all permission keys the user has
    const userPerms = new Set<string>();

    // 1. Check user.permissions array (pre-computed by backend on login/me)
    if (Array.isArray(user.permissions)) {
        for (const p of user.permissions) {
            if (typeof p === 'string') userPerms.add(p);
            else if (p && typeof p.key === 'string') userPerms.add(p.key);
        }
    }

    // 2. Check directPermissions
    if (Array.isArray(user.directPermissions)) {
        for (const p of user.directPermissions) {
            if (typeof p === 'string') userPerms.add(p);
            else if (p && typeof p.key === 'string') userPerms.add(p.key);
            else if (p && typeof p.id === 'string') userPerms.add(p.id);
        }
    }

    // 3. Check roles permissions
    if (Array.isArray(user.roles)) {
        for (const role of user.roles) {
            if (role && role.isActive !== false && Array.isArray(role.permissions)) {
                for (const p of role.permissions) {
                    if (typeof p === 'string') userPerms.add(p);
                    else if (p && typeof p.key === 'string') userPerms.add(p.key);
                }
            }
        }
    }

    // Return true if user has at least one of the keys
    return keysToCheck.some(k => userPerms.has(k));
}

/**
 * Checks if a user has ALL of the specified permission keys.
 */
export function hasAllPermissions(user: any, permissionKeys: string[]): boolean {
    if (!user) return false;
    if (isSuperAdmin(user)) return true;
    if (!permissionKeys || permissionKeys.length === 0) return true;

    return permissionKeys.every(k => hasPermission(user, k));
}

/**
 * Checks if a user has access/ownership over a specific task or project.
 */
export function canEditTask(user: any, task: any): boolean {
    if (!user || !task) return false;
    if (isSuperAdmin(user)) return true;
    if (hasPermission(user, 'task.edit_all')) return true;

    // User is assignee
    if (task.assigneeId === user.id) return true;
    if (Array.isArray(task.assignees) && task.assignees.some((a: any) => a.id === user.id)) return true;

    // User is reporter / creator
    const reporterId = task.reporterId || task.creatorId || task.createdById;
    if (reporterId && reporterId === user.id) return true;

    // User is project creator or PM
    if (task.project && (task.project.createdById === user.id || task.project.pmId === user.id)) return true;

    // User has task.edit_assigned and is assignee
    if (hasPermission(user, 'task.edit_assigned')) {
        if (task.assigneeId === user.id || (Array.isArray(task.assignees) && task.assignees.some((a: any) => a.id === user.id))) {
            return true;
        }
    }

    return false;
}
