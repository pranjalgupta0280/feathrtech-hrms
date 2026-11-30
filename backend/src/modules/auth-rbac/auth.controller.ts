// backend/src/modules/auth-rbac/auth.controller.ts
import { Controller, Post, Body, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto, SwitchRoleDto, BiometricStepUpDto } from './dto/auth.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from './entities/user.entity';

@ApiTags('01. Authentication & RBAC')
@Controller('api/v1/auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Post('login')
    @ApiOperation({ summary: 'Login with email and password' })
    async login(@Body() loginDto: LoginDto) {
        return this.authService.login(loginDto);
    }

    @Post('refresh')
    @ApiOperation({ summary: 'Refresh access token using long-lived refresh token' })
    async refresh(@Body() body: { refreshToken: string }) {
        return this.authService.refreshTokens(body.refreshToken);
    }

    @Post('logout')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('jwt-auth')
    @ApiOperation({ summary: 'Revoke refresh token and sign out' })
    async logout(@CurrentUser('id') userId: string) {
        return this.authService.logout(userId);
    }

    @Get('me')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('jwt-auth')
    @ApiOperation({ summary: 'Get current authenticated user profile and navigation matrix' })
    async getProfile(@CurrentUser() user: User) {
        const permissions = this.authService.getUserPermissions(user);
        return {
            user: { ...user, permissions },
            navigation: this.authService.getNavigationMatrix(user.role),
        };
    }

    @Get('personas')
    @ApiOperation({ summary: 'List all seeded test personas for multi-role testing' })
    async getPersonas() {
        return this.authService.getPersonas();
    }

    @Post('seed')
    @ApiOperation({ summary: 'Seed all test personas into database' })
    async seed() {
        try {
            await this.authService.seedAllPersonas();
            return { message: 'Successfully seeded personas' };
        } catch (err: any) {
            return { error: err.message, detail: err.detail || err.toString() };
        }
    }

    @Post('switch-role')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('jwt-auth')
    @ApiOperation({ summary: 'Switch active user role for testing different personas' })
    async switchRole(
        @CurrentUser('id') userId: string,
        @Body() switchRoleDto: SwitchRoleDto,
    ) {
        return this.authService.switchRole(userId, switchRoleDto.role);
    }

    @Post('biometric-verify')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('jwt-auth')
    @ApiOperation({ summary: 'Generate biometric confirmation token for admin screens' })
    async biometricVerify(
        @CurrentUser('id') userId: string,
        @Body() dto: BiometricStepUpDto,
    ) {
        return this.authService.generateBiometricToken(userId, dto);
    }

    @Post('change-password')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('jwt-auth')
    @ApiOperation({ summary: 'Change user account password' })
    async changePassword(
        @CurrentUser('id') userId: string,
        @Body() dto: { currentPassword?: string; newPassword: string },
    ) {
        return this.authService.changePassword(userId, dto.currentPassword || '', dto.newPassword);
    }

    @Get('super-admin-contact')
    @ApiOperation({ summary: 'Get Super Admin contact name and email for forgot password' })
    async getSuperAdminContact(@CurrentUser() user?: User) {
        return this.authService.getSuperAdminContact(user);
    }
}
