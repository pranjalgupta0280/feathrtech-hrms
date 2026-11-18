// backend/src/modules/auth-rbac/auth.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { User } from './entities/user.entity';
import { Role } from './entities/role.entity';
import { Permission } from './entities/permission.entity';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { RbacSeedService } from './rbac-seed.service';
import { RolesService } from './roles.service';
import { RolesController } from './roles.controller';
import { PermissionsController } from './permissions.controller';

@Module({
    imports: [
        TypeOrmModule.forFeature([User, Role, Permission]),
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.registerAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => ({
                secret: configService.get<string>('JWT_SECRET', 'feathrtech_dev_jwt_secret_2026'),
                signOptions: { expiresIn: '7d' },
            }),
        }),
    ],
    controllers: [AuthController, RolesController, PermissionsController],
    providers: [AuthService, JwtStrategy, RbacSeedService, RolesService],
    exports: [AuthService, RbacSeedService, RolesService, TypeOrmModule],
})
export class AuthModule { }