import React, { useState, useEffect } from 'react';
import {
    StyleSheet,
    Text,
    View,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

export default function LoginScreen({ navigation, route }: { navigation: any; route?: any }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('password123');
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
                await AsyncStorage.setItem('user', JSON.stringify(user));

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

    const quickFillAndLogin = (personaEmail: string, personaPassword?: string) => {
        setEmail(personaEmail);
        if (personaPassword) {
            setPassword(personaPassword);
            handleLogin(personaEmail, personaPassword);
        } else {
            handleLogin(personaEmail);
        }
    };

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
            <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                <View style={styles.card}>
                    <View style={styles.brandBox}>
                        <View style={styles.logoBadge}>
                            <Text style={styles.logoText}>F</Text>
                        </View>
                        <Text style={styles.title}>FeathrTech PMS</Text>
                        <Text style={styles.subtitle}>HRMS, Leaves & Workflow Platform</Text>
                    </View>

                    {error ? <Text style={styles.error}>{error}</Text> : null}

                    <Text style={styles.fieldLabel}>CORPORATE EMAIL</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="e.g. employee.01@feathrtech.internal"
                        placeholderTextColor="#a1a1aa"
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        keyboardType="email-address"
                    />

                    <Text style={styles.fieldLabel}>PASSWORD</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="••••••••"
                        placeholderTextColor="#a1a1aa"
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                    />

                    <TouchableOpacity style={styles.button} onPress={() => handleLogin()} disabled={loading} activeOpacity={0.8}>
                        {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Sign In</Text>}
                    </TouchableOpacity>

                    {/* 1-Tap Quick Select to test all dashboards */}
                    <View style={styles.divider} />
                    <Text style={styles.quickTitle}>Quick Demo Sign-In</Text>

                    <View style={styles.personaGrid}>
                        <TouchableOpacity
                            style={styles.personaChip}
                            onPress={() => quickFillAndLogin('employee.01@feathrtech.internal')}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.personaTitle}>Aarav Sharma</Text>
                            <Text style={styles.personaRole}>Employee • Senior Engineer</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.personaChip}
                            onPress={() => quickFillAndLogin('manager.01@feathrtech.internal')}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.personaTitle}>Priya Kapoor</Text>
                            <Text style={styles.personaRole}>Reporting Manager • Approver</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.personaChip}
                            onPress={() => quickFillAndLogin('hr.admin.01@feathrtech.internal')}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.personaTitle}>Vikram Malhotra</Text>
                            <Text style={styles.personaRole}>HR Administrator</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.personaChip}
                            onPress={() => quickFillAndLogin('super.admin@feathrtech.internal')}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.personaTitle}>Ananya Iyer</Text>
                            <Text style={styles.personaRole}>Super Admin • Executive</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scroll: {
        flexGrow: 1,
        justifyContent: 'center',
        padding: 24,
    },
    card: {
        backgroundColor: colors.surface,
        padding: 24,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    brandBox: {
        alignItems: 'center',
        marginBottom: 24,
    },
    logoBadge: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    logoText: {
        fontSize: 22,
        fontWeight: '800',
        color: '#ffffff',
    },
    title: {
        fontSize: 24,
        fontWeight: '800',
        color: colors.textPrimary,
        letterSpacing: -0.5,
    },
    subtitle: {
        fontSize: 13,
        color: colors.textSecondary,
        marginTop: 4,
    },
    fieldLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textSecondary,
        marginBottom: 6,
        letterSpacing: 0.5,
    },
    input: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        color: colors.textPrimary,
        marginBottom: 16,
        fontSize: 14,
    },
    button: {
        backgroundColor: colors.primary,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 4,
    },
    buttonText: {
        color: colors.primaryText,
        fontWeight: '700',
        fontSize: 15,
    },
    error: {
        color: '#b91c1c',
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fca5a5',
        borderRadius: 8,
        padding: 10,
        marginBottom: 16,
        textAlign: 'center',
        fontSize: 12,
    },
    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginVertical: 20,
    },
    quickTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
        marginBottom: 12,
        textAlign: 'center',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
    },
    personaGrid: {
        gap: 8,
    },
    personaChip: {
        backgroundColor: colors.surfaceSubtle,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    personaTitle: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '700',
    },
    personaRole: {
        color: colors.textMuted,
        fontSize: 11,
    },
});
