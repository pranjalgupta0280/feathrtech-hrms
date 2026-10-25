// backend/src/health.controller.ts
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';

@ApiTags('00. Health & Diagnostics')
@Controller('api/v1/health')
export class HealthController {
    constructor(private readonly dataSource: DataSource) { }

    @Get()
    @ApiOperation({ summary: 'Check PostgreSQL and API health status' })
    async checkHealth() {
        let postgresStatus = 'DOWN';
        try {
            await this.dataSource.query('SELECT 1');
            postgresStatus = 'UP';
        } catch {
            postgresStatus = 'DOWN';
        }

        return {
            status: postgresStatus === 'UP' ? 'OK' : 'DEGRADED',
            postgres: postgresStatus,
            timestamp: new Date().toISOString(),
        };
    }
}