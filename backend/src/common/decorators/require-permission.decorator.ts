// backend/src/common/decorators/require-permission.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';

export type PermissionMode = 'ANY' | 'ALL';

export interface RequiredPermissionsConfig {
    keys: string[];
    mode: PermissionMode;
}

/**
 * Require at least ONE of the specified permissions (ANY mode).
 * e.g. @RequirePermission('task.view_all', 'task.view_assigned')
 */
export const RequirePermission = (...keys: string[]) =>
    SetMetadata<string, RequiredPermissionsConfig>(PERMISSIONS_KEY, {
        keys,
        mode: 'ANY',
    });

/**
 * Require ALL of the specified permissions (ALL mode).
 * e.g. @RequireAllPermissions('project.edit', 'project.assign_members')
 */
export const RequireAllPermissions = (...keys: string[]) =>
    SetMetadata<string, RequiredPermissionsConfig>(PERMISSIONS_KEY, {
        keys,
        mode: 'ALL',
    });

/**
 * Flexible configuration for permission requirements.
 */
export const RequirePermissions = (config: RequiredPermissionsConfig) =>
    SetMetadata<string, RequiredPermissionsConfig>(PERMISSIONS_KEY, config);
