import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Text,
    View,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    RefreshControl,
    Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

export const DEV_CREDENTIALS_STORAGE_KEY = 'dev_super_admin_credentials';
export const DEV_AUTOFILL_KEY = 'dev_autofill_email';

export interface SuperAdminItem {
    id: string;
    fullName: string;
    email: string;
    employeeCode: string;
    designation?: string;
    role?: string;
    createdAt?: string;
}

interface CompanyItem {
    id: string;
    name: string;
    email: string;
    contactNumber?: string;
    industry?: string;
    companySize?: string;
    status: 'ACTIVE' | 'SUSPENDED' | 'TRIAL';
    totalMembers: number;
    superAdminCount: number;
    createdAt: string;
    initialSuperAdmin?: SuperAdminItem | null;
    superAdmins?: SuperAdminItem[];
}

interface PlatformMetrics {
    totalCompanies: number;
    activeCompanies: number;
    suspendedCompanies: number;
    totalUsers: number;
    totalSuperAdmins: number;
    newCompaniesCount: number;
}

export default function DevSuperAdminScreen({ navigation }: { navigation: any }) {
    const [activeTab, setActiveTab] = useState<'overview' | 'create'>('overview');
    const [companies, setCompanies] = useState<CompanyItem[]>([]);
    const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Filter & Search
    const [searchQuery, setSearchQuery] = useState('');

    // Create Company Form
    const [compName, setCompName] = useState('');
    const [compEmail, setCompEmail] = useState('');
    const [contactNumber, setContactNumber] = useState('');
    const [industry, setIndustry] = useState('');
    const [companySize, setCompanySize] = useState('10-50');
    const compStatus = 'ACTIVE';

    // Initial Super Admin Form
    const [superAdminName, setSuperAdminName] = useState('');
    const [superAdminEmail, setSuperAdminEmail] = useState('');
    const [superAdminPassword, setSuperAdminPassword] = useState('12345678');
    const [employeeCode, setEmployeeCode] = useState('');
    const [designation, setDesignation] = useState('Founder & CEO');
    const [creating, setCreating] = useState(false);

    // Members Modal
    const [selectedCompany, setSelectedCompany] = useState<CompanyItem | null>(null);
    const [companyUsers, setCompanyUsers] = useState<any[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);

    // Password Change Modal
    const [pwdModalVisible, setPwdModalVisible] = useState(false);
    const [targetSuperAdmin, setTargetSuperAdmin] = useState<SuperAdminItem | null>(null);
    const [newPassword, setNewPassword] = useState('12345678');
    const [savingPassword, setSavingPassword] = useState(false);

    // Load data from Platform Admin APIs
    const loadPlatformData = useCallback(async () => {
        try {
            setLoading(true);
            const [metricsRes, companiesRes] = await Promise.allSettled([
                apiClient.get('/platform/dashboard'),
                apiClient.get('/platform/companies'),
            ]);

            if (metricsRes.status === 'fulfilled' && metricsRes.value?.data) {
                setMetrics(metricsRes.value.data);
            }
            if (companiesRes.status === 'fulfilled' && Array.isArray(companiesRes.value?.data)) {
                setCompanies(companiesRes.value.data);
            }
        } catch (err: any) {
            console.log('Error loading platform data:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadPlatformData();
    }, [loadPlatformData]);

    // Create Company & Initial Super Admin
    const handleCreateCompany = async () => {
        const name = compName.trim();
        const cEmail = compEmail.trim().toLowerCase();
        const aEmail = superAdminEmail.trim().toLowerCase();
        const aName = superAdminName.trim();
        const aPass = superAdminPassword.trim();

        if (!name) {
            Alert.alert('Company Name Required', 'Please enter company name.');
            return;
        }
        if (!aEmail || !aName) {
            Alert.alert('Super Admin Required', 'Please provide initial Super Admin full name and work email.');
            return;
        }

        try {
            setCreating(true);
            const res = await apiClient.post('/platform/companies', {
                name,
                email: cEmail || aEmail,
                contactNumber: contactNumber.trim() || undefined,
                industry: industry.trim() || undefined,
                companySize: companySize.trim() || undefined,
                status: compStatus,
                superAdminFullName: aName,
                superAdminEmail: aEmail,
                superAdminPassword: aPass || '12345678',
                employeeCode: employeeCode.trim() || undefined,
                designation: designation.trim() || 'Founder & CEO',
            });

            // Keep credentials in storage for easy dev recall
            const creds = {
                companyName: name,
                loginId: aEmail,
                email: aEmail,
                password: aPass || '12345678',
                fullName: aName,
                updatedAt: new Date().toISOString(),
            };
            await AsyncStorage.setItem(DEV_CREDENTIALS_STORAGE_KEY, JSON.stringify(creds));
            await AsyncStorage.setItem(DEV_AUTOFILL_KEY, aEmail);

            Alert.alert(
                'Company Onboarded!',
                    `Company: ${name}\nStatus: ${compStatus}\nInitial Super Admin: ${aEmail}\nPassword: ${aPass || '12345678'}\n\nSuper Admin can now sign in and set up their team.`
            );

            // Reset form
            setCompName('');
            setCompEmail('');
            setContactNumber('');
            setIndustry('');
            setSuperAdminName('');
            setSuperAdminEmail('');
            setSuperAdminPassword('12345678');
            setEmployeeCode('');

            // Switch to overview and reload
            await loadPlatformData();
            setActiveTab('overview');
        } catch (err: any) {
            Alert.alert('Creation Failed', err.response?.data?.message || 'Failed to onboard company');
        } finally {
            setCreating(false);
        }
    };

    // Suspend Company
    const handleSuspend = async (company: CompanyItem) => {
        Alert.alert(
            'Suspend Company',
            `Are you sure you want to suspend '${company.name}'? All member access will be disabled until reactivated.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Suspend',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await apiClient.patch(`/platform/companies/${company.id}/suspend`);
                            loadPlatformData();
                        } catch (err: any) {
                            Alert.alert('Error', err.response?.data?.message || 'Failed to suspend company');
                        }
                    },
                },
            ]
        );
    };

    // Activate Company
    const handleActivate = async (company: CompanyItem) => {
        try {
            await apiClient.patch(`/platform/companies/${company.id}/activate`);
            loadPlatformData();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to reactivate company');
        }
    };

    // View Members
    const handleViewMembers = async (company: CompanyItem) => {
        setSelectedCompany(company);
        setModalVisible(true);
        setLoadingUsers(true);
        try {
            const res = await apiClient.get(`/platform/companies/${company.id}/users`);
            setCompanyUsers(Array.isArray(res.data) ? res.data : []);
        } catch (err: any) {
            console.log('Error loading members:', err);
        } finally {
            setLoadingUsers(false);
        }
    };

    // 1-Tap Login as this Super Admin
        const handleLoginAsAdmin = async (email: string, pass: string = '12345678') => {
            try {
                setLoading(true);
                const res = await apiClient.post('/auth/login', { email, password: pass });
                const token = res.data?.accessToken || res.data?.access_token;
                const user = res.data?.user;
                if (token && user) {
                    await AsyncStorage.setItem('token', token);
                    await AsyncStorage.setItem('user', JSON.stringify(user));
                    navigation.replace('MainTabs');
                } else {
                    Alert.alert('Error', 'Unable to retrieve access token');
                }
            } catch (err: any) {
                Alert.alert('Sign-In Failed', err.response?.data?.message || 'Invalid credentials');
            } finally {
                setLoading(false);
            }
        };

        // Change Super Admin Password
        const handleOpenChangePassword = (admin: SuperAdminItem) => {
            setTargetSuperAdmin(admin);
            setNewPassword('12345678');
            setPwdModalVisible(true);
        };

        const handleSavePassword = async () => {
            if (!targetSuperAdmin) return;
            if (!newPassword.trim() || newPassword.trim().length < 6) {
                Alert.alert('Validation Error', 'Password must be at least 6 characters long.');
                return;
            }
            try {
                setSavingPassword(true);
                const res = await apiClient.patch(`/platform/super-admins/${targetSuperAdmin.id}/password`, {
                    newPassword: newPassword.trim(),
                });
                Alert.alert('Password Updated', res.data?.message || 'Password changed successfully.');
                setPwdModalVisible(false);
                setTargetSuperAdmin(null);
                loadPlatformData();
            } catch (err: any) {
                Alert.alert('Error', err.response?.data?.message || 'Failed to update password');
            } finally {
                setSavingPassword(false);
            }
        };

        // Delete Super Admin
        const handleDeleteSuperAdmin = (admin: SuperAdminItem, company: CompanyItem) => {
            Alert.alert(
                'Delete Super Admin',
                `Are you sure you want to permanently delete Super Admin '${admin.fullName}' (${admin.email}) from ${company.name}?\n\nThis will remove their account and all system access.`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: async () => {
                            try {
                                setLoading(true);
                                const res = await apiClient.delete(`/platform/super-admins/${admin.id}`);
                                Alert.alert('Deleted', res.data?.message || 'Super Admin deleted.');
                                loadPlatformData();
                                if (modalVisible && selectedCompany) {
                                    handleViewMembers(selectedCompany);
                                }
                            } catch (err: any) {
                                Alert.alert('Delete Failed', err.response?.data?.message || 'Failed to delete Super Admin');
                            } finally {
                                setLoading(false);
                            }
                        },
                    },
                ]
            );
        };

        // Filtered Companies
        const filteredCompanies = useMemo(() => {
            return companies.filter((c) => {
                const query = searchQuery.trim().toLowerCase();
                if (!query) return true;
                const matchName = c.name.toLowerCase().includes(query);
                const matchEmail = c.email && c.email.toLowerCase().includes(query);
                const matchInitial = c.initialSuperAdmin && c.initialSuperAdmin.email.toLowerCase().includes(query);
                const matchAnyAdmin = c.superAdmins?.some(
                    (sa) => sa.fullName.toLowerCase().includes(query) || sa.email.toLowerCase().includes(query)
                );
                return matchName || matchEmail || matchInitial || matchAnyAdmin;
            });
        }, [companies, searchQuery]);

        const handleLogout = async () => {
            Alert.alert(
                'Logout',
                'Are you sure you want to log out of Platform Admin Console?',
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Logout',
                        style: 'destructive',
                        onPress: async () => {
                            await AsyncStorage.multiRemove(['token', 'user']);
                            navigation.replace('Login');
                        },
                    },
                ]
            );
        };

        return (
            <SafeAreaView className="flex-1" style={{ backgroundColor: colors.background }}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    className="flex-1"
                >
                    {/* Header */}
                    <View className="flex-row items-center justify-between px-[16px] py-[12px] border-b" style={{ borderBottomColor: colors.border, backgroundColor: colors.surface }}>
                        <TouchableOpacity
                            className="py-[6px] px-[8px]"
                            onPress={() => navigation.goBack()}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[16px] font-semibold" style={{ color: colors.primary }}>‹ Back</Text>
                        </TouchableOpacity>
                        <View className="items-center">
                            <Text className="text-[16px] font-bold" style={{ color: colors.textPrimary }}>Platform Admin Console</Text>
                            <Text className="text-[11px]" style={{ color: colors.textSecondary }}>SaaS Owner • Multi-Tenant Control</Text>
                        </View>
                        <View className="flex-row items-center gap-[6px]">
                            <TouchableOpacity
                                className="py-[6px] px-[8px]"
                                onPress={() => {
                                    setRefreshing(true);
                                    loadPlatformData();
                                }}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[20px] font-bold" style={{ color: colors.primary }}>↻</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                className="bg-[#ef4444] px-[10px] py-[6px] rounded-[8px]"
                                onPress={handleLogout}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[#ffffff] text-[12px] font-bold">Logout</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Metrics Stats Ribbon */}
                    <View className="flex-row bg-[#09090b] py-[12px] px-[10px] items-center justify-around">
                        <View className="items-center">
                            <Text className="text-[17px] font-extrabold text-[#ffffff]">{metrics?.totalCompanies ?? companies.length}</Text>
                            <Text className="text-[8px] font-extrabold text-[#a1a1aa] tracking-[0.5px] mt-[2px]">COMPANIES</Text>
                        </View>
                        <View className="w-[1px] h-[20px] bg-[#27272a]" />
                        <View className="items-center">
                            <Text className="text-[17px] font-extrabold text-[#ffffff] text-[#4ade80]">
                                {metrics?.activeCompanies ?? companies.filter((c) => c.status === 'ACTIVE').length}
                            </Text>
                            <Text className="text-[8px] font-extrabold text-[#a1a1aa] tracking-[0.5px] mt-[2px]">ACTIVE</Text>
                        </View>
                        <View className="w-[1px] h-[20px] bg-[#27272a]" />
                        <View className="items-center">
                            <Text className="text-[17px] font-extrabold text-[#ffffff] text-[#f87171]">
                                {metrics?.suspendedCompanies ?? companies.filter((c) => c.status === 'SUSPENDED').length}
                            </Text>
                            <Text className="text-[8px] font-extrabold text-[#a1a1aa] tracking-[0.5px] mt-[2px]">SUSPENDED</Text>
                        </View>
                        <View className="w-[1px] h-[20px] bg-[#27272a]" />
                        <View className="items-center">
                            <Text className="text-[17px] font-extrabold text-[#ffffff]">{metrics?.totalUsers ?? 0}</Text>
                            <Text className="text-[8px] font-extrabold text-[#a1a1aa] tracking-[0.5px] mt-[2px]">USERS</Text>
                        </View>
                        <View className="w-[1px] h-[20px] bg-[#27272a]" />
                        <View className="items-center">
                            <Text className="text-[17px] font-extrabold text-[#ffffff]">{metrics?.totalSuperAdmins ?? 0}</Text>
                            <Text className="text-[8px] font-extrabold text-[#a1a1aa] tracking-[0.5px] mt-[2px]">SUPER ADMINS</Text>
                        </View>
                    </View>

                    {/* Tab Switcher */}
                    <View className="flex-row px-[16px] py-[10px] border-b gap-[10px]" style={{ backgroundColor: colors.surface, borderBottomColor: colors.border }}>
                        <TouchableOpacity
                            className="flex-1 py-[10px] rounded-[10px] items-center border" style={[{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }, (activeTab === 'overview') ? { backgroundColor: colors.primary, borderColor: colors.primary } : undefined]}
                            onPress={() => setActiveTab('overview')}
                            activeOpacity={0.8}
                        >
                            <Text className={`text-[13px] font-semibold ${(activeTab === 'overview') ? "font-bold" : ''}`} style={[{ color: colors.textSecondary }, (activeTab === 'overview') ? { color: colors.primaryText } : undefined]}>
                                🏢 Companies ({companies.length})
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            className="flex-1 py-[10px] rounded-[10px] items-center border" style={[{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }, (activeTab === 'create') ? { backgroundColor: colors.primary, borderColor: colors.primary } : undefined]}
                            onPress={() => setActiveTab('create')}
                            activeOpacity={0.8}
                        >
                            <Text className={`text-[13px] font-semibold ${(activeTab === 'create') ? "font-bold" : ''}`} style={[{ color: colors.textSecondary }, (activeTab === 'create') ? { color: colors.primaryText } : undefined]}>
                                ➕ Create Company
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        contentContainerClassName="p-[16px] pb-[40px]"
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        refreshControl={
                            <RefreshControl refreshing={refreshing} onRefresh={() => {
                                setRefreshing(true);
                                loadPlatformData();
                            }} />
                        }
                    >
                        {/* TAB 1: OVERVIEW & COMPANIES MANAGEMENT */}
                        {activeTab === 'overview' && (
                            <View>
                                {/* Search */}
                                <TextInput
                                    className="border rounded-[12px] px-[14px] py-[10px] text-[13px] mb-[10px]" style={{ backgroundColor: colors.surface, borderColor: colors.border, color: colors.textPrimary }}
                                    placeholder="🔍 Search companies by name or email..."
                                    placeholderTextColor="#a1a1aa"
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                />

                                {loading && !refreshing ? (
                                    <ActivityIndicator size="large" color="#09090b" className="my-[30px]" />
                                ) : filteredCompanies.length === 0 ? (
                                    <View className="rounded-[16px] p-[24px] items-center border mt-[20px]" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                                        <Text className="text-[32px] mb-[8px]">🏢</Text>
                                        <Text className="text-[16px] font-bold mb-[6px]" style={{ color: colors.textPrimary }}>No Companies Found</Text>
                                        <Text className="text-[12px] text-center leading-[17px]" style={{ color: colors.textSecondary }}>
                                            No registered companies match your filter. Use "+ Create Company" to onboard a new organization.
                                        </Text>
                                    </View>
                                ) : (
                                    filteredCompanies.map((company) => {
                                        const isSuspended = company.status === 'SUSPENDED';
                                        const isTrial = company.status === 'TRIAL';
                                        const admin = company.initialSuperAdmin;

                                        return (
                                            <View key={company.id} className={`rounded-[16px] p-[16px] border mb-[14px] ${(isSuspended) ? "opacity-[0.75] border-[#fca5a5] bg-[#fff5f5]" : ''}`} style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                                                <View className="flex-row justify-between items-start mb-[10px]">
                                                    <View className="flex-1">
                                                        <View className="flex-row items-center gap-[6px]">
                                                            <Text className="text-[17px] font-extrabold" style={{ color: colors.textPrimary }}>{company.name}</Text>
                                                            <View className={`px-[7px] py-[2px] rounded-[5px] ${(isSuspended) ? "bg-[#fee2e2]" : ''} ${((!(isSuspended)) && (isTrial)) ? "bg-[#fef3c7]" : ''} ${((!(isSuspended)) && !(isTrial)) ? "bg-[#dcfce7]" : ''}`}>
                                                                <Text className={`text-[9px] font-extrabold ${(isSuspended) ? "text-[#b91c1c]" : ''} ${((!(isSuspended)) && (isTrial)) ? "text-[#92400e]" : ''} ${((!(isSuspended)) && !(isTrial)) ? "text-[#15803d]" : ''}`}>
                                                                    {company.status}
                                                                </Text>
                                                            </View>
                                                        </View>
                                                        <Text className="text-[12px] mt-[2px]" style={{ color: colors.textSecondary }}>
                                                            {company.email || 'No contact email'} • {company.industry || 'General Industry'}
                                                        </Text>
                                                    </View>
                                                </View>

                                                {/* Tenant Metrics Pill Row */}
                                                <View className="flex-row gap-[8px] my-[10px]">
                                                    <View className="flex-1 rounded-[8px] py-[6px] px-[8px] items-center border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                                                        <Text className="text-[13px] font-extrabold" style={{ color: colors.textPrimary }}>{company.totalMembers}</Text>
                                                        <Text className="text-[9px] mt-[1px]" style={{ color: colors.textMuted }}>Members</Text>
                                                    </View>
                                                    <View className="flex-1 rounded-[8px] py-[6px] px-[8px] items-center border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                                                        <Text className="text-[13px] font-extrabold" style={{ color: colors.textPrimary }}>{company.superAdminCount}</Text>
                                                        <Text className="text-[9px] mt-[1px]" style={{ color: colors.textMuted }}>Super Admins</Text>
                                                    </View>
                                                    <View className="flex-1 rounded-[8px] py-[6px] px-[8px] items-center border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                                                        <Text className="text-[13px] font-extrabold" style={{ color: colors.textPrimary }}>
                                                            {company.createdAt ? new Date(company.createdAt).toLocaleDateString() : 'N/A'}
                                                        </Text>
                                                        <Text className="text-[9px] mt-[1px]" style={{ color: colors.textMuted }}>Onboarded</Text>
                                                    </View>
                                                </View>

                                                {/* Current Super Admins of Company */}
                                                {(() => {
                                                    const adminList: SuperAdminItem[] = (company.superAdmins && company.superAdmins.length > 0)
                                                        ? company.superAdmins
                                                        : (admin ? [admin] : []);

                                                    return (
                                                        <View className="mt-[8px] mb-[6px]">
                                                            <View className="mb-[6px]">
                                                                <Text className="text-[11px] font-extrabold text-[#334155] tracking-[0.5px]">
                                                                    👑 CURRENT SUPER ADMINS ({adminList.length})
                                                                </Text>
                                                            </View>

                                                            {adminList.length === 0 ? (
                                                                <View className="p-[10px] bg-[#fffbeb] rounded-[8px] border border-[#fef3c7] mb-[6px]">
                                                                    <Text className="text-[11px] text-[#92400e] font-semibold">⚠️ No active Super Admin found for this company.</Text>
                                                                </View>
                                                            ) : (
                                                                adminList.map((sa, sIdx) => (
                                                                    <View key={sa.id || sIdx} className="rounded-[10px] p-[10px] border mt-[4px] mb-[10px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                                                                        <View className="flex-row justify-between mb-[4px]">
                                                                            <Text className="text-[9px] font-extrabold text-[#b45309] tracking-[0.5px]">
                                                                                {sIdx === 0 ? 'FOUNDING SUPER ADMIN' : 'SUPER ADMIN'}
                                                                            </Text>
                                                                            <Text className="text-[10px] font-bold" style={{ color: colors.textMuted }}>{sa.employeeCode || `SA-0${sIdx + 1}`}</Text>
                                                                        </View>
                                                                        <Text className="text-[14px] font-bold" style={{ color: colors.textPrimary }}>{sa.fullName}</Text>
                                                                        <Text className="text-[12px] mt-[1px]" style={{ color: colors.primary }}>Login ID: {sa.email}</Text>
                                                                        {sa.designation ? <Text className="text-[11px] mt-[1px]" style={{ color: colors.textSecondary }}>{sa.designation}</Text> : null}

                                                                        <View className="flex-row gap-[6px] mt-[8px] flex-wrap">
                                                                            <TouchableOpacity
                                                                                className="flex-1 min-w-[70px] py-[6px] rounded-[6px] items-center" style={{ backgroundColor: colors.primary }}
                                                                                onPress={() => handleLoginAsAdmin(sa.email)}
                                                                                activeOpacity={0.8}
                                                                            >
                                                                                <Text className="text-[11px] font-bold" style={{ color: colors.primaryText }}>⚡ Login</Text>
                                                                            </TouchableOpacity>

                                                                            <TouchableOpacity
                                                                                className="flex-1 min-w-[75px] bg-[#eff6ff] border border-[#bfdbfe] py-[6px] rounded-[6px] items-center"
                                                                                onPress={() => handleOpenChangePassword(sa)}
                                                                                activeOpacity={0.8}
                                                                            >
                                                                                <Text className="text-[11px] font-bold text-[#1d4ed8]">🔑 Password</Text>
                                                                            </TouchableOpacity>

                                                                            <TouchableOpacity
                                                                                className="flex-1 min-w-[65px] bg-[#fef2f2] border border-[#fecaca] py-[6px] rounded-[6px] items-center"
                                                                                onPress={() => handleDeleteSuperAdmin(sa, company)}
                                                                                activeOpacity={0.8}
                                                                            >
                                                                                <Text className="text-[11px] font-bold text-[#dc2626]">🗑️ Delete</Text>
                                                                            </TouchableOpacity>

                                                                            <TouchableOpacity
                                                                                className="flex-1 min-w-[65px] border py-[6px] rounded-[6px] items-center" style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                                                                                onPress={() => {
                                                                                    AsyncStorage.setItem(DEV_AUTOFILL_KEY, sa.email);
                                                                                    navigation.navigate('Login', { prefillEmail: sa.email, prefillPassword: '12345678' });
                                                                                }}
                                                                                activeOpacity={0.8}
                                                                            >
                                                                                <Text className="text-[11px] font-semibold" style={{ color: colors.textPrimary }}>Pre-fill</Text>
                                                                            </TouchableOpacity>
                                                                        </View>
                                                                    </View>
                                                                ))
                                                            )}
                                                        </View>
                                                    );
                                                })()}

                                                {/* Company Lifecycle Actions */}
                                                <View className="flex-row gap-[8px] mt-[2px]">
                                                    <TouchableOpacity
                                                        className="flex-1 border py-[8px] rounded-[8px] items-center" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                                                        onPress={() => handleViewMembers(company)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text className="text-[12px] font-semibold" style={{ color: colors.textPrimary }}>👥 View Members ({company.totalMembers})</Text>
                                                    </TouchableOpacity>

                                                    {isSuspended ? (
                                                        <TouchableOpacity
                                                            className="px-[12px] py-[8px] rounded-[8px] bg-[#dcfce7] items-center"
                                                            onPress={() => handleActivate(company)}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text className="text-[12px] font-bold text-[#15803d]">Reactivate</Text>
                                                        </TouchableOpacity>
                                                    ) : (
                                                        <TouchableOpacity
                                                            className="px-[12px] py-[8px] rounded-[8px] bg-[#fee2e2] items-center"
                                                            onPress={() => handleSuspend(company)}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text className="text-[12px] font-bold text-[#b91c1c]">Suspend</Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            </View>
                                        );
                                    })
                                )}
                            </View>
                        )
                        }

                        {/* TAB 2: CREATE COMPANY FLOW */}
                        {activeTab === 'create' && (
                            <View className="rounded-[16px] p-[18px] border" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                                <View className="flex-row gap-[8px] mb-[10px]">
                                    <View className="bg-[#fef3c7] px-[8px] py-[3px] rounded-[6px]">
                                        <Text className="text-[9px] font-extrabold text-[#92400e]">PLATFORM ADMIN</Text>
                                    </View>
                                    <View className="bg-[#dbeafe] px-[8px] py-[3px] rounded-[6px]">
                                        <Text className="text-[9px] font-extrabold text-[#1e40af]">NEW TENANT</Text>
                                    </View>
                                </View>

                                <Text className="text-[18px] font-extrabold mb-[4px]" style={{ color: colors.textPrimary }}>Onboard Client Company</Text>
                                <Text className="text-[12px] leading-[17px] mb-[14px]" style={{ color: colors.textSecondary }}>
                                    This transaction creates the company record and its single initial Super Admin (CEO/Founder). The Super Admin will then configure the rest of their company.
                                </Text>

                                {/* Section 1: Company Details */}
                                <Text className="text-[11px] font-extrabold tracking-[0.6px] mb-[10px]" style={{ color: colors.textSecondary }}>1. COMPANY DETAILS</Text>

                                <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>COMPANY NAME *</Text>
                                <TextInput
                                    className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                    placeholder="e.g. Acme Corporation"
                                    placeholderTextColor="#a1a1aa"
                                    value={compName}
                                    onChangeText={setCompName}
                                />

                                <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>COMPANY EMAIL</Text>
                                <TextInput
                                    className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                    placeholder="e.g. contact@acme.com"
                                    placeholderTextColor="#a1a1aa"
                                    value={compEmail}
                                    onChangeText={setCompEmail}
                                    autoCapitalize="none"
                                    keyboardType="email-address"
                                />

                                <View className="flex-row gap-[10px]">
                                    <View className="flex-1">
                                        <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>INDUSTRY</Text>
                                        <TextInput
                                            className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                            placeholder="e.g. Technology"
                                            placeholderTextColor="#a1a1aa"
                                            value={industry}
                                            onChangeText={setIndustry}
                                        />
                                    </View>
                                    <View className="flex-1">
                                        <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>SIZE</Text>
                                        <TextInput
                                            className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                            placeholder="e.g. 10-50"
                                            placeholderTextColor="#a1a1aa"
                                            value={companySize}
                                            onChangeText={setCompanySize}
                                        />
                                    </View>
                                </View>

                                {/* Section 2: Initial Super Admin */}
                                <Text className="text-[11px] font-extrabold tracking-[0.6px] mb-[10px] mt-[18px]" style={{ color: colors.textSecondary }}>2. INITIAL SUPER ADMIN (FOUNDER / CEO)</Text>

                                <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>FULL NAME *</Text>
                                <TextInput
                                    className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                    placeholder="e.g. Jane Doe (CEO)"
                                    placeholderTextColor="#a1a1aa"
                                    value={superAdminName}
                                    onChangeText={setSuperAdminName}
                                />

                                <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>WORK EMAIL / LOGIN ID *</Text>
                                <TextInput
                                    className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                    placeholder="e.g. ceo@acme.com"
                                    placeholderTextColor="#a1a1aa"
                                    value={superAdminEmail}
                                    onChangeText={setSuperAdminEmail}
                                    autoCapitalize="none"
                                    keyboardType="email-address"
                                />

                                <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>INITIAL PASSWORD *</Text>
                                <TextInput
                                    className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                    placeholder="e.g. 12345678"
                                    placeholderTextColor="#a1a1aa"
                                    value={superAdminPassword}
                                    onChangeText={setSuperAdminPassword}
                                    autoCapitalize="none"
                                />

                                <View className="flex-row gap-[10px]">
                                    <View className="flex-1">
                                        <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>EMPLOYEE CODE</Text>
                                        <TextInput
                                            className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                            placeholder="e.g. ACME-SA-01"
                                            placeholderTextColor="#a1a1aa"
                                            value={employeeCode}
                                            onChangeText={setEmployeeCode}
                                            autoCapitalize="characters"
                                        />
                                    </View>
                                    <View className="flex-1">
                                        <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>DESIGNATION</Text>
                                        <TextInput
                                            className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                            placeholder="Founder & CEO"
                                            placeholderTextColor="#a1a1aa"
                                            value={designation}
                                            onChangeText={setDesignation}
                                        />
                                    </View>
                                </View>

                                <TouchableOpacity
                                    className="py-[14px] rounded-[12px] items-center mt-[10px]" style={{ backgroundColor: colors.primary }}
                                    onPress={handleCreateCompany}
                                    disabled={creating}
                                    activeOpacity={0.8}
                                >
                                    {creating ? (
                                        <ActivityIndicator color="#ffffff" />
                                    ) : (
                                        <Text className="text-[14px] font-bold" style={{ color: colors.primaryText }}>🚀 Onboard Company & Create First Account</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        )}

                        {/* Developer Master Credentials Footer */}
                        <View className="bg-[#f4f4f5] rounded-[12px] p-[12px] mt-[20px] items-center">
                            <Text className="text-[9px] font-extrabold text-[#71717a] tracking-[0.6px] mb-[2px]">PLATFORM ADMIN CREDENTIALS</Text>
                            <Text className="text-[12px] text-[#52525b]">
                                Login ID: <Text className="font-bold text-[#18181b]">dev@gmail.com</Text> • Pass: <Text className="font-bold text-[#18181b]">12345678</Text>
                            </Text>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>

                {/* Members Modal */}
                <Modal
                    visible={modalVisible}
                    animationType="slide"
                    transparent={true}
                    onRequestClose={() => setModalVisible(false)}
                >
                    <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-end">
                        <View className="rounded-tl-[20px] rounded-tr-[20px] p-[20px] max-h-[80%]" style={{ backgroundColor: colors.surface }}>
                            <View className="flex-row justify-between items-center mb-[14px] border-b pb-[10px]" style={{ borderBottomColor: colors.border }}>
                                <View>
                                    <Text className="text-[17px] font-extrabold" style={{ color: colors.textPrimary }}>{selectedCompany?.name} Members</Text>
                                    <Text className="text-[12px] mt-[2px]" style={{ color: colors.textSecondary }}>{selectedCompany?.email || 'Tenant Directory'}</Text>
                                </View>
                                <TouchableOpacity className="p-[6px]" onPress={() => setModalVisible(false)}>
                                    <Text className="text-[18px] font-bold" style={{ color: colors.textSecondary }}>✕</Text>
                                </TouchableOpacity>
                            </View>

                            {loadingUsers ? (
                                <ActivityIndicator size="large" color="#09090b" className="my-[30px]" />
                            ) : companyUsers.length === 0 ? (
                                <Text className="text-[13px] text-center my-[20px]" style={{ color: colors.textSecondary }}>No members found in this company.</Text>
                            ) : (
                                <ScrollView className="max-h-[400px]">
                                    {companyUsers.map((u) => {
                                        const isSuper = u.role === 'Super Admin' || u.role === 'SUPER_ADMIN' || u.roles?.some((r: any) => r.name === 'Super Admin');
                                        return (
                                            <View key={u.id} className="flex-row justify-between items-center py-[10px] border-b" style={{ borderBottomColor: colors.border }}>
                                                <View className="flex-1">
                                                    <Text className="text-[14px] font-bold" style={{ color: colors.textPrimary }}>{u.fullName}</Text>
                                                    <Text className="text-[12px] mt-[1px]" style={{ color: colors.primary }}>{u.email}</Text>
                                                    <Text className="text-[11px] mt-[1px]" style={{ color: colors.textMuted }}>{u.designation || 'Staff'} • {u.department || 'General'}</Text>

                                                    {isSuper && selectedCompany && (
                                                        <View className="flex-row gap-[6px] mt-[6px]">
                                                            <TouchableOpacity
                                                                className="bg-[#eff6ff] border border-[#bfdbfe] py-[3px] px-[7px] rounded-[5px]"
                                                                onPress={() => handleOpenChangePassword({
                                                                    id: u.id,
                                                                    fullName: u.fullName,
                                                                    email: u.email,
                                                                    employeeCode: u.employeeCode,
                                                                    designation: u.designation,
                                                                    role: u.role,
                                                                })}
                                                                activeOpacity={0.7}
                                                            >
                                                                <Text className="text-[10px] font-bold text-[#1d4ed8]">🔑 Password</Text>
                                                            </TouchableOpacity>
                                                            <TouchableOpacity
                                                                className="bg-[#fef2f2] border border-[#fecaca] py-[3px] px-[7px] rounded-[5px]"
                                                                onPress={() => handleDeleteSuperAdmin({
                                                                    id: u.id,
                                                                    fullName: u.fullName,
                                                                    email: u.email,
                                                                    employeeCode: u.employeeCode,
                                                                    designation: u.designation,
                                                                    role: u.role,
                                                                }, selectedCompany)}
                                                                activeOpacity={0.7}
                                                            >
                                                                <Text className="text-[10px] font-bold text-[#dc2626]">🗑️ Delete</Text>
                                                            </TouchableOpacity>
                                                        </View>
                                                    )}
                                                </View>
                                                <View className={`px-[8px] py-[4px] rounded-[6px] ${(isSuper) ? "bg-[#fee2e2]" : ''}`} style={{ backgroundColor: colors.surfaceSubtle }}>
                                                    <Text className={`text-[10px] font-bold ${(isSuper) ? "text-[#991b1b]" : ''}`} style={{ color: colors.textSecondary }}>
                                                        {u.role}
                                                    </Text>
                                                </View>
                                            </View>
                                        );
                                    })}
                                </ScrollView>
                            )}
                        </View>
                    </View>
                </Modal>

                {/* Change Super Admin Password Modal */}
                <Modal
                    visible={pwdModalVisible}
                    animationType="fade"
                    transparent={true}
                    onRequestClose={() => setPwdModalVisible(false)}
                >
                    <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-end">
                        <View className="rounded-[16px] w-[90%] max-w-[400px] overflow-hidden border" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                            <View className="flex-row justify-between items-center mb-[14px] border-b pb-[10px]" style={{ borderBottomColor: colors.border }}>
                                <View className="flex-1">
                                    <Text className="text-[17px] font-extrabold" style={{ color: colors.textPrimary }}>Change Super Admin Password</Text>
                                    <Text className="text-[12px] mt-[2px]" style={{ color: colors.textSecondary }}>{targetSuperAdmin?.fullName} ({targetSuperAdmin?.email})</Text>
                                </View>
                                <TouchableOpacity className="p-[6px]" onPress={() => setPwdModalVisible(false)}>
                                    <Text className="text-[18px] font-bold" style={{ color: colors.textSecondary }}>✕</Text>
                                </TouchableOpacity>
                            </View>

                            <View className="p-[18px]">
                                <Text className="text-[10px] font-extrabold mb-[5px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>ENTER NEW PASSWORD *</Text>
                                <TextInput
                                    className="border rounded-[10px] px-[12px] py-[9px] text-[13px] mb-[12px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                    placeholder="Minimum 6 characters (e.g. 12345678)"
                                    placeholderTextColor="#a1a1aa"
                                    value={newPassword}
                                    onChangeText={setNewPassword}
                                    autoCapitalize="none"
                                />
                                <Text className="text-[11px] text-[#64748b] mb-[14px]" style={{ marginTop: -6 }}>
                                    💡 Set a memorable password like "12345678" for instant dev/demo sign-in.
                                </Text>

                                <View className="flex-row gap-[10px] justify-end mt-[8px]">
                                    <TouchableOpacity
                                        className="py-[8px] px-[16px] rounded-[8px] bg-[#f4f4f5]"
                                        onPress={() => setPwdModalVisible(false)}
                                        activeOpacity={0.8}
                                    >
                                        <Text className="text-[12px] font-semibold text-[#52525b]">Cancel</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        className="py-[8px] px-[16px] rounded-[8px] bg-[#09090b]"
                                        onPress={handleSavePassword}
                                        disabled={savingPassword}
                                        activeOpacity={0.8}
                                    >
                                        {savingPassword ? (
                                            <ActivityIndicator color="#ffffff" size="small" />
                                        ) : (
                                            <Text className="text-[12px] font-bold text-[#ffffff]">Save Password</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </View>
                </Modal>
            </SafeAreaView>
        );
    }

