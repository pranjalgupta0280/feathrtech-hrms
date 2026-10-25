// backend/src/config/redis.config.ts
import { ConfigService } from '@nestjs/config';
import { redisStore } from 'cache-manager-redis-yet';
import { CacheModule } from '@nestjs/cache-manager';
export const getRedisCacheConfig = async (configService: ConfigService) => ({
    store: await redisStore({
        socket: {
            host: configService.get<string>('REDIS_HOST', 'localhost'),
            port: configService.get<number>('REDIS_PORT', 6379),
        },
        password: configService.get<string>('REDIS_PASSWORD', 'redis_secret_pass'),
        ttl: 60 * 1000,

    }),

});
CacheModule.register({
    isGlobal: true,
    // Fallback to memory store if Redis isn't running locally
    ttl: 60 * 1000,
})