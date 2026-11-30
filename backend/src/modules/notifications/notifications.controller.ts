import { Controller, Get, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';
import { UpdateNotificationSettingDto } from './dto/update-notification-setting.dto';

@ApiTags('09. Notifications')
@Controller('api/v1/notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('jwt-auth')
export class NotificationsController {
    constructor(private readonly notificationsService: NotificationsService) { }

    @Get()
    @ApiOperation({ summary: 'Get current user notifications (Strictly isolated by account)' })
    async getMyNotifications(@CurrentUser() user: User) {
        return this.notificationsService.getUserNotifications(user.id);
    }

    @Get('settings')
    @ApiOperation({ summary: 'Get current user notification preferences' })
    async getSettings(@CurrentUser() user: User) {
        return this.notificationsService.getSettings(user.id, user.companyId);
    }

    @Patch('settings')
    @ApiOperation({ summary: 'Update current user notification preferences' })
    async updateSettings(
        @CurrentUser() user: User,
        @Body() dto: UpdateNotificationSettingDto,
    ) {
        return this.notificationsService.updateSettings(user.id, dto, user.companyId);
    }

    @Get('unread-count')
    @ApiOperation({ summary: 'Get current user unread notifications count for bell badge' })
    async getUnreadCount(@CurrentUser() user: User) {
        const count = await this.notificationsService.getUnreadCount(user.id);
        return { unreadCount: count };
    }

    @Patch(':id/read')
    @ApiOperation({ summary: 'Mark a single notification as read' })
    async markAsRead(@CurrentUser() user: User, @Param('id') id: string) {
        return this.notificationsService.markAsRead(user.id, id);
    }

    @Patch('read-all')
    @ApiOperation({ summary: 'Mark all notifications for current user as read' })
    async markAllAsRead(@CurrentUser() user: User) {
        return this.notificationsService.markAllAsRead(user.id);
    }
}

