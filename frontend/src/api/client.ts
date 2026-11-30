import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// ==========================================
// BACKEND API URL CONFIGURATION
// ==========================================
// 1. Cloud Backend (Render) - Used for standalone APK & remote deployment
export const CLOUD_API_URL = 'https://feathrtech-hrms.onrender.com/api/v1';

// 2. Local LAN Backend (Office) - Used for fast local Expo Go testing
export const LOCAL_API_URL = 'http://192.168.29.58:4000/api/v1';

// Priority: EXPO_PUBLIC_API_URL env var -> (in Expo Go __DEV__ ? local : cloud)
export const API_BASE_URL =
    process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? LOCAL_API_URL : CLOUD_API_URL);

const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request Interceptor: Attach current short-lived Access Token
apiClient.interceptors.request.use(async (config) => {
    const token = await AsyncStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Response Interceptor: Silent auto-refresh on 401 using long-lived Refresh Token
let isRefreshing = false;
let failedQueue: Array<{
    resolve: (token: string) => void;
    reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token!);
        }
    });
    failedQueue = [];
};

apiClient.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;

        if (
            error.response?.status === 401 &&
            originalRequest &&
            !originalRequest._retry &&
            !originalRequest.url?.includes('/auth/login') &&
            !originalRequest.url?.includes('/auth/refresh')
        ) {
            if (isRefreshing) {
                return new Promise<string>((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                })
                    .then((newToken) => {
                        originalRequest.headers.Authorization = `Bearer ${newToken}`;
                        return apiClient(originalRequest);
                    })
                    .catch((err) => Promise.reject(err));
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                const refreshToken = await AsyncStorage.getItem('refresh_token');
                if (!refreshToken) {
                    throw new Error('No refresh token available');
                }

                // Call refresh endpoint with raw axios instance
                const res = await axios.post(`${API_BASE_URL}/auth/refresh`, {
                    refreshToken,
                });

                const newAccessToken = res.data?.accessToken;
                const newRefreshToken = res.data?.refreshToken;

                if (!newAccessToken) {
                    throw new Error('No access token returned from refresh endpoint');
                }

                await AsyncStorage.setItem('token', newAccessToken);
                if (newRefreshToken) {
                    await AsyncStorage.setItem('refresh_token', newRefreshToken);
                }

                apiClient.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;
                originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

                processQueue(null, newAccessToken);
                return apiClient(originalRequest);
            } catch (refreshErr) {
                processQueue(refreshErr, null);
                await AsyncStorage.multiRemove(['token', 'refresh_token', 'user']);
                return Promise.reject(refreshErr);
            } finally {
                isRefreshing = false;
            }
        }

        return Promise.reject(error);
    }
);

export const uploadLeaveAttachment = async (file: any) => {
    const formData = new FormData();
    formData.append('file', {
        uri: file.uri,
        name: file.name,
        type: file.mimeType || 'application/octet-stream',
    } as any);

    const res = await apiClient.post('/leaves/upload-attachment', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.attachmentUrl; // e.g. /uploads/attachments/173053...pdf
};

export const getFileUrl = (path: string | null | undefined): string | null => {
    if (!path) return null;
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('file://')) {
        return path;
    }
    const origin = API_BASE_URL.replace('/api/v1', '');
    return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
};

export default apiClient;