// frontend/src/api/client.ts
import { Platform } from 'react-native';

// On Android emulator, localhost is 10.0.2.2. On physical device or iOS, use machine IP or localhost.
export const BASE_URL = Platform.select({
    android: 'http://10.0.2.2:4000',
    default: 'http://localhost:4000',
});

let authToken: string | null = null;
let activeRole: string = 'Employee';

export const setAuthToken = (token: string | null) => {
    authToken = token;
};

export const setActiveRole = (role: string) => {
    activeRole = role;
};

export const apiFetch = async <T>(
    endpoint: string,
    options: RequestInit = {},
): Promise<{ success: boolean; data?: T; error?: string }> => {
    try {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'x-mock-user-role': activeRole,
            ...(options.headers as Record<string, string>),
        };

        if (authToken) {
            headers['Authorization'] = `Bearer ${authToken}`;
        }

        const res = await fetch(`${BASE_URL}${endpoint}`, {
            ...options,
            headers,
        });

        const json = await res.json();
        if (!res.ok) {
            return {
                success: false,
                error: json.message || `Request failed with status ${res.status}`,
            };
        }

        return {
            success: true,
            data: json.data !== undefined ? json.data : json,
        };
    } catch (err: any) {
        return {
            success: false,
            error: err.message || 'Network error connecting to backend',
        };
    }
};
