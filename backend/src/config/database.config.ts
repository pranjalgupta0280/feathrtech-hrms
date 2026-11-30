// backend/src/config/database.config.ts
import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export const getDatabaseConfig = (configService: ConfigService): TypeOrmModuleOptions => {
    const databaseUrl = configService.get<string>('DATABASE_URL');
    const isSsl =
        databaseUrl?.includes('render.com') ||
        databaseUrl?.includes('sslmode=require') ||
        configService.get<string>('DB_SSL') === 'true';
    const isSync =
        configService.get<string>('DB_SYNC') === 'true' ||
        configService.get<string>('NODE_ENV', 'development') !== 'production';

    if (databaseUrl) {
        return {
            type: 'postgres',
            url: databaseUrl,
            ssl: isSsl ? { rejectUnauthorized: false } : undefined,
            autoLoadEntities: true,
            synchronize: isSync,
            logging: false,
        };
    }

    return {
        type: 'postgres',
        host: configService.get<string>('POSTGRES_HOST', 'localhost'),
        port: configService.get<number>('POSTGRES_PORT', 5432),
        username: configService.get<string>('POSTGRES_USER', 'feathr_admin'),
        password: configService.get<string>('POSTGRES_PASSWORD', 'supersecret_pg'),
        database: configService.get<string>('POSTGRES_DB', 'feathrtech_hrms'),
        autoLoadEntities: true,
        synchronize: configService.get<string>('NODE_ENV', 'development') !== 'production',
        logging: false,
    };
};
