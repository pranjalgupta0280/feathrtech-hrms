import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    TextInput,
    Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import apiClient from '../api/client';
import { colors } from '../constants/theme';

interface ApproverItem {
    id: string;
    employeeCode: string;
    fullName: string;
    role: string;
    department: string;
    designation: string;
}

const DEFAULT_ROLES = [
    'Employee',
    'Reporting Manager',
    'Project Manager',
    'HR Admin',
    'Management',
    'Super Admin',
];

const DEPARTMENTS = [
    'Engineering',
    'Delivery',
    'Human Resources',
    'Product & Design',
    'Executive',
    'Sales & Marketing',
];

export default function CreateUserAccountScreen({ navigation }: { navigation: any }) {
    // Form fields
    const [roles, setRoles] = useState<string[]>(DEFAULT_ROLES);
    const [selectedRole, setSelectedRole] = useState<string>('Employee');
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [employeeCode, setEmployeeCode] = useState('FT-EMP-06');
    const [tempPassword, setTempPassword] = useState('TempPass@2026');
    const [showPassword, setShowPassword] = useState(false);
    const [department, setDepartment] = useState('Engineering');
    const [designation, setDesignation] = useState('Software Engineer');
    const [location, setLocation] = useState('Noida');
    const [joiningDate, setJoiningDate] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    const [dateOfBirth, setDateOfBirth] = useState('');

    // Approver selection (Mandatory for Employee, hidden for other roles)
    const [approvers, setApprovers] = useState<ApproverItem[]>([]);
    const [selectedApproverId, setSelectedApproverId] = useState<string>('');
    const [approverModalVisible, setApproverModalVisible] = useState(false);
    const [loadingApprovers, setLoadingApprovers] = useState(false);

    // Submission states
    const [submitting, setSubmitting] = useState(false);
    const [createdAccountResult, setCreatedAccountResult] = useState<any>(null);

    // Fetch dynamic roles from backend
    useEffect(() => {
        apiClient.get('/roles')
            .then(res => {
                if (Array.isArray(res.data) && res.data.length > 0) {
                    const fetchedNames = res.data.map((r: any) => r.name);
                    setRoles(Array.from(new Set([...DEFAULT_ROLES, ...fetchedNames])));
                }
            })
            .catch(() => {});
    }, []);

    // Fetch existing approvers from backend
    const fetchApprovers = useCallback(async () => {
        try {
            setLoadingApprovers(true);
            const res = await apiClient.get('/admin/approvers');
            if (Array.isArray(res.data)) {
                setApprovers(res.data);
                // Pre-select first approver by default for convenience
                if (res.data.length > 0 && !selectedApproverId) {
                    setSelectedApproverId(res.data[0].id);
                }
            }
        } catch {
            // Keep fallback
        } finally {
            setLoadingApprovers(false);
        }
    }, [selectedApproverId]);

    useEffect(() => {
        fetchApprovers();
    }, [fetchApprovers]);

    // Update default code & designation when role changes
    const handleRoleSelect = (role: string) => {
        setSelectedRole(role);
        const prefixMap: Record<string, string> = {
            'Employee': 'FT-EMP',
            'Reporting Manager': 'FT-MGR',
            'Project Manager': 'FT-PM',
            'HR Admin': 'FT-HR',
            'Management': 'FT-MGMT',
            'Super Admin': 'FT-SUP',
        };
        const defaultDesigMap: Record<string, string> = {
            'Employee': 'Software Engineer',
            'Reporting Manager': 'Engineering Manager',
            'Project Manager': 'Technical Project Manager',
            'HR Admin': 'HR Business Partner',
            'Management': 'Director of Engineering',
            'Super Admin': 'System Administrator',
        };
        const defaultDeptMap: Record<string, string> = {
            'Employee': 'Engineering',
            'Reporting Manager': 'Engineering',
            'Project Manager': 'Delivery',
            'HR Admin': 'Human Resources',
            'Management': 'Executive',
            'Super Admin': 'Executive',
        };

        const prefix = prefixMap[role] || 'FT-USR';
        const rnd = Math.floor(10 + Math.random() * 89);
        setEmployeeCode(`${prefix}-${rnd}`);
        setDesignation(defaultDesigMap[role] || role);
        setDepartment(defaultDeptMap[role] || 'Engineering');
    };

    // Generate random secure temporary password
    const handleGeneratePassword = () => {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
        let pass = '';
        for (let i = 0; i < 10; i++) {
            pass += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        setTempPassword(pass);
    };

    // Selected approver details
    const selectedApprover = useMemo(() => {
        return approvers.find(a => a.id === selectedApproverId);
    }, [approvers, selectedApproverId]);

    // Handle Form Submit
    const handleCreateAccount = async () => {
        if (!fullName.trim()) {
            Alert.alert('Required Field', 'Please enter employee full name');
            return;
        }
        if (!email.trim() || !email.includes('@')) {
            Alert.alert('Invalid Email', 'Please enter a valid work email address');
            return;
        }
        if (!tempPassword.trim() || tempPassword.length < 6) {
            Alert.alert('Password Requirement', 'Temporary password must be at least 6 characters');
            return;
        }

        // Conditional Approver check
        if (selectedRole === 'Employee' && !selectedApproverId) {
            Alert.alert(
                'Approver Required',
                'Please select a Reporting Manager / Approver for the employee account from the dropdown.'
            );
            return;
        }

        if (dateOfBirth.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth.trim())) {
            Alert.alert('Invalid Birthday', 'Please enter date of birth in YYYY-MM-DD format (e.g. 1998-05-20)');
            return;
        }

        try {
            setSubmitting(true);
            const res = await apiClient.post('/admin/create-user', {
                fullName: fullName.trim(),
                email: email.trim().toLowerCase(),
                employeeCode: employeeCode.trim(),
                temporaryPassword: tempPassword.trim(),
                role: selectedRole,
                reportingManagerId: selectedRole === 'Employee' ? selectedApproverId : null,
                department,
                designation: designation.trim(),
                location,
                joiningDate,
                dateOfBirth: dateOfBirth.trim() || null,
            });

            setCreatedAccountResult(res.data);
        } catch (err: any) {
            Alert.alert('Creation Failed', err.response?.data?.message || 'Failed to create user account');
        } finally {
            setSubmitting(false);
        }
    };

    // Reset to create another account
    const handleCreateAnother = () => {
        setCreatedAccountResult(null);
        setFullName('');
        setEmail('');
        setDateOfBirth('');
        handleRoleSelect('Employee');
        handleGeneratePassword();
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* Header */}
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity
                        style={styles.backBtn}
                        onPress={() => navigation.goBack()}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.backBtnText}>‹ Back</Text>
                    </TouchableOpacity>
                    <View>
                        <Text style={styles.headerTitle}>Create Account</Text>
                        <Text style={styles.headerSub}>Super Admin Account Provisioning</Text>
                    </View>
                </View>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* SUCCESS CARD VIEW */}
                {createdAccountResult ? (
                    <View style={styles.successCard}>
                        <View style={styles.successIconBox}>
                            <Text style={styles.successEmoji}>✓</Text>
                        </View>
                        <Text style={styles.successTitle}>Account Provisioned!</Text>
                        <Text style={styles.successSub}>
                            The account has been created with temporary credentials. The user can change their password anytime after login.
                        </Text>

                        <View style={styles.credBox}>
                            <View style={styles.credRow}>
                                <Text style={styles.credLabel}>EMPLOYEE ID</Text>
                                <Text style={styles.credValue}>{createdAccountResult.user?.employeeCode}</Text>
                            </View>

                            <View style={styles.credRow}>
                                <Text style={styles.credLabel}>FULL NAME</Text>
                                <Text style={styles.credValue}>{createdAccountResult.user?.fullName}</Text>
                            </View>

                            <View style={styles.credRow}>
                                <Text style={styles.credLabel}>ROLE</Text>
                                <Text style={[styles.credValue, { color: '#2563eb' }]}>
                                    {createdAccountResult.user?.role}
                                </Text>
                            </View>

                            <View style={styles.credRow}>
                                <Text style={styles.credLabel}>LOGIN EMAIL</Text>
                                <Text style={styles.credValue}>{createdAccountResult.user?.email}</Text>
                            </View>

                            <View style={[styles.credRow, !createdAccountResult.user?.dateOfBirth && { borderBottomWidth: 0 }]}>
                                <Text style={styles.credLabel}>TEMP PASSWORD</Text>
                                <Text style={[styles.credValue, styles.credPassword]}>
                                    {createdAccountResult.temporaryPassword}
                                </Text>
                            </View>

                            {createdAccountResult.user?.dateOfBirth && (
                                <View style={[styles.credRow, { borderBottomWidth: 0 }]}>
                                    <Text style={styles.credLabel}>BIRTHDAY</Text>
                                    <Text style={styles.credValue}>🎂 {createdAccountResult.user.dateOfBirth}</Text>
                                </View>
                            )}
                        </View>

                        {createdAccountResult.user?.reportingManagerId && selectedApprover && (
                            <View style={styles.approverTagBox}>
                                <Text style={styles.approverTagText}>
                                    👥 Assigned Approver: <Text style={{ fontWeight: '700' }}>{selectedApprover.fullName}</Text> ({selectedApprover.role})
                                </Text>
                            </View>
                        )}

                        <View style={styles.successBtnRow}>
                            <TouchableOpacity
                                style={[styles.btn, styles.btnOutline]}
                                onPress={handleCreateAnother}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.btnOutlineText}>+ Create Another Account</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.btn, styles.btnPrimary]}
                                onPress={() => navigation.navigate('AdminHub', { initialTab: 'directory' })}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.btnPrimaryText}>View Directory</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : (
                    /* FORM VIEW */
                    <View>
                        {/* 1. ROLE SELECTION */}
                        <Text style={styles.sectionHeading}>ACCOUNT ROLE *</Text>
                        <View style={styles.roleGrid}>
                            {roles.map(role => {
                                const isSelected = selectedRole === role;
                                return (
                                    <TouchableOpacity
                                        key={role}
                                        style={[styles.roleChip, isSelected && styles.roleChipActive]}
                                        onPress={() => handleRoleSelect(role)}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={[styles.roleChipText, isSelected && styles.roleChipTextActive]}>
                                            {role}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* 2. CONDITIONAL APPROVER SELECTION (ONLY FOR EMPLOYEE) */}
                        {selectedRole === 'Employee' ? (
                            <View style={styles.approverContainer}>
                                <View style={styles.approverHeaderRow}>
                                    <Text style={styles.approverSectionTitle}>ASSIGNED APPROVER / REPORTING MANAGER *</Text>
                                    <View style={styles.requiredBadge}>
                                        <Text style={styles.requiredBadgeText}>MANDATORY FOR EMPLOYEE</Text>
                                    </View>
                                </View>
                                <Text style={styles.approverHint}>
                                    Leave requests, comp-off approvals and task escalations will be routed to this approver.
                                </Text>

                                <TouchableOpacity
                                    style={styles.approverSelectorBtn}
                                    onPress={() => setApproverModalVisible(true)}
                                    activeOpacity={0.8}
                                >
                                    <View style={{ flex: 1 }}>
                                        {selectedApprover ? (
                                            <>
                                                <Text style={styles.selectedApproverName}>{selectedApprover.fullName}</Text>
                                                <Text style={styles.selectedApproverMeta}>
                                                    {selectedApprover.employeeCode} · {selectedApprover.role} ({selectedApprover.department})
                                                </Text>
                                            </>
                                        ) : (
                                            <Text style={styles.placeholderApproverText}>Select an existing approver from list...</Text>
                                        )}
                                    </View>
                                    <Text style={styles.chevronDown}>▼</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={styles.noApproverNote}>
                                <Text style={styles.noApproverEmoji}>ℹ️</Text>
                                <Text style={styles.noApproverText}>
                                    Approver selection is not required for <Text style={{ fontWeight: '700' }}>{selectedRole}</Text> post.
                                </Text>
                            </View>
                        )}

                        {/* 3. BASIC CREDENTIALS */}
                        <Text style={styles.sectionHeading}>LOGIN CREDENTIALS & IDENTITY</Text>

                        <Text style={styles.inputLabel}>FULL NAME *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Aarav Mehta, Ananya Sharma"
                            placeholderTextColor="#9ca3af"
                            value={fullName}
                            onChangeText={setFullName}
                        />

                        <Text style={styles.inputLabel}>WORK EMAIL (LOGIN ID) *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. name@feathrtech.internal"
                            placeholderTextColor="#9ca3af"
                            value={email}
                            onChangeText={setEmail}
                            autoCapitalize="none"
                            keyboardType="email-address"
                        />

                        <View style={styles.row}>
                            <View style={{ flex: 1, marginRight: 8 }}>
                                <Text style={styles.inputLabel}>EMPLOYEE ID *</Text>
                                <TextInput
                                    style={styles.input}
                                    value={employeeCode}
                                    onChangeText={setEmployeeCode}
                                    autoCapitalize="characters"
                                />
                            </View>

                            <View style={{ flex: 1, marginLeft: 8 }}>
                                <View style={styles.passwordLabelRow}>
                                    <Text style={styles.inputLabel}>TEMP PASSWORD *</Text>
                                    <TouchableOpacity onPress={handleGeneratePassword}>
                                        <Text style={styles.generateBtnText}>🎲 Generate</Text>
                                    </TouchableOpacity>
                                </View>
                                <View style={styles.passwordInputBox}>
                                    <TextInput
                                        style={styles.passwordInput}
                                        value={tempPassword}
                                        onChangeText={setTempPassword}
                                        secureTextEntry={!showPassword}
                                        autoCapitalize="none"
                                    />
                                    <TouchableOpacity
                                        style={styles.eyeBtn}
                                        onPress={() => setShowPassword(!showPassword)}
                                    >
                                        <Text style={{ fontSize: 13 }}>{showPassword ? '🙈' : '👁️'}</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                        <Text style={styles.fieldNote}>
                            Temporary password is sent to the user. They can change it in More → Profile after initial login.
                        </Text>

                        {/* 4. HR DETAILS */}
                        <Text style={styles.sectionHeading}>ORGANIZATIONAL DETAILS</Text>

                        <Text style={styles.inputLabel}>DEPARTMENT</Text>
                        <View style={styles.deptChipRow}>
                            {DEPARTMENTS.slice(0, 4).map(d => (
                                <TouchableOpacity
                                    key={d}
                                    style={[styles.deptChip, department === d && styles.deptChipActive]}
                                    onPress={() => setDepartment(d)}
                                >
                                    <Text style={[styles.deptChipText, department === d && styles.deptChipTextActive]}>
                                        {d}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <Text style={styles.inputLabel}>DESIGNATION</Text>
                        <TextInput
                            style={styles.input}
                            value={designation}
                            onChangeText={setDesignation}
                        />

                        <Text style={styles.inputLabel}>LOCATION</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Noida, Gurgaon, Remote"
                            placeholderTextColor="#9ca3af"
                            value={location}
                            onChangeText={setLocation}
                        />

                        <View style={styles.row}>
                            <View style={{ flex: 1, marginRight: 8 }}>
                                <Text style={styles.inputLabel}>JOINING DATE</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor="#9ca3af"
                                    value={joiningDate}
                                    onChangeText={setJoiningDate}
                                />
                            </View>

                            <View style={{ flex: 1, marginLeft: 8 }}>
                                <Text style={styles.inputLabel}>DATE OF BIRTH (OPTIONAL)</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor="#9ca3af"
                                    value={dateOfBirth}
                                    onChangeText={setDateOfBirth}
                                    keyboardType="numbers-and-punctuation"
                                    maxLength={10}
                                />
                            </View>
                        </View>

                        {/* SUBMIT BUTTON */}
                        <TouchableOpacity
                            style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
                            onPress={handleCreateAccount}
                            disabled={submitting}
                            activeOpacity={0.8}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#ffffff" size="small" />
                            ) : (
                                <Text style={styles.submitBtnText}>Create {selectedRole} Account</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>

            {/* APPROVER PICKER MODAL */}
            <Modal
                visible={approverModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setApproverModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <Text style={styles.modalTitle}>Select Reporting Manager / Approver</Text>
                        <Text style={styles.modalSub}>Choose from verified managers and management approvers</Text>

                        {loadingApprovers ? (
                            <ActivityIndicator size="large" color="#2563eb" style={{ marginVertical: 30 }} />
                        ) : approvers.length === 0 ? (
                            <Text style={styles.emptyText}>No approvers found.</Text>
                        ) : (
                            <ScrollView style={{ maxHeight: 340 }}>
                                {approvers.map(a => {
                                    const isSelected = selectedApproverId === a.id;
                                    return (
                                        <TouchableOpacity
                                            key={a.id}
                                            style={[styles.approverOption, isSelected && styles.approverOptionActive]}
                                            onPress={() => {
                                                setSelectedApproverId(a.id);
                                                setApproverModalVisible(false);
                                            }}
                                            activeOpacity={0.7}
                                        >
                                            <View style={{ flex: 1 }}>
                                                <Text style={[styles.approverOptionName, isSelected && { color: '#1d4ed8' }]}>
                                                    {a.fullName}
                                                </Text>
                                                <Text style={styles.approverOptionRole}>
                                                    {a.employeeCode} · {a.role} ({a.department})
                                                </Text>
                                            </View>
                                            {isSelected && <Text style={styles.checkMark}>✓</Text>}
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        )}

                        <TouchableOpacity
                            style={styles.modalCloseBtn}
                            onPress={() => setApproverModalVisible(false)}
                        >
                            <Text style={styles.modalCloseText}>Close</Text>
                        </TouchableOpacity>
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
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backBtn: {
        marginRight: 12,
        paddingVertical: 5,
        paddingHorizontal: 9,
        borderRadius: 6,
        backgroundColor: '#f4f4f5',
    },
    backBtnText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#18181b',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#09090b',
    },
    headerSub: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 1,
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingVertical: 16,
        paddingBottom: 50,
    },
    sectionHeading: {
        fontSize: 11,
        fontWeight: '700',
        color: '#71717a',
        letterSpacing: 0.8,
        marginTop: 14,
        marginBottom: 8,
    },
    roleGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 10,
    },
    roleChip: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: '#f4f4f5',
        borderWidth: 1,
        borderColor: '#e4e4e7',
    },
    roleChipActive: {
        backgroundColor: '#eff6ff',
        borderColor: '#2563eb',
    },
    roleChipText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#3f3f46',
    },
    roleChipTextActive: {
        fontWeight: '700',
        color: '#1d4ed8',
    },
    approverContainer: {
        backgroundColor: '#f8faff',
        borderRadius: 12,
        padding: 12,
        marginVertical: 10,
        borderWidth: 1,
        borderColor: '#bfdbfe',
    },
    approverHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    approverSectionTitle: {
        fontSize: 11,
        fontWeight: '700',
        color: '#1e40af',
        flex: 1,
    },
    requiredBadge: {
        backgroundColor: '#dbeafe',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    requiredBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#1e40af',
    },
    approverHint: {
        fontSize: 12,
        color: '#475569',
        marginBottom: 10,
        lineHeight: 16,
    },
    approverSelectorBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#93c5fd',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    selectedApproverName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0f172a',
    },
    selectedApproverMeta: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 2,
    },
    placeholderApproverText: {
        fontSize: 13,
        color: '#94a3b8',
    },
    chevronDown: {
        fontSize: 12,
        color: '#2563eb',
        marginLeft: 8,
    },
    noApproverNote: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fafafa',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginVertical: 8,
        borderWidth: 1,
        borderColor: '#e4e4e7',
    },
    noApproverEmoji: {
        fontSize: 16,
        marginRight: 8,
    },
    noApproverText: {
        fontSize: 12,
        color: '#52525b',
        flex: 1,
    },
    inputLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#52525b',
        marginBottom: 4,
        marginTop: 10,
    },
    input: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e4e4e7',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 14,
        color: '#09090b',
    },
    row: {
        flexDirection: 'row',
    },
    passwordLabelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 10,
        marginBottom: 4,
    },
    generateBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#2563eb',
    },
    passwordInputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e4e4e7',
        borderRadius: 8,
    },
    passwordInput: {
        flex: 1,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 14,
        color: '#09090b',
    },
    eyeBtn: {
        paddingHorizontal: 10,
    },
    fieldNote: {
        fontSize: 11,
        color: '#71717a',
        marginTop: 5,
        lineHeight: 15,
    },
    deptChipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 4,
    },
    deptChip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
        backgroundColor: '#f4f4f5',
        borderWidth: 1,
        borderColor: '#e4e4e7',
    },
    deptChipActive: {
        backgroundColor: '#eff6ff',
        borderColor: '#93c5fd',
    },
    deptChipText: {
        fontSize: 12,
        color: '#52525b',
    },
    deptChipTextActive: {
        color: '#1d4ed8',
        fontWeight: '700',
    },
    submitBtn: {
        backgroundColor: '#18181b',
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 24,
    },
    submitBtnText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#ffffff',
    },
    // Success View
    successCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: '#bbf7d0',
        alignItems: 'center',
        marginTop: 10,
    },
    successIconBox: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#dcfce7',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    successEmoji: {
        fontSize: 24,
        color: '#16a34a',
        fontWeight: '800',
    },
    successTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#0f172a',
        marginBottom: 4,
    },
    successSub: {
        fontSize: 13,
        color: '#64748b',
        textAlign: 'center',
        lineHeight: 18,
        marginBottom: 16,
    },
    credBox: {
        width: '100%',
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingHorizontal: 14,
        paddingVertical: 8,
        marginBottom: 14,
    },
    credRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    credLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b',
    },
    credValue: {
        fontSize: 13,
        fontWeight: '600',
        color: '#0f172a',
    },
    credPassword: {
        color: '#b91c1c',
        fontWeight: '700',
        fontFamily: 'monospace',
    },
    approverTagBox: {
        backgroundColor: '#eff6ff',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        width: '100%',
        marginBottom: 16,
    },
    approverTagText: {
        fontSize: 12,
        color: '#1e40af',
        textAlign: 'center',
    },
    successBtnRow: {
        width: '100%',
        flexDirection: 'row',
        gap: 10,
    },
    btn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnPrimary: {
        backgroundColor: '#18181b',
    },
    btnPrimaryText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
    },
    btnOutline: {
        borderWidth: 1,
        borderColor: '#2563eb',
        backgroundColor: '#ffffff',
    },
    btnOutlineText: {
        color: '#2563eb',
        fontSize: 13,
        fontWeight: '600',
    },
    // Modal
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalBox: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 18,
    },
    modalTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#09090b',
    },
    modalSub: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 2,
        marginBottom: 14,
    },
    approverOption: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#e4e4e7',
        marginBottom: 8,
        backgroundColor: '#fafafa',
    },
    approverOptionActive: {
        borderColor: '#2563eb',
        backgroundColor: '#eff6ff',
    },
    approverOptionName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    approverOptionRole: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 2,
    },
    checkMark: {
        fontSize: 16,
        fontWeight: '800',
        color: '#2563eb',
        marginLeft: 8,
    },
    modalCloseBtn: {
        marginTop: 10,
        paddingVertical: 10,
        borderRadius: 8,
        backgroundColor: '#f4f4f5',
        alignItems: 'center',
    },
    modalCloseText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#52525b',
    },
    emptyText: {
        fontSize: 13,
        color: '#71717a',
        textAlign: 'center',
        marginVertical: 20,
    },
});

