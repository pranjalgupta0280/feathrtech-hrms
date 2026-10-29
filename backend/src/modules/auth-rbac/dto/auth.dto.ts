// backend/src/modules/auth-rbac/dto/auth.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { UserRole } from '../../../common/constants/roles.enum';

export class LoginDto {
    @ApiProperty({
        example: 'super.admin@feathrtech.internal',
        description: 'Corporate email address of the employee',
    })
    @IsString()
    @IsNotEmpty()
    email: string;

    @ApiProperty({
        example: 'password123',
        description: 'Account password',
    })
    @IsString()
    @IsNotEmpty()
    password: string;
}

export class SwitchRoleDto {
    @ApiProperty({
        enum: UserRole,
        example: UserRole.HR_ADMIN,
        description: 'Target RBAC role to switch into for testing',
    })
    @IsEnum(UserRole)
    role: UserRole;
}

export class BiometricStepUpDto {
    @ApiPropertyOptional({
        example: 'device-bio-signature-ok',
        description: 'Biometric verification proof from Expo LocalAuthentication',
    })
    @IsOptional()
    @IsString()
    deviceSignature?: string;
}
