import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from './entities/notification.entity';
import { NotificationSetting } from './entities/notification-setting.entity';
import { UserDeviceToken } from './entities/user-device-token.entity';
import { User } from '../auth-rbac/entities/user.entity';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { PushNotificationService } from './push-notification.service';

@Global()
@Module({
    imports: [TypeOrmModule.forFeature([Notification, NotificationSetting, UserDeviceToken, User])],
    controllers: [NotificationsController],
    providers: [NotificationsService, PushNotificationService],
    exports: [NotificationsService, PushNotificationService],
})
export class NotificationsModule { }

