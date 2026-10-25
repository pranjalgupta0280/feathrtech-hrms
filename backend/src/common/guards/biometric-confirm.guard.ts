// backend/src/common/guards/biometric-confirm.guard.ts
import {
    Injectable,
    CanActivate,
    ExecutionContext,
    ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { BIOMETRIC_KEY } from '../decorators/require-biometric.decorator';

@Injectable()
export class BiometricConfirmGuard implements CanActivate {
    constructor(
        private reflector: Reflector,
        private jwtService: JwtService,
    ) { }

    canActivate(context: ExecutionContext): boolean {
        const requireBio = this.reflector.getAllAndOverride<boolean>(BIOMETRIC_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        if (!requireBio) {
            return true;
        }

        const request = context.switchToHttp().getRequest();
        const bioToken = request.headers['x-biometric-token'];

        if (!bioToken) {
            throw new ForbiddenException('Biometric confirmation token (x-biometric-token) required');
        }

        try {
            const payload = this.jwtService.verify(bioToken);
            if (!payload.biometricVerified) {
                throw new ForbiddenException('Invalid biometric step-up claim');
            }
            return true;
        } catch {
            throw new ForbiddenException('Expired or invalid biometric confirmation token');
        }
    }
}