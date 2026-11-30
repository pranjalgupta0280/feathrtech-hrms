import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Use local LAN IP so physical phone on same Wi-Fi can connect to laptop's NestJS server
//office
const API_BASE_URL = 'http://192.168.29.58:4000/api/v1';
//pg
// const API_BASE_URL = 'http://10.5.50.44:4000/api/v1';
//home
// const API_BASE_URL = 'http://192.168.31.207:4000/api/v1';

const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

apiClient.interceptors.request.use(async (config) => {
    const token = await AsyncStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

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