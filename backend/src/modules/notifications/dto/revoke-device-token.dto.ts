import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RevokeDeviceTokenDto {
    @ApiProperty({
        example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]',
        description: 'Push token to revoke on user logout or device change',
    })
    @IsString()
    @IsNotEmpty()
    pushToken: string;
}
