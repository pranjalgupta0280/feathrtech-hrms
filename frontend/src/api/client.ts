import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Use local LAN IP so physical phone on same Wi-Fi can connect to laptop's NestJS server
const API_BASE_URL = 'http://192.168.29.61:4000/api/v1';
// const API_BASE_URL = 'http://10.5.48.10:4000/api/v1';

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

export default apiClient;