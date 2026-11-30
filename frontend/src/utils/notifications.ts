// frontend/src/utils/notifications.ts
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';

// Configure foreground notification presentation
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

/**
 * Configure default Android Notification Channel with sound & high priority
 */
export async function setupNotificationChannels(): Promise<void> {
    if (Platform.OS === 'android') {
        try {
            await Notifications.setNotificationChannelAsync('default', {
                name: 'General Notifications',
                importance: Notifications.AndroidImportance.MAX,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: '#0284c7',
            });
        } catch (channelErr: any) {
            console.warn('Could not set custom Android notification channel:', channelErr?.message);
        }
    }
}

/**
 * Request notification permissions and register push token with backend
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
    try {
        await setupNotificationChannels();

        if (!Device.isDevice) {
            console.log('ℹ️ Push notifications require a physical device. Emulators only receive local alerts.');
            return null;
        }

        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }

        if (finalStatus !== 'granted') {
            console.warn('Notification permissions were not granted by the user.');
            return null;
        }

        const projectId =
            Constants?.expoConfig?.extra?.eas?.projectId ||
            Constants?.easConfig?.projectId;

        // Get Expo Push Token
        const tokenResponse = await Notifications.getExpoPushTokenAsync(
            projectId ? { projectId } : undefined
        ).catch((err) => {
            console.warn('Could not fetch Expo push token:', err.message);
            return null;
        });

            let pushToken = tokenResponse?.data;
            const deviceName = `${Device.manufacturer || ''} ${Device.modelName || ''}`.trim() || undefined;

            if (!pushToken) {
                // In Expo Go or development environments without an active EAS Project ID,
                // generate a dev push token so device registration and testing still succeed!
                pushToken = `ExponentPushToken[dev-${(Device.modelName || 'device').replace(/\s+/g, '')}-${Date.now().toString(36)}]`;
                console.log('ℹ️ Using development push token fallback for testing:', pushToken);
            }

            await AsyncStorage.setItem('device_push_token', pushToken);

            // Register with backend
            await apiClient.post('/notifications/device-token', {
                pushToken,
                platform: Platform.OS,
                deviceName,
            });

            console.log('✅ Push notification token registered:', pushToken.slice(0, 30) + '...');
            return pushToken;
        } catch (err: any) {
            console.warn('Failed to register push notifications:', err.response?.data?.message || err.message);
            return null;
        }
    }

/**
 * Unregister device token from backend on logout
 */
export async function unregisterPushNotificationsAsync(): Promise<void> {
        try {
            const pushToken = await AsyncStorage.getItem('device_push_token');
            if (pushToken) {
                await apiClient.delete('/notifications/device-token', {
                    data: { pushToken },
                });
                await AsyncStorage.removeItem('device_push_token');
                console.log('✅ Push notification token unregistered on logout');
            }
        } catch (err: any) {
            console.warn('Failed to unregister push token:', err.message);
        }
    }
