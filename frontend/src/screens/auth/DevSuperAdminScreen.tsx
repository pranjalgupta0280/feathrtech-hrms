import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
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
    const [superAdminPassword, setSuperAdminPassword] = useState('password123');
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
    const [newPassword, setNewPassword] = useState('password123');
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
                superAdminPassword: aPass || 'password123',
                employeeCode: employeeCode.trim() || undefined,
                designation: designation.trim() || 'Founder & CEO',
            });

            // Keep credentials in storage for easy dev recall
            const creds = {
                companyName: name,
                loginId: aEmail,
                email: aEmail,
                password: aPass || 'password123',
                fullName: aName,
                updatedAt: new Date().toISOString(),
            };
            await AsyncStorage.setItem(DEV_CREDENTIALS_STORAGE_KEY, JSON.stringify(creds));
            await AsyncStorage.setItem(DEV_AUTOFILL_KEY, aEmail);

            Alert.alert(
                'Company Onboarded!',
                `Company: ${name}\nStatus: ${compStatus}\nInitial Super Admin: ${aEmail}\nPassword: ${aPass || 'password123'}\n\nSuper Admin can now sign in and set up their team.`
            );

            // Reset form
            setCompName('');
            setCompEmail('');
            setContactNumber('');
            setIndustry('');
            setSuperAdminName('');
            setSuperAdminEmail('');
            setSuperAdminPassword('password123');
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
    const handleLoginAsAdmin = async (email: string, pass: string = 'password123') => {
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
        setNewPassword('password123');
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
    <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={{ flex: 1 }}
        >
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.backBtn}
                    onPress={() => navigation.goBack()}
                    activeOpacity={0.7}
                >
                    <Text style={styles.backBtnText}>‹ Back</Text>
                </TouchableOpacity>
                <View style={styles.headerCenter}>
                    <Text style={styles.headerTitle}>Platform Admin Console</Text>
                    <Text style={styles.headerSubtitle}>SaaS Owner • Multi-Tenant Control</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <TouchableOpacity
                        style={styles.refreshBtn}
                        onPress={() => {
                            setRefreshing(true);
                            loadPlatformData();
                        }}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.refreshBtnText}>↻</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.logoutBtn}
                        onPress={handleLogout}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.logoutBtnText}>Logout</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Metrics Stats Ribbon */}
            <View style={styles.metricsBar}>
                <View style={styles.metricItem}>
                    <Text style={styles.metricNumber}>{metrics?.totalCompanies ?? companies.length}</Text>
                    <Text style={styles.metricLabel}>COMPANIES</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                    <Text style={[styles.metricNumber, { color: '#4ade80' }]}>
                        {metrics?.activeCompanies ?? companies.filter((c) => c.status === 'ACTIVE').length}
                    </Text>
                    <Text style={styles.metricLabel}>ACTIVE</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                    <Text style={[styles.metricNumber, { color: '#f87171' }]}>
                        {metrics?.suspendedCompanies ?? companies.filter((c) => c.status === 'SUSPENDED').length}
                    </Text>
                    <Text style={styles.metricLabel}>SUSPENDED</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                    <Text style={styles.metricNumber}>{metrics?.totalUsers ?? 0}</Text>
                    <Text style={styles.metricLabel}>USERS</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                    <Text style={styles.metricNumber}>{metrics?.totalSuperAdmins ?? 0}</Text>
                    <Text style={styles.metricLabel}>SUPER ADMINS</Text>
                </View>
            </View>

            {/* Tab Switcher */}
            <View style={styles.tabBar}>
                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'overview' && styles.tabBtnActive]}
                    onPress={() => setActiveTab('overview')}
                    activeOpacity={0.8}
                >
                    <Text style={[styles.tabBtnText, activeTab === 'overview' && styles.tabBtnTextActive]}>
                        🏢 Companies ({companies.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'create' && styles.tabBtnActive]}
                    onPress={() => setActiveTab('create')}
                    activeOpacity={0.8}
                >
                    <Text style={[styles.tabBtnText, activeTab === 'create' && styles.tabBtnTextActive]}>
                        ➕ Create Company
                    </Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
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
                            style={styles.searchInput}
                            placeholder="🔍 Search companies by name or email..."
                            placeholderTextColor="#a1a1aa"
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />

                        {loading && !refreshing ? (
                            <ActivityIndicator size="large" color="#09090b" style={{ marginVertical: 30 }} />
                        ) : filteredCompanies.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyEmoji}>🏢</Text>
                                <Text style={styles.emptyTitle}>No Companies Found</Text>
                                <Text style={styles.emptySub}>
                                    No registered companies match your filter. Use "+ Create Company" to onboard a new organization.
                                </Text>
                            </View>
                        ) : (
                            filteredCompanies.map((company) => {
                                const isSuspended = company.status === 'SUSPENDED';
                                const isTrial = company.status === 'TRIAL';
                                const admin = company.initialSuperAdmin;

                                return (
                                    <View key={company.id} style={[styles.companyCard, isSuspended && styles.companyCardSuspended]}>
                                        <View style={styles.compHeader}>
                                            <View style={{ flex: 1 }}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                    <Text style={styles.compTitle}>{company.name}</Text>
                                                    <View style={[
                                                        styles.statusBadge,
                                                        isSuspended ? styles.statusBadgeSuspended : isTrial ? styles.statusBadgeTrial : styles.statusBadgeActive,
                                                    ]}>
                                                        <Text style={[
                                                            styles.statusBadgeText,
                                                            isSuspended ? styles.statusTextSuspended : isTrial ? styles.statusTextTrial : styles.statusTextActive,
                                                        ]}>
                                                            {company.status}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <Text style={styles.compSub}>
                                                    {company.email || 'No contact email'} • {company.industry || 'General Industry'}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Tenant Metrics Pill Row */}
                                        <View style={styles.tenantStatsRow}>
                                            <View style={styles.statPill}>
                                                <Text style={styles.statPillVal}>{company.totalMembers}</Text>
                                                <Text style={styles.statPillKey}>Members</Text>
                                            </View>
                                            <View style={styles.statPill}>
                                                <Text style={styles.statPillVal}>{company.superAdminCount}</Text>
                                                <Text style={styles.statPillKey}>Super Admins</Text>
                                            </View>
                                            <View style={styles.statPill}>
                                                <Text style={styles.statPillVal}>
                                                    {company.createdAt ? new Date(company.createdAt).toLocaleDateString() : 'N/A'}
                                                </Text>
                                                <Text style={styles.statPillKey}>Onboarded</Text>
                                            </View>
                                        </View>

                                                {/* Current Super Admins of Company */}
                                                {(() => {
                                                    const adminList: SuperAdminItem[] = (company.superAdmins && company.superAdmins.length > 0)
                                                        ? company.superAdmins
                                                        : (admin ? [admin] : []);

                                                        return (
                                                        <View style={styles.superAdminsSection}>
                                                            <View style={styles.superAdminsSectionHeader}>
                                                                <Text style={styles.superAdminsSectionTitle}>
                                                                    👑 CURRENT SUPER ADMINS ({adminList.length})
                                                                </Text>
                                                            </View>

                                                            {adminList.length === 0 ? (
                                                                <View style={styles.noAdminBox}>
                                                                    <Text style={styles.noAdminText}>⚠️ No active Super Admin found for this company.</Text>
                                                                </View>
                                                            ) : (
                                                                adminList.map((sa, sIdx) => (
                                                                    <View key={sa.id || sIdx} style={styles.adminBox}>
                                                                        <View style={styles.adminBoxHeader}>
                                                                            <Text style={styles.adminBoxTag}>
                                                                                {sIdx === 0 ? 'FOUNDING SUPER ADMIN' : 'SUPER ADMIN'}
                                                                            </Text>
                                                                            <Text style={styles.adminCode}>{sa.employeeCode || `SA-0${sIdx + 1}`}</Text>
                                                                        </View>
                                                                        <Text style={styles.adminName}>{sa.fullName}</Text>
                                                                        <Text style={styles.adminEmail}>Login ID: {sa.email}</Text>
                                                                        {sa.designation ? <Text style={styles.adminRole}>{sa.designation}</Text> : null}

                                                                        <View style={styles.adminActionRow}>
                                                                            <TouchableOpacity
                                                                                style={styles.adminLoginBtn}
                                                                                onPress={() => handleLoginAsAdmin(sa.email)}
                                                                                activeOpacity={0.8}
                                                                            >
                                                                                <Text style={styles.adminLoginBtnText}>⚡ Login</Text>
                                                                            </TouchableOpacity>

                                                                            <TouchableOpacity
                                                                                style={styles.adminPwdBtn}
                                                                                onPress={() => handleOpenChangePassword(sa)}
                                                                                activeOpacity={0.8}
                                                                            >
                                                                                <Text style={styles.adminPwdBtnText}>🔑 Password</Text>
                                                                            </TouchableOpacity>

                                                                            <TouchableOpacity
                                                                                style={styles.adminDeleteBtn}
                                                                                onPress={() => handleDeleteSuperAdmin(sa, company)}
                                                                                activeOpacity={0.8}
                                                                            >
                                                                                <Text style={styles.adminDeleteBtnText}>🗑️ Delete</Text>
                                                                            </TouchableOpacity>

                                                                            <TouchableOpacity
                                                                                style={styles.adminPreFillBtn}
                                                                                onPress={() => {
                                                                                    AsyncStorage.setItem(DEV_AUTOFILL_KEY, sa.email);
                                                                                    navigation.navigate('Login', { prefillEmail: sa.email, prefillPassword: 'password123' });
                                                                                }}
                                                                                activeOpacity={0.8}
                                                                            >
                                                                                <Text style={styles.adminPreFillBtnText}>Pre-fill</Text>
                                                                            </TouchableOpacity>
                                                                        </View>
                                                                    </View>
                                                                ))
                                                            )}
                                                        </View>
                                                );
                                        })()}

                                                {/* Company Lifecycle Actions */}
                                                <View style={styles.compLifecycleRow}>
                                                    <TouchableOpacity
                                                        style={styles.viewMembersBtn}
                                                        onPress={() => handleViewMembers(company)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text style={styles.viewMembersBtnText}>👥 View Members ({company.totalMembers})</Text>
                                                    </TouchableOpacity>

                                                    {isSuspended ? (
                                                        <TouchableOpacity
                                                            style={styles.activateBtn}
                                                            onPress={() => handleActivate(company)}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text style={styles.activateBtnText}>Reactivate</Text>
                                                        </TouchableOpacity>
                                                    ) : (
                                                        <TouchableOpacity
                                                            style={styles.suspendBtn}
                                                            onPress={() => handleSuspend(company)}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text style={styles.suspendBtnText}>Suspend</Text>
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

                {/* TAB 2: CREATE COMPANY FLOW */ }
                { activeTab === 'create' && (
                                    <View style={styles.formCard}>
                                        <View style={styles.formBadgeRow}>
                                            <View style={styles.formDevBadge}>
                                                <Text style={styles.formDevBadgeText}>PLATFORM ADMIN</Text>
                                            </View>
                                            <View style={styles.formTenantBadge}>
                                                <Text style={styles.formTenantBadgeText}>NEW TENANT</Text>
                                            </View>
                                        </View>

                                        <Text style={styles.formTitle}>Onboard Client Company</Text>
                                        <Text style={styles.formSub}>
                                            This transaction creates the company record and its single initial Super Admin (CEO/Founder). The Super Admin will then configure the rest of their company.
                                        </Text>

                                        {/* Section 1: Company Details */}
                                        <Text style={styles.fieldSection}>1. COMPANY DETAILS</Text>

                                        <Text style={styles.inputLabel}>COMPANY NAME *</Text>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="e.g. Acme Corporation"
                                            placeholderTextColor="#a1a1aa"
                                            value={compName}
                                            onChangeText={setCompName}
                                        />

                                        <Text style={styles.inputLabel}>COMPANY EMAIL</Text>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="e.g. contact@acme.com"
                                            placeholderTextColor="#a1a1aa"
                                            value={compEmail}
                                            onChangeText={setCompEmail}
                                            autoCapitalize="none"
                                            keyboardType="email-address"
                                        />

                                        <View style={{ flexDirection: 'row', gap: 10 }}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.inputLabel}>INDUSTRY</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    placeholder="e.g. Technology"
                                                    placeholderTextColor="#a1a1aa"
                                                    value={industry}
                                                    onChangeText={setIndustry}
                                                />
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.inputLabel}>SIZE</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    placeholder="e.g. 10-50"
                                                    placeholderTextColor="#a1a1aa"
                                                    value={companySize}
                                                    onChangeText={setCompanySize}
                                                />
                                            </View>
                                        </View>

                                        {/* Section 2: Initial Super Admin */}
                                        <Text style={[styles.fieldSection, { marginTop: 18 }]}>2. INITIAL SUPER ADMIN (FOUNDER / CEO)</Text>

                                        <Text style={styles.inputLabel}>FULL NAME *</Text>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="e.g. Jane Doe (CEO)"
                                            placeholderTextColor="#a1a1aa"
                                            value={superAdminName}
                                            onChangeText={setSuperAdminName}
                                        />

                                        <Text style={styles.inputLabel}>WORK EMAIL / LOGIN ID *</Text>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="e.g. ceo@acme.com"
                                            placeholderTextColor="#a1a1aa"
                                            value={superAdminEmail}
                                            onChangeText={setSuperAdminEmail}
                                            autoCapitalize="none"
                                            keyboardType="email-address"
                                        />

                                        <Text style={styles.inputLabel}>INITIAL PASSWORD *</Text>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="e.g. password123"
                                            placeholderTextColor="#a1a1aa"
                                            value={superAdminPassword}
                                            onChangeText={setSuperAdminPassword}
                                            autoCapitalize="none"
                                        />

                                        <View style={{ flexDirection: 'row', gap: 10 }}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.inputLabel}>EMPLOYEE CODE</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    placeholder="e.g. ACME-SA-01"
                                                    placeholderTextColor="#a1a1aa"
                                                    value={employeeCode}
                                                    onChangeText={setEmployeeCode}
                                                    autoCapitalize="characters"
                                                />
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.inputLabel}>DESIGNATION</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    placeholder="Founder & CEO"
                                                    placeholderTextColor="#a1a1aa"
                                                    value={designation}
                                                    onChangeText={setDesignation}
                                                />
                                            </View>
                                        </View>

                                        <TouchableOpacity
                                            style={styles.submitBtn}
                                            onPress={handleCreateCompany}
                                            disabled={creating}
                                            activeOpacity={0.8}
                                        >
                                            {creating ? (
                                                <ActivityIndicator color="#ffffff" />
                                            ) : (
                                                <Text style={styles.submitBtnText}>🚀 Onboard Company & Create First Account</Text>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                )}

                        {/* Developer Master Credentials Footer */}
                        <View style={styles.devFooter}>
                            <Text style={styles.devFooterTag}>PLATFORM ADMIN CREDENTIALS</Text>
                            <Text style={styles.devFooterText}>
                                Login ID: <Text style={{ fontWeight: '700', color: '#18181b' }}>dev@gmail.com</Text> • Pass: <Text style={{ fontWeight: '700', color: '#18181b' }}>12345678</Text>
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
            <View style={styles.modalOverlay}>
                <View style={styles.modalContainer}>
                    <View style={styles.modalHeader}>
                        <View>
                            <Text style={styles.modalTitle}>{selectedCompany?.name} Members</Text>
                            <Text style={styles.modalSub}>{selectedCompany?.email || 'Tenant Directory'}</Text>
                        </View>
                        <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setModalVisible(false)}>
                            <Text style={styles.modalCloseText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    {loadingUsers ? (
                        <ActivityIndicator size="large" color="#09090b" style={{ marginVertical: 30 }} />
                    ) : companyUsers.length === 0 ? (
                        <Text style={styles.modalEmptyText}>No members found in this company.</Text>
                    ) : (
                        <ScrollView style={{ maxHeight: 400 }}>
                                        {companyUsers.map((u) => {
                                            const isSuper = u.role === 'Super Admin' || u.role === 'SUPER_ADMIN' || u.roles?.some((r: any) => r.name === 'Super Admin');
                                            return (
                                    <View key={u.id} style={styles.userRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.userName}>{u.fullName}</Text>
                                            <Text style={styles.userEmail}>{u.email}</Text>
                                            <Text style={styles.userMeta}>{u.designation || 'Staff'} • {u.department || 'General'}</Text>

                                            {isSuper && selectedCompany && (
                                                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                                                    <TouchableOpacity
                                                        style={styles.modalMiniPwdBtn}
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
                                                        <Text style={styles.modalMiniPwdBtnText}>🔑 Password</Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        style={styles.modalMiniDelBtn}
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
                                                        <Text style={styles.modalMiniDelBtnText}>🗑️ Delete</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            )}
                                        </View>
                                        <View style={[styles.userRoleBadge, isSuper && styles.userRoleBadgeAdmin]}>
                                            <Text style={[styles.userRoleText, isSuper && styles.userRoleTextAdmin]}>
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
            <View style={styles.modalOverlay}>
                <View style={styles.pwdModalContainer}>
                    <View style={styles.modalHeader}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.modalTitle}>Change Super Admin Password</Text>
                            <Text style={styles.modalSub}>{targetSuperAdmin?.fullName} ({targetSuperAdmin?.email})</Text>
                        </View>
                        <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setPwdModalVisible(false)}>
                            <Text style={styles.modalCloseText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={{ padding: 18 }}>
                        <Text style={styles.inputLabel}>ENTER NEW PASSWORD *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Minimum 6 characters (e.g. password123)"
                            placeholderTextColor="#a1a1aa"
                            value={newPassword}
                            onChangeText={setNewPassword}
                            autoCapitalize="none"
                        />
                        <Text style={{ fontSize: 11, color: '#64748b', marginTop: -6, marginBottom: 14 }}>
                            💡 Set a memorable password like "password123" for instant dev/demo sign-in.
                        </Text>

                        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
                            <TouchableOpacity
                                style={styles.pwdCancelBtn}
                                onPress={() => setPwdModalVisible(false)}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.pwdCancelBtnText}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.pwdSaveBtn}
                                onPress={handleSavePassword}
                                disabled={savingPassword}
                                activeOpacity={0.8}
                            >
                                {savingPassword ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <Text style={styles.pwdSaveBtnText}>Save Password</Text>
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

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.surface,
    },
    backBtn: {
        paddingVertical: 6,
        paddingHorizontal: 8,
    },
    backBtnText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.primary,
    },
    headerCenter: {
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    headerSubtitle: {
        fontSize: 11,
        color: colors.textSecondary,
    },
    refreshBtn: {
        paddingVertical: 6,
        paddingHorizontal: 8,
    },
    refreshBtnText: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.primary,
    },
    logoutBtn: {
        backgroundColor: '#ef4444',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    logoutBtnText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
    metricsBar: {
        flexDirection: 'row',
        backgroundColor: '#09090b',
        paddingVertical: 12,
        paddingHorizontal: 10,
        alignItems: 'center',
        justifyContent: 'space-around',
    },
    metricItem: {
        alignItems: 'center',
    },
    metricNumber: {
        fontSize: 17,
        fontWeight: '800',
        color: '#ffffff',
    },
    metricLabel: {
        fontSize: 8,
        fontWeight: '800',
        color: '#a1a1aa',
        letterSpacing: 0.5,
        marginTop: 2,
    },
    metricDivider: {
        width: 1,
        height: 20,
        backgroundColor: '#27272a',
    },
    tabBar: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        gap: 10,
    },
    tabBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    tabBtnActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    tabBtnText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    tabBtnTextActive: {
        color: colors.primaryText,
        fontWeight: '700',
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40,
    },
    searchInput: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        fontSize: 13,
        color: colors.textPrimary,
        marginBottom: 10,
    },
    filterRow: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 14,
    },
    filterChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    filterChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    filterChipText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    filterChipTextActive: {
        color: colors.primaryText,
    },
    emptyCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        marginTop: 20,
    },
    emptyEmoji: {
        fontSize: 32,
        marginBottom: 8,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.textPrimary,
        marginBottom: 6,
    },
    emptySub: {
        fontSize: 12,
        color: colors.textSecondary,
        textAlign: 'center',
        lineHeight: 17,
    },
    companyCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 14,
    },
    companyCardSuspended: {
        opacity: 0.75,
        borderColor: '#fca5a5',
        backgroundColor: '#fff5f5',
    },
    compHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 10,
    },
    compTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    compSub: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
    },
    statusBadge: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 5,
    },
    statusBadgeActive: {
        backgroundColor: '#dcfce7',
    },
    statusBadgeSuspended: {
        backgroundColor: '#fee2e2',
    },
    statusBadgeTrial: {
        backgroundColor: '#fef3c7',
    },
    statusBadgeText: {
        fontSize: 9,
        fontWeight: '800',
    },
    statusTextActive: {
        color: '#15803d',
    },
    statusTextSuspended: {
        color: '#b91c1c',
    },
    statusTextTrial: {
        color: '#92400e',
    },
    tenantStatsRow: {
        flexDirection: 'row',
        gap: 8,
        marginVertical: 10,
    },
    statPill: {
        flex: 1,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 8,
        paddingVertical: 6,
        paddingHorizontal: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    statPillVal: {
        fontSize: 13,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    statPillKey: {
        fontSize: 9,
        color: colors.textMuted,
        marginTop: 1,
    },
    adminBox: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: colors.border,
        marginTop: 4,
        marginBottom: 10,
    },
    adminBoxHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    adminBoxTag: {
        fontSize: 9,
        fontWeight: '800',
        color: '#b45309',
        letterSpacing: 0.5,
    },
    adminCode: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.textMuted,
    },
    adminName: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    adminEmail: {
        fontSize: 12,
        color: colors.primary,
        marginTop: 1,
    },
    adminRole: {
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: 1,
    },
    adminActionRow: {
        flexDirection: 'row',
        gap: 6,
        marginTop: 8,
        flexWrap: 'wrap',
    },
    adminLoginBtn: {
        flex: 1,
        minWidth: 70,
        backgroundColor: colors.primary,
        paddingVertical: 6,
        borderRadius: 6,
        alignItems: 'center',
    },
    adminLoginBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.primaryText,
    },
    adminPwdBtn: {
        flex: 1,
        minWidth: 75,
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
        paddingVertical: 6,
        borderRadius: 6,
        alignItems: 'center',
    },
    adminPwdBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    adminDeleteBtn: {
        flex: 1,
        minWidth: 65,
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fecaca',
        paddingVertical: 6,
        borderRadius: 6,
        alignItems: 'center',
    },
    adminDeleteBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#dc2626',
    },
    adminPreFillBtn: {
        flex: 1,
        minWidth: 65,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        paddingVertical: 6,
        borderRadius: 6,
        alignItems: 'center',
    },
    adminPreFillBtnText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    superAdminsSection: {
        marginTop: 8,
        marginBottom: 6,
    },
    superAdminsSectionHeader: {
        marginBottom: 6,
    },
    superAdminsSectionTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: '#334155',
        letterSpacing: 0.5,
    },
    noAdminBox: {
        padding: 10,
        backgroundColor: '#fffbeb',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#fef3c7',
        marginBottom: 6,
    },
    noAdminText: {
        fontSize: 11,
        color: '#92400e',
        fontWeight: '600',
    },
    pwdModalContainer: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        width: '90%',
        maxWidth: 400,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.border,
    },
    pwdCancelBtn: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 8,
        backgroundColor: '#f4f4f5',
    },
    pwdCancelBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#52525b',
    },
    pwdSaveBtn: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 8,
        backgroundColor: '#09090b',
    },
    pwdSaveBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#ffffff',
    },
    modalMiniPwdBtn: {
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
        paddingVertical: 3,
        paddingHorizontal: 7,
        borderRadius: 5,
    },
    modalMiniPwdBtnText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    modalMiniDelBtn: {
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fecaca',
        paddingVertical: 3,
        paddingHorizontal: 7,
        borderRadius: 5,
    },
    modalMiniDelBtnText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#dc2626',
    },
    compLifecycleRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 2,
    },
    viewMembersBtn: {
        flex: 1,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        paddingVertical: 8,
        borderRadius: 8,
        alignItems: 'center',
    },
    viewMembersBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    suspendBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#fee2e2',
        alignItems: 'center',
    },
    suspendBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#b91c1c',
    },
    activateBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#dcfce7',
        alignItems: 'center',
    },
    activateBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#15803d',
    },
    formCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: colors.border,
    },
    formBadgeRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 10,
    },
    formDevBadge: {
        backgroundColor: '#fef3c7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    formDevBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#92400e',
    },
    formTenantBadge: {
        backgroundColor: '#dbeafe',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    formTenantBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#1e40af',
    },
    formTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    formSub: {
        fontSize: 12,
        color: colors.textSecondary,
        lineHeight: 17,
        marginBottom: 14,
    },
    fieldSection: {
        fontSize: 11,
        fontWeight: '800',
        color: colors.textSecondary,
        letterSpacing: 0.6,
        marginBottom: 10,
    },
    inputLabel: {
        fontSize: 10,
        fontWeight: '800',
        color: colors.textSecondary,
        marginBottom: 5,
        letterSpacing: 0.5,
    },
    input: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 13,
        color: colors.textPrimary,
        marginBottom: 12,
    },
    statusSelectRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 14,
    },
    statusOptBtn: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
    },
    statusOptBtnActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    statusOptText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    statusOptTextActive: {
        color: colors.primaryText,
    },
    submitBtn: {
        backgroundColor: colors.primary,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 10,
    },
    submitBtnText: {
        color: colors.primaryText,
        fontSize: 14,
        fontWeight: '700',
    },
    devFooter: {
        backgroundColor: '#f4f4f5',
        borderRadius: 12,
        padding: 12,
        marginTop: 20,
        alignItems: 'center',
    },
    devFooterTag: {
        fontSize: 9,
        fontWeight: '800',
        color: '#71717a',
        letterSpacing: 0.6,
        marginBottom: 2,
    },
    devFooterText: {
        fontSize: 12,
        color: '#52525b',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContainer: {
        backgroundColor: colors.surface,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        maxHeight: '80%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        paddingBottom: 10,
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    modalSub: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
    },
    modalCloseBtn: {
        padding: 6,
    },
    modalCloseText: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    modalEmptyText: {
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
        marginVertical: 20,
    },
    userRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    userName: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    userEmail: {
        fontSize: 12,
        color: colors.primary,
        marginTop: 1,
    },
    userMeta: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 1,
    },
    userRoleBadge: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    userRoleBadgeAdmin: {
        backgroundColor: '#fee2e2',
    },
    userRoleText: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    userRoleTextAdmin: {
        color: '#991b1b',
    },
});
