import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsIn } from 'class-validator';

export class RegisterDeviceTokenDto {
    @ApiProperty({
        example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]',
        description: 'Expo or FCM Push Token',
    })
    @IsString()
    @IsNotEmpty()
    pushToken: string;

    @ApiProperty({ example: 'android', enum: ['android', 'ios', 'web'] })
    @IsString()
    @IsIn(['android', 'ios', 'web'])
    platform: string;

    @ApiPropertyOptional({ example: 'Pixel 8 Pro' })
    @IsOptional()
    @IsString()
    deviceName?: string;
}
