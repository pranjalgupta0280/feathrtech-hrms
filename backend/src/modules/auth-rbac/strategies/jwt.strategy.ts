// backend/src/modules/auth-rbac/strategies/jwt.strategy.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthService } from '../auth.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(
        configService: ConfigService,
        private readonly authService: AuthService,
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: configService.get<string>('JWT_SECRET', 'feathrtech_dev_jwt_secret_2026'),
        });
    }

    async validate(payload: { sub: string; email: string; role: string }) {
        const user = await this.authService.findById(payload.sub);
        if (!user || !user.isActive) {
            throw new UnauthorizedException('User account is inactive or does not exist');
        }
        return user;
    }
}
