import React, { useState, useEffect } from 'react';
import {
    Text,
    View,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
} from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import { registerForPushNotificationsAsync } from '../../utils/notifications';

export default function LoginScreen({ navigation, route }: { navigation: any; route?: any }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('12345678');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [savedDevCreds, setSavedDevCreds] = useState<any>(null);

    useEffect(() => {
        if (route?.params?.prefillEmail) {
            setEmail(route.params.prefillEmail);
            if (route?.params?.prefillPassword) {
                setPassword(route.params.prefillPassword);
            }
        } else {
            AsyncStorage.getItem('dev_super_admin_credentials').then((raw) => {
                if (raw) {
                    try {
                        const parsed = JSON.parse(raw);
                        setSavedDevCreds(parsed);
                    } catch { }
                }
            });
        }
    }, [route?.params]);

    const handleLogin = async (overrideEmail?: string, overridePassword?: string) => {
        const targetEmail = (overrideEmail || email).trim();
        const targetPassword = overridePassword || password;
        if (!targetEmail || !targetPassword) {
            setError('Please enter both email and password');
            return;
        }

        try {
            setLoading(true);
            setError('');
            console.log(`Attempting login for: ${targetEmail}`);

            const response = await apiClient.post('/auth/login', { email: targetEmail, password: targetPassword });
            console.log("Login Response Data:", response.data);

            const token = response.data?.accessToken || response.data?.access_token;
            const refreshToken = response.data?.refreshToken || response.data?.refresh_token;
            const user = response.data?.user;

            const cleanEmail = targetEmail.toLowerCase();
            const isPlatformAdmin =
                cleanEmail === 'dev@gmail.com' ||
                cleanEmail === 'dev@mail.com' ||
                response.data?.isPlatformAdmin === true ||
                user?.isPlatformAdmin === true ||
                user?.role === 'Platform Admin';

            if (token && user) {
                await AsyncStorage.setItem('token', token);
                if (refreshToken) {
                    await AsyncStorage.setItem('refresh_token', refreshToken);
                }
                await AsyncStorage.setItem('user', JSON.stringify(user));
                registerForPushNotificationsAsync().catch(() => {});

                if (isPlatformAdmin) {
                    navigation.replace('DevSuperAdmin');
                } else {
                    navigation.replace('MainTabs');
                }
            } else {
                setError('Login failed: Token or user profile missing in response');
            }
        } catch (err: any) {
            console.log("Full Login Error:", err);

            if (err.message === 'Network Error' || !err.response) {
                setError(`Network Error: Cannot reach server at ${apiClient.defaults.baseURL}. Ensure phone and PC are on the same Wi-Fi.`);
            } else {
                const raw = err.response?.data?.message;
                const msg = Array.isArray(raw) ? raw.join(', ') : (raw || err.message || 'Invalid email or password');
                setError(msg);
            }
        } finally {
            setLoading(false);
        }
    };

        const quickFillAndLogin = (personaEmail: string, personaPassword = '12345678') => {
            setEmail(personaEmail);
            setPassword(personaPassword);
            handleLogin(personaEmail, personaPassword);
        };

        return (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1" style={{ backgroundColor: colors.background }}>
                <ScrollView contentContainerClassName="grow justify-center p-[24px]" showsVerticalScrollIndicator={false}>
                    <View className="p-[24px] rounded-[20px] border" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                        <View className="items-center mb-[24px]">
                            <View className="w-[44px] h-[44px] rounded-[12px] items-center justify-center mb-[12px]" style={{ backgroundColor: colors.primary }}>
                                <Text className="text-[22px] font-extrabold text-[#ffffff]">F</Text>
                            </View>
                            <Text className="text-[24px] font-extrabold" style={{ color: colors.textPrimary, letterSpacing: -0.5 }}>FeathrTech HRMS</Text>
                            <Text className="text-[13px] mt-[4px]" style={{ color: colors.textSecondary }}>HRMS, Leaves & Workflow Platform</Text>
                        </View>

                        {error ? <Text className="text-[#b91c1c] bg-[#fef2f2] border border-[#fca5a5] rounded-[8px] p-[10px] mb-[16px] text-center text-[12px]">{error}</Text> : null}

                        <Text className="text-[11px] font-bold mb-[6px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>CORPORATE EMAIL</Text>
                        <TextInput
                            className="border rounded-[12px] px-[14px] py-[12px] mb-[16px] text-[14px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                            placeholder="e.g. emp.01@feathrtech.com"
                            placeholderTextColor="#a1a1aa"
                            value={email}
                            onChangeText={setEmail}
                            autoCapitalize="none"
                            keyboardType="email-address"
                        />

                        <Text className="text-[11px] font-bold mb-[6px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>PASSWORD</Text>
                        <View className="flex-row items-center border rounded-[12px] px-[14px] mb-[16px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                            <TextInput
                                className="flex-1 py-[12px] text-[14px]" style={{ color: colors.textPrimary }}
                                placeholder="••••••••"
                                placeholderTextColor="#a1a1aa"
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry={!showPassword}
                                autoCapitalize="none"
                            />
                            <TouchableOpacity
                                onPress={() => setShowPassword(!showPassword)}
                                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                                activeOpacity={0.7}
                            >
                                {showPassword ? (
                                    <EyeOff size={18} color={colors.textSecondary} />
                                ) : (
                                    <Eye size={18} color={colors.textSecondary} />
                                )}
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity className="py-[14px] rounded-[12px] items-center mt-[4px]" style={{ backgroundColor: colors.primary }} onPress={() => handleLogin()} disabled={loading} activeOpacity={0.8}>
                            {loading ? <ActivityIndicator color="#ffffff" /> : <Text className="font-bold text-[15px]" style={{ color: colors.primaryText }}>Sign In</Text>}
                        </TouchableOpacity>

                        {/* 1-Tap Quick Select to test all dashboards */}
                        <View className="h-[1px] my-[20px]" style={{ backgroundColor: colors.border }} />
                        <Text className="text-[12px] font-bold mb-[12px] text-center tracking-[0.5px] uppercase" style={{ color: colors.textSecondary }}>Quick Demo Sign-In</Text>

                        <View className="gap-[8px]">
                            <TouchableOpacity
                                className="py-[10px] px-[14px] rounded-[10px] border flex-row justify-between items-center" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                                onPress={() => quickFillAndLogin('emp.01@feathrtech.com', '12345678')}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>Aarav Mehta</Text>
                                <Text className="text-[11px]" style={{ color: colors.textMuted }}>Employee • Senior Engineer</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="py-[10px] px-[14px] rounded-[10px] border flex-row justify-between items-center" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                                onPress={() => quickFillAndLogin('manager.01@feathrtech.com', '12345678')}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>Priya Kapoor</Text>
                                <Text className="text-[11px]" style={{ color: colors.textMuted }}>Reporting Manager • Approver</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="py-[10px] px-[14px] rounded-[10px] border flex-row justify-between items-center" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                                onPress={() => quickFillAndLogin('hr.admin.01@feathrtech.com', '12345678')}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>Vikram Malhotra</Text>
                                <Text className="text-[11px]" style={{ color: colors.textMuted }}>HR Administrator</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="py-[10px] px-[14px] rounded-[10px] border flex-row justify-between items-center" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                                onPress={() => quickFillAndLogin('super.admin@feathrtech.com', '12345678')}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>Vikram Rathore</Text>
                                <Text className="text-[11px]" style={{ color: colors.textMuted }}>Super Admin • Executive</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        );
    }


