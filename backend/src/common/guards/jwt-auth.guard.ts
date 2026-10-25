// backend/src/common/guards/jwt-auth.guard.ts
import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
    handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
        const req = context.switchToHttp().getRequest();
        const devRoleOverride = req.headers['x-mock-user-role'];

        if (err || !user) {
            throw err || new UnauthorizedException(info?.message || 'Invalid or missing Bearer token');
        }

        // Allow dev role override header in non-production environments
        if (devRoleOverride && process.env.NODE_ENV !== 'production') {
            user.role = devRoleOverride;
        }

        return user;
    }
}