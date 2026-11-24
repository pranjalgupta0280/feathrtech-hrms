import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Company } from './entities/company.entity';
import { PlatformAdmin } from './entities/platform-admin.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { Role } from '../auth-rbac/entities/role.entity';
import { Permission } from '../auth-rbac/entities/permission.entity';
import { PlatformAdminService } from './platform-admin.service';
import { PlatformAdminController } from './platform-admin.controller';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            Company,
            PlatformAdmin,
            User,
            Role,
            Permission,
        ]),
        JwtModule.registerAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => ({
                secret: configService.get<string>('JWT_SECRET', 'feathrtech_ultra_secure_jwt_secret_key_2026_dev_prod'),
                signOptions: { expiresIn: '7d' },
            }),
        }),
    ],
    controllers: [PlatformAdminController],
    providers: [PlatformAdminService],
    exports: [PlatformAdminService],
})
export class PlatformAdminModule { }
