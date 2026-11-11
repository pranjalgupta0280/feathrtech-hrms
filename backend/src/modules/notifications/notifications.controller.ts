import { Controller, Get, Patch, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../auth-rbac/entities/user.entity';

@ApiTags('09. Notifications')
@Controller('api/v1/notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('jwt-auth')
export class NotificationsController {
    constructor(private readonly notificationsService: NotificationsService) {}

    @Get()
    @ApiOperation({ summary: 'Get current user notifications (Strictly isolated by account)' })
    async getMyNotifications(@CurrentUser() user: User) {
        return this.notificationsService.getUserNotifications(user.id);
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

