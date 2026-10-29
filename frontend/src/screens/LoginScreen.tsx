import React, { useState } from 'react';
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
import apiClient from '../api/client';

export default function LoginScreen({ navigation }: { navigation: any }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('password123');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleLogin = async (overrideEmail?: string) => {
        const targetEmail = overrideEmail || email;
        if (!targetEmail || !password) {
            setError('Please enter both email and password');
            return;
        }

        try {
            setLoading(true);
            setError('');
            console.log(`Attempting login for: ${targetEmail}`);

            const response = await apiClient.post('/auth/login', { email: targetEmail, password });
            console.log("Login Response Data:", response.data);

            // Support both camelCase and snake_case token properties from backend
            const token = response.data?.accessToken || response.data?.access_token;
            const user = response.data?.user;

            if (token && user) {
                await AsyncStorage.setItem('token', token);
                await AsyncStorage.setItem('user', JSON.stringify(user));

                const role = user.role;
                if (['HR Admin', 'Super Admin', 'Management'].includes(role)) {
                    navigation.replace('AdminDashboard');
                } else if (role === 'Reporting Manager' || role === 'Project Manager') {
                    navigation.replace('ManagerDashboard');
                } else {
                    navigation.replace('EmployeeDashboard');
                }
            } else {
                setError('Login failed: Token or user profile missing in response');
            }
        } catch (err: any) {
            console.log("Full Login Error:", err);

            // Explicitly check if the server is unreachable (Network Error / CORS / Port mismatch)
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

    const quickFillAndLogin = (personaEmail: string) => {
        setEmail(personaEmail);
        handleLogin(personaEmail);
    };

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.card}>
                    <Text style={styles.title}>FeathrTech PMS</Text>
                    <Text style={styles.subtitle}>HRMS, Leaves & Approvals</Text>

                    {error ? <Text style={styles.error}>{error}</Text> : null}

                    <Text style={styles.fieldLabel}>CORPORATE EMAIL</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="e.g. employee.01@feathrtech.internal"
                        placeholderTextColor="#64748b"
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        keyboardType="email-address"
                    />

                    <Text style={styles.fieldLabel}>PASSWORD</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Password"
                        placeholderTextColor="#64748b"
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                    />

                    <TouchableOpacity style={styles.button} onPress={() => handleLogin()} disabled={loading}>
                        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Sign In</Text>}
                    </TouchableOpacity>

                    {/* 1-Tap Quick Select to test all dashboards */}
                    <View style={styles.divider} />
                    <Text style={styles.quickTitle}>⚡ 1-Tap API Test Personas</Text>

                    <View style={styles.personaGrid}>
                        <TouchableOpacity
                            style={[styles.personaChip, { borderColor: '#38bdf8' }]}
                            onPress={() => quickFillAndLogin('employee.01@feathrtech.internal')}
                        >
                            <Text style={styles.personaText}>👤 Employee (Test 1)</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.personaChip, { borderColor: '#c084fc' }]}
                            onPress={() => quickFillAndLogin('manager.01@feathrtech.internal')}
                        >
                            <Text style={styles.personaText}>👔 Manager (Approver)</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.personaChip, { borderColor: '#818cf8' }]}
                            onPress={() => quickFillAndLogin('hr.admin.01@feathrtech.internal')}
                        >
                            <Text style={styles.personaText}>🛡️ HR Admin</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.personaChip, { borderColor: '#f43f5e' }]}
                            onPress={() => quickFillAndLogin('super.admin@feathrtech.internal')}
                        >
                            <Text style={styles.personaText}>👑 Super Admin</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0f172a' },
    scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
    card: { backgroundColor: '#1e293b', padding: 22, borderRadius: 18, borderWidth: 1, borderColor: '#334155' },
    title: { fontSize: 26, fontWeight: 'bold', color: '#fff', textAlign: 'center' },
    subtitle: { fontSize: 13, color: '#94a3b8', textAlign: 'center', marginBottom: 20, marginTop: 4 },
    fieldLabel: { fontSize: 10, fontWeight: '700', color: '#94a3b8', marginBottom: 4, letterSpacing: 0.5 },
    input: { backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#334155', borderRadius: 10, padding: 12, color: '#fff', marginBottom: 12, fontSize: 14 },
    button: { backgroundColor: '#4f46e5', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 4 },
    buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
    error: { color: '#f87171', marginBottom: 12, textAlign: 'center', fontSize: 13 },
    divider: { height: 1, backgroundColor: '#334155', marginVertical: 18 },
    quickTitle: { fontSize: 12, fontWeight: 'bold', color: '#cbd5e1', marginBottom: 10, textAlign: 'center' },
    personaGrid: { gap: 8 },
    personaChip: { backgroundColor: '#0f172a', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, alignItems: 'center' },
    personaText: { color: '#f1f5f9', fontSize: 13, fontWeight: '600' },
});