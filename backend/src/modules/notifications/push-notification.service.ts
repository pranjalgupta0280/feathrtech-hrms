import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { UserDeviceToken } from './entities/user-device-token.entity';

export interface PushNotificationPayload {
    title: string;
    body: string;
    data?: Record<string, any>;
    badge?: number;
    sound?: string;
    channelId?: string;
}

export interface ExpoPushMessage {
    to: string;
    title: string;
    body: string;
    data?: Record<string, any>;
    sound?: string;
    priority?: 'default' | 'normal' | 'high';
    channelId?: string;
    badge?: number;
}

@Injectable()
export class PushNotificationService {
    private readonly logger = new Logger(PushNotificationService.name);
    private readonly EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

    constructor(
        @InjectRepository(UserDeviceToken)
        private readonly deviceTokenRepo: Repository<UserDeviceToken>,
    ) { }

    /**
     * Checks if a token matches the standard Expo push token format
     */
    isExpoPushToken(token: string): boolean {
        return (
            typeof token === 'string' &&
            (token.startsWith('ExponentPushToken[') ||
                token.startsWith('ExpoPushToken[') ||
                /^[a-zA-Z0-9_-]{32,}$/.test(token))
        );
    }

    /**
     * Dispatches push notification to a list of device tokens
     */
    async sendPushNotifications(
        tokens: string[],
        payload: PushNotificationPayload,
    ): Promise<{ sent: number; failed: number }> {
        if (!tokens || tokens.length === 0) {
            return { sent: 0, failed: 0 };
        }

        // 1. Filter valid push tokens
        const validTokens = tokens.filter((t) => this.isExpoPushToken(t));
        if (validTokens.length === 0) {
            this.logger.debug('No valid Expo push tokens to dispatch.');
            return { sent: 0, failed: 0 };
        }

        const isDevToken = (t: string) => t.includes('[dev-');
        const realTokens = validTokens.filter((t) => !isDevToken(t));
        const devTokens = validTokens.filter((t) => isDevToken(t));

        let totalSent = 0;
        let totalFailed = 0;

        if (devTokens.length > 0) {
            this.logger.log(
                `Simulated push delivery for ${devTokens.length} development device(s): "${payload.title}"`,
            );
            totalSent += devTokens.length;
        }

        if (realTokens.length === 0) {
            return { sent: totalSent, failed: totalFailed };
        }

        // 2. Prepare message objects
        const messages: ExpoPushMessage[] = realTokens.map((token) => ({
            to: token,
            title: payload.title,
            body: payload.body,
            data: payload.data || {},
            sound: payload.sound || 'default',
            priority: 'high',
            channelId: payload.channelId || 'default',
            badge: payload.badge,
        }));

        // 3. Chunk into batches of up to 100 (Expo limit)
        const CHUNK_SIZE = 100;
        const invalidTokens: string[] = [];

        const headers: Record<string, string> = {
            'Accept': 'application/json',
            'Accept-Encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
        };
        const expoAccessToken = process.env.EXPO_ACCESS_TOKEN;
        if (expoAccessToken) {
            headers['Authorization'] = `Bearer ${expoAccessToken}`;
        }

        for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
            const chunk = messages.slice(i, i + CHUNK_SIZE);
            try {
                const response = await fetch(this.EXPO_PUSH_URL, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(chunk),
                });

                if (!response.ok) {
                    this.logger.warn(`Expo push dispatch returned HTTP ${response.status}: ${response.statusText}`);
                    totalFailed += chunk.length;
                    continue;
                }

                const result = (await response.json()) as { data?: any[] };
                const tickets = Array.isArray(result?.data) ? result.data : [];

                tickets.forEach((ticket, idx) => {
                    const recipientToken = chunk[idx]?.to;
                    if (ticket.status === 'ok') {
                        totalSent++;
                    } else if (ticket.status === 'error') {
                        totalFailed++;
                        const errorType = ticket.details?.error;
                        this.logger.warn(`Push delivery error for token [${recipientToken?.slice(0, 24)}...]: ${ticket.message || errorType}`);

                        // Handle expired/uninstalled device tokens
                        if (errorType === 'DeviceNotRegistered' && recipientToken) {
                            invalidTokens.push(recipientToken);
                        }
                    }
                });
            } catch (err: any) {
                this.logger.error(`Failed to send push chunk: ${err.message}`);
                totalFailed += chunk.length;
            }
        }

        // 4. Automatically deactivate obsolete device tokens
        if (invalidTokens.length > 0) {
            try {
                await this.deviceTokenRepo.update(
                    { pushToken: In(invalidTokens) },
                    { isActive: false },
                );
                this.logger.log(`Deactivated ${invalidTokens.length} obsolete/unregistered device tokens.`);
            } catch (cleanupErr: any) {
                this.logger.warn(`Failed to clean up obsolete tokens: ${cleanupErr.message}`);
            }
        }

        this.logger.log(`Push dispatched: ${totalSent} delivered, ${totalFailed} failed across ${validTokens.length} devices.`);
        return { sent: totalSent, failed: totalFailed };
    }
}
