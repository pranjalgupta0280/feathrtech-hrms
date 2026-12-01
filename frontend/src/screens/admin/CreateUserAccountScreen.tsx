import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
    KeyboardAvoidingView,
    Platform,
    Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import DatePickerField from '../../components/DatePickerField';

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
    const scrollViewRef = useRef<any>(null);
    const [keyboardHeight, setKeyboardHeight] = useState(0);

    useEffect(() => {
        const showSub = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
            (e) => {
                const h = e?.endCoordinates ? e.endCoordinates.height : 320;
                setKeyboardHeight(h);
            }
        );
        const hideSub = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
            () => {
                setKeyboardHeight(0);
            }
        );
        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);

    const scrollToInput = useCallback((yOffset?: number) => {
        setTimeout(() => {
            if (typeof yOffset === 'number') {
                scrollViewRef.current?.scrollTo({ y: yOffset, animated: true });
            } else {
                scrollViewRef.current?.scrollToEnd({ animated: true });
            }
        }, 150);
    }, []);

    // Form fields
    const [roles, setRoles] = useState<string[]>(DEFAULT_ROLES);
    const [selectedRoles, setSelectedRoles] = useState<string[]>(['Employee']);
    const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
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

    // Approver selection: Multi-level Reporting Managers (1 to 3 RMs, ordered)
    const [approvers, setApprovers] = useState<ApproverItem[]>([]);
    const [selectedRmIds, setSelectedRmIds] = useState<string[]>([]);
    const [activePickingLevel, setActivePickingLevel] = useState<number | null>(null);
    const [approverModalVisible, setApproverModalVisible] = useState(false);
    const [loadingApprovers, setLoadingApprovers] = useState(false);

    // Submission states
    const [submitting, setSubmitting] = useState(false);
    const [createdAccountResult, setCreatedAccountResult] = useState<any>(null);

    // Check if role is Super Admin (exempt from reporting manager requirement)
    const isSuperAdminRole = useMemo(() => {
        return selectedRoles.some(r => r.toLowerCase().includes('super admin'));
    }, [selectedRoles]);

    // Fetch dynamic roles from backend
    useEffect(() => {
        apiClient.get('/roles')
            .then(res => {
                if (Array.isArray(res.data) && res.data.length > 0) {
                    const fetchedNames = res.data.map((r: any) => r.name);
                    setRoles(Array.from(new Set([...DEFAULT_ROLES, ...fetchedNames])));
                }
            })
            .catch(() => { });
    }, []);

    // Fetch existing approvers from backend
    const fetchApprovers = useCallback(async () => {
        try {
            setLoadingApprovers(true);
            const res = await apiClient.get('/admin/approvers');
            if (Array.isArray(res.data)) {
                setApprovers(res.data);
                // Pre-select first approver for Level 1 if none set
                setSelectedRmIds(prev => {
                    if (prev.length === 0 && res.data.length > 0) {
                        return [res.data[0].id];
                    }
                    return prev;
                });
            }
        } catch {
            // Keep fallback
        } finally {
            setLoadingApprovers(false);
        }
    }, []);

    useEffect(() => {
        fetchApprovers();
    }, [fetchApprovers]);

    // Update default code & designation when primary role changes
    const updateRoleDefaults = (role: string) => {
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

    // Toggle role selection in multi-select dropdown
    const toggleRole = (role: string) => {
        setSelectedRoles(prev => {
            let next: string[];
            if (prev.includes(role)) {
                if (prev.length === 1) {
                    Alert.alert('Role Required', 'An account must have at least one role assigned.');
                    return prev;
                }
                next = prev.filter(r => r !== role);
            } else {
                next = [...prev, role];
            }
            if (next.length > 0 && next[0] !== prev[0]) {
                updateRoleDefaults(next[0]);
            }
            return next;
        });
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

    // Open selector modal to pick RM for a specific level (0: Level 1, 1: Level 2, 2: Level 3)
    const openRmPickerForLevel = (levelIndex: number) => {
        setActivePickingLevel(levelIndex);
        setApproverModalVisible(true);
    };

    // Add a sequential RM level (up to 3)
    const handleAddRmLevel = () => {
        if (selectedRmIds.length >= 3) return;
        const unused = approvers.find(a => !selectedRmIds.includes(a.id));
        if (unused) {
            setSelectedRmIds(prev => [...prev, unused.id]);
        } else if (approvers.length > 0) {
            openRmPickerForLevel(selectedRmIds.length);
        }
    };

    // Remove a sequential RM level
    const handleRemoveRmLevel = (index: number) => {
        if (selectedRmIds.length <= 1) {
            Alert.alert('Minimum Approver', 'At least 1 reporting manager is required.');
            return;
        }
        setSelectedRmIds(prev => prev.filter((_, i) => i !== index));
    };

    // Select RM for the active level
    const handleSelectRm = (approverId: string) => {
        if (activePickingLevel === null) return;
        setSelectedRmIds(prev => {
            const next = [...prev];
            next[activePickingLevel] = approverId;
            return next;
        });
        setApproverModalVisible(false);
        setActivePickingLevel(null);
    };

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

        // Reporting managers check (Required for all non-Super Admin roles)
        if (!isSuperAdminRole) {
            if (selectedRmIds.length < 1 || selectedRmIds.length > 3) {
                Alert.alert(
                    'Reporting Managers Required',
                    'Please configure between 1 and 3 reporting managers for the approval workflow.'
                );
                return;
            }
            if (new Set(selectedRmIds).size !== selectedRmIds.length) {
                Alert.alert('Duplicate Approvers', 'Please select distinct managers for each approval level.');
                return;
            }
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
                role: selectedRoles[0] || 'Employee',
                roles: selectedRoles,
                reportingManagerId: !isSuperAdminRole && selectedRmIds.length > 0 ? selectedRmIds[0] : null,
                reportingManagerIds: !isSuperAdminRole ? selectedRmIds : [],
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
        setSelectedRoles(['Employee']);
        setRoleDropdownOpen(false);
        updateRoleDefaults('Employee');
        handleGeneratePassword();
        setSelectedRmIds(approvers.length > 0 ? [approvers[0].id] : []);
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

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
            >
                <ScrollView
                    ref={scrollViewRef}
                    style={styles.container}
                    contentContainerStyle={[
                        styles.scrollContent,
                        { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 100 : 160 }
                    ]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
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

                                <View style={[styles.credRow, { alignItems: 'flex-start' }]}>
                                    <Text style={[styles.credLabel, { marginTop: 4 }]}>ASSIGNED ROLES</Text>
                                    <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 4 }}>
                                        {(createdAccountResult.user?.roles || [createdAccountResult.user?.role]).map((r: string) => (
                                            <View key={r} style={styles.credRolePill}>
                                                <Text style={styles.credRolePillText}>{r}</Text>
                                            </View>
                                        ))}
                                    </View>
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

                            {
                                createdAccountResult.user?.reportingManagerIds && createdAccountResult.user.reportingManagerIds.length > 0 ? (
                                    <View style={styles.approverTagBox}>
                                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#1e40af', marginBottom: 4 }}>
                                            👥 Approval Hierarchy ({createdAccountResult.user.reportingManagerIds.length} Sequential Levels):
                                        </Text>
                                        {createdAccountResult.user.reportingManagerIds.map((rmId: string, idx: number) => {
                                            const m = approvers.find(a => a.id === rmId);
                                            return (
                                                <Text key={rmId} style={styles.approverTagText}>
                                                    • Level {idx + 1}: <Text style={{ fontWeight: '700' }}>{m ? m.fullName : rmId}</Text> {m ? `(${m.role})` : ''}
                                                </Text>
                                            );
                                        })}
                                    </View>
                                ) : isSuperAdminRole ? (
                                    <View style={[styles.approverTagBox, { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }]}>
                                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#166534' }}>
                                            ⚡ Super Admin: Auto-Approved (0 Approval Levels Required)
                                        </Text>
                                    </View>
                                ) : null}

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
                            {/* 1. ROLE SELECTION WITH MULTI-SELECT DROPDOWN */}
                            <View style={styles.roleHeaderRow}>
                                <Text style={styles.sectionHeading}>ACCOUNT ROLES (MULTI-SELECT) *</Text>
                                <View style={styles.roleCountPill}>
                                    <Text style={styles.roleCountPillText}>
                                        {selectedRoles.length} {selectedRoles.length === 1 ? 'ROLE' : 'ROLES'} SELECTED
                                    </Text>
                                </View>
                            </View>

                            {/* DROPDOWN TRIGGER BOX */}
                            <TouchableOpacity
                                style={[styles.dropdownBox, roleDropdownOpen && styles.dropdownBoxOpen]}
                                onPress={() => setRoleDropdownOpen(!roleDropdownOpen)}
                                activeOpacity={0.8}
                            >
                                <View style={styles.dropdownTriggerLeft}>
                                    <View style={styles.selectedPillsContainer}>
                                        {selectedRoles.map(r => (
                                            <View key={r} style={styles.activeRolePill}>
                                                <Text style={styles.activeRolePillText}>{r}</Text>
                                                {selectedRoles.length > 1 && (
                                                    <TouchableOpacity
                                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                        onPress={() => toggleRole(r)}
                                                    >
                                                        <Text style={styles.activeRolePillRemove}>✕</Text>
                                                    </TouchableOpacity>
                                                )}
                                            </View>
                                        ))}
                                    </View>
                                    <Text style={styles.dropdownActionHint}>
                                        {roleDropdownOpen ? '▲ Tap to collapse role dropdown' : '▼ Tap to open dropdown & select multiple roles'}
                                    </Text>
                                </View>
                                <View style={styles.chevronContainer}>
                                    <Text style={styles.chevronIcon}>{roleDropdownOpen ? '▲' : '▼'}</Text>
                                </View>
                            </TouchableOpacity>

                            {/* EXPANDABLE DROPDOWN MENU */}
                            {roleDropdownOpen && (
                                <View style={styles.dropdownMenuBox}>
                                    <View style={styles.dropdownMenuHeader}>
                                        <Text style={styles.dropdownMenuTitle}>Select One or More Roles</Text>
                                        <TouchableOpacity
                                            style={styles.dropdownDoneBtn}
                                            onPress={() => setRoleDropdownOpen(false)}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={styles.dropdownDoneBtnText}>Done ✓</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <View style={styles.dropdownList}>
                                        {roles.map(role => {
                                            const isChecked = selectedRoles.includes(role);
                                            return (
                                                <TouchableOpacity
                                                    key={role}
                                                    style={[styles.dropdownOptionRow, isChecked && styles.dropdownOptionRowChecked]}
                                                    onPress={() => toggleRole(role)}
                                                    activeOpacity={0.7}
                                                >
                                                    <View style={[styles.checkboxBox, isChecked && styles.checkboxBoxChecked]}>
                                                        {isChecked && <Text style={styles.checkboxCheckmark}>✓</Text>}
                                                    </View>
                                                    <View style={{ flex: 1, marginLeft: 10 }}>
                                                        <Text style={[styles.dropdownOptionText, isChecked && styles.dropdownOptionTextChecked]}>
                                                            {role}
                                                        </Text>
                                                        <Text style={styles.dropdownOptionSub}>
                                                            {DEFAULT_ROLES.includes(role) ? 'System Default Role' : 'Granular Custom Role'}
                                                        </Text>
                                                    </View>
                                                    {isChecked && (
                                                        <View style={styles.optionAssignedBadge}>
                                                            <Text style={styles.optionAssignedBadgeText}>ASSIGNED</Text>
                                                        </View>
                                                    )}
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>
                            )}

                            {/* 2. MULTI-LEVEL REPORTING MANAGERS APPROVAL HIERARCHY */}
                            {isSuperAdminRole ? (
                                <View style={styles.noApproverNote}>
                                    <Text style={styles.noApproverEmoji}>⚡</Text>
                                    <View style={{ flex: 1 }}>
                                        <Text style={{ fontSize: 13, fontWeight: '700', color: '#166534' }}>Super Admin: Zero Approvals Required</Text>
                                        <Text style={styles.noApproverText}>
                                            Super Admin leave requests are auto-approved directly. No reporting managers needed.
                                        </Text>
                                    </View>
                                </View>
                            ) : (
                                <View style={styles.approverContainer}>
                                    <View style={styles.approverHeaderRow}>
                                        <Text style={styles.approverSectionTitle}>APPROVAL WORKFLOW (1 TO 3 RMs) *</Text>
                                        <View style={styles.requiredBadge}>
                                            <Text style={styles.requiredBadgeText}>{selectedRmIds.length} OF 3 CONFIGURED</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.approverHint}>
                                        Sequential approval: Level 1 must allow before advancing to Level 2, then Level 3 for final approval.
                                    </Text>

                                    {selectedRmIds.map((rmId, idx) => {
                                        const approver = approvers.find(a => a.id === rmId);
                                        const isLevel1 = idx === 0;
                                        const levelLabel = `LEVEL ${idx + 1} APPROVER${isLevel1 ? ' (PRIMARY)' : idx === selectedRmIds.length - 1 ? ' (FINAL)' : ''}`;

                                        return (
                                            <View key={idx} style={{ marginBottom: 10 }}>
                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#0284c7' }}>{levelLabel}</Text>
                                                    {!isLevel1 && (
                                                        <TouchableOpacity onPress={() => handleRemoveRmLevel(idx)}>
                                                            <Text style={{ fontSize: 11, color: '#ef4444', fontWeight: '600' }}>✕ Remove Level</Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                                <TouchableOpacity
                                                    style={styles.approverSelectorBtn}
                                                    onPress={() => openRmPickerForLevel(idx)}
                                                    activeOpacity={0.8}
                                                >
                                                    <View style={{ flex: 1 }}>
                                                        {approver ? (
                                                            <>
                                                                <Text style={styles.selectedApproverName}>{approver.fullName}</Text>
                                                                <Text style={styles.selectedApproverMeta}>
                                                                    {approver.employeeCode} · {approver.role} ({approver.department})
                                                                </Text>
                                                            </>
                                                        ) : (
                                                            <Text style={styles.placeholderApproverText}>Select approver for Level {idx + 1}...</Text>
                                                        )}
                                                    </View>
                                                    <Text style={styles.chevronDown}>▼ Change</Text>
                                                </TouchableOpacity>
                                            </View>
                                        );
                                    })}

                                    {selectedRmIds.length < 3 && (
                                        <TouchableOpacity
                                            style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                backgroundColor: '#f0fdf4',
                                                borderWidth: 1,
                                                borderColor: '#bbf7d0',
                                                borderRadius: 8,
                                                paddingVertical: 10,
                                                marginTop: 4,
                                            }}
                                            onPress={handleAddRmLevel}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={{ color: '#16a34a', fontSize: 13, fontWeight: '700' }}>
                                                + Add Level {selectedRmIds.length + 1} Reporting Manager
                                            </Text>
                                        </TouchableOpacity>
                                    )}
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
                                            onFocus={() => scrollToInput(300)}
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
                                onFocus={() => scrollToInput(480)}
                            />

                            <Text style={styles.inputLabel}>LOCATION</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g. Noida, Gurgaon, Remote"
                                placeholderTextColor="#9ca3af"
                                value={location}
                                onChangeText={setLocation}
                                onFocus={() => scrollToInput()}
                            />

                            <View style={styles.row}>
                                <View style={{ flex: 1, marginRight: 8 }}>
                                    <DatePickerField
                                        label="JOINING DATE"
                                        value={joiningDate}
                                        onChange={setJoiningDate}
                                        required={true}
                                    />
                                </View>

                                <View style={{ flex: 1, marginLeft: 8 }}>
                                    <DatePickerField
                                        label="DATE OF BIRTH (OPTIONAL)"
                                        value={dateOfBirth}
                                        onChange={setDateOfBirth}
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
                                    <Text style={styles.submitBtnText}>
                                        Create Account ({selectedRoles.join(' + ')})
                                    </Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}
                </ScrollView>
            </KeyboardAvoidingView>

            {/* APPROVER PICKER MODAL */}
            <Modal
                visible={approverModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setApproverModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <Text style={styles.modalTitle}>
                            Select Level {activePickingLevel !== null ? activePickingLevel + 1 : 1} Reporting Manager
                        </Text>
                        <Text style={styles.modalSub}>Choose from verified managers and management approvers</Text>

                        {loadingApprovers ? (
                            <ActivityIndicator size="large" color="#2563eb" style={{ marginVertical: 30 }} />
                        ) : approvers.length === 0 ? (
                            <Text style={styles.emptyText}>No approvers found.</Text>
                        ) : (
                            <ScrollView style={{ maxHeight: 340 }}>
                                {approvers.map(a => {
                                    const isSelectedAtThisLevel = activePickingLevel !== null && selectedRmIds[activePickingLevel] === a.id;
                                    const isSelectedAtOtherLevel = selectedRmIds.includes(a.id) && !isSelectedAtThisLevel;
                                    const existingLevelIndex = selectedRmIds.indexOf(a.id);

                                    return (
                                        <TouchableOpacity
                                            key={a.id}
                                            style={[
                                                styles.approverOption,
                                                isSelectedAtThisLevel && styles.approverOptionActive,
                                                isSelectedAtOtherLevel && { opacity: 0.5 },
                                            ]}
                                            disabled={isSelectedAtOtherLevel}
                                            onPress={() => handleSelectRm(a.id)}
                                            activeOpacity={0.7}
                                        >
                                            <View style={{ flex: 1 }}>
                                                <Text style={[styles.approverOptionName, isSelectedAtThisLevel && { color: '#1d4ed8' }]}>
                                                    {a.fullName}
                                                </Text>
                                                <Text style={styles.approverOptionRole}>
                                                    {a.employeeCode} · {a.role} ({a.department})
                                                </Text>
                                                {isSelectedAtOtherLevel && (
                                                    <Text style={{ fontSize: 11, color: '#f59e0b', fontWeight: '600', marginTop: 2 }}>
                                                        Already selected for Level {existingLevelIndex + 1}
                                                    </Text>
                                                )}
                                            </View>
                                            {isSelectedAtThisLevel && <Text style={styles.checkMark}>✓</Text>}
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
    roleHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 14,
        marginBottom: 8,
    },
    roleCountPill: {
        backgroundColor: '#dbeafe',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
    },
    roleCountPillText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#1e40af',
        letterSpacing: 0.5,
    },
    dropdownBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderWidth: 1.5,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 8,
    },
    dropdownBoxOpen: {
        borderColor: '#2563eb',
        backgroundColor: '#f8faff',
    },
    dropdownTriggerLeft: {
        flex: 1,
    },
    selectedPillsContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 4,
    },
    activeRolePill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#93c5fd',
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 6,
    },
    activeRolePillText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1d4ed8',
        marginRight: 4,
    },
    activeRolePillRemove: {
        fontSize: 11,
        fontWeight: '800',
        color: '#3b82f6',
        paddingHorizontal: 2,
    },
    dropdownActionHint: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    chevronContainer: {
        marginLeft: 10,
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    chevronIcon: {
        fontSize: 12,
        color: '#1e293b',
        fontWeight: '800',
    },
    dropdownMenuBox: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
        borderRadius: 10,
        marginBottom: 12,
        overflow: 'hidden',
    },
    dropdownMenuHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        backgroundColor: '#eff6ff',
        borderBottomWidth: 1,
        borderBottomColor: '#dbeafe',
    },
    dropdownMenuTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1e40af',
    },
    dropdownDoneBtn: {
        backgroundColor: '#2563eb',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
    },
    dropdownDoneBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#ffffff',
    },
    dropdownList: {
        padding: 6,
    },
    dropdownOptionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 6,
        marginBottom: 4,
    },
    dropdownOptionRowChecked: {
        backgroundColor: '#f0f7ff',
    },
    checkboxBox: {
        width: 20,
        height: 20,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#94a3b8',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ffffff',
    },
    checkboxBoxChecked: {
        backgroundColor: '#2563eb',
        borderColor: '#2563eb',
    },
    checkboxCheckmark: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '900',
    },
    dropdownOptionText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#1e293b',
    },
    dropdownOptionTextChecked: {
        color: '#1d4ed8',
        fontWeight: '700',
    },
    dropdownOptionSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    optionAssignedBadge: {
        backgroundColor: '#dbeafe',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    optionAssignedBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#1e40af',
    },
    credRolePill: {
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 4,
    },
    credRolePillText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1d4ed8',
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
        backgroundColor: '#09090b',
        borderColor: '#09090b',
    },
    roleChipText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#3f3f46',
    },
    roleChipTextActive: {
        fontWeight: '700',
        color: '#ffffff',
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
        backgroundColor: '#09090b',
        borderColor: '#09090b',
    },
    deptChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#52525b',
    },
    deptChipTextActive: {
        color: '#ffffff',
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

