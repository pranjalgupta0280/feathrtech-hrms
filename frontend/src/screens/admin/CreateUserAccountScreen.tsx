import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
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
    Keyboard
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
        <SafeAreaView className="flex-1" style={inlineStyles.safeArea}>
            {/* Header */}
            <View className="flex-row items-center justify-between px-[16px] py-[12px] border-b" style={inlineStyles.header}>
                <View className="flex-row items-center">
                    <TouchableOpacity
                        className="mr-[12px] py-[5px] px-[9px] rounded-[6px] bg-[#f4f4f5]"
                        onPress={() => navigation.goBack()}
                        activeOpacity={0.7}
                    >
                        <Text className="text-[14px] font-semibold text-[#18181b]">‹ Back</Text>
                    </TouchableOpacity>
                    <View>
                        <Text className="text-[18px] font-bold text-[#09090b]">Create Account</Text>
                        <Text className="text-[12px] text-[#71717a] mt-[1px]">Super Admin Account Provisioning</Text>
                    </View>
                </View>
            </View>

            <KeyboardAvoidingView
                className="flex-1"
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
            >
                <ScrollView
                    ref={scrollViewRef}
                    className="flex-1"
                    contentContainerClassName={["px-[16px] py-[16px] pb-[50px]", ''].filter(Boolean).join(' ')} style={[undefined, { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 100 : 160 }].filter(Boolean)}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* SUCCESS CARD VIEW */}
                    {createdAccountResult ? (
                        <View className="bg-[#ffffff] rounded-[16px] p-[20px] border border-[#bbf7d0] items-center mt-[10px]">
                            <View className="w-[50px] h-[50px] rounded-[25px] bg-[#dcfce7] items-center justify-center mb-[12px]">
                                <Text className="text-[24px] text-[#16a34a] font-extrabold">✓</Text>
                            </View>
                            <Text className="text-[18px] font-extrabold text-[#0f172a] mb-[4px]">Account Provisioned!</Text>
                            <Text className="text-[13px] text-[#64748b] text-center leading-[18px] mb-[16px]">
                                The account has been created with temporary credentials. The user can change their password anytime after login.
                            </Text>

                            <View className="w-[100%] bg-[#f8fafc] rounded-[10px] border border-[#e2e8f0] px-[14px] py-[8px] mb-[14px]">
                                <View className="flex-row justify-between items-center py-[8px] border-b border-b-[#f1f5f9]">
                                    <Text className="text-[11px] font-bold text-[#64748b]">EMPLOYEE ID</Text>
                                    <Text className="text-[13px] font-semibold text-[#0f172a]">{createdAccountResult.user?.employeeCode}</Text>
                                </View>

                                <View className="flex-row justify-between items-center py-[8px] border-b border-b-[#f1f5f9]">
                                    <Text className="text-[11px] font-bold text-[#64748b]">FULL NAME</Text>
                                    <Text className="text-[13px] font-semibold text-[#0f172a]">{createdAccountResult.user?.fullName}</Text>
                                </View>

                                <View className={["flex-row justify-between items-center py-[8px] border-b border-b-[#f1f5f9]", "items-start"].filter(Boolean).join(' ')}>
                                    <Text className={["text-[11px] font-bold text-[#64748b]", "mt-[4px]"].filter(Boolean).join(' ')}>ASSIGNED ROLES</Text>
                                    <View className="flex-1 flex-row flex-wrap justify-end gap-[4px]">
                                        {(createdAccountResult.user?.roles || [createdAccountResult.user?.role]).map((r: string) => (
                                            <View key={r} className="bg-[#eff6ff] border border-[#bfdbfe] px-[8px] py-[2px] rounded-[4px]">
                                                <Text className="text-[12px] font-bold text-[#1d4ed8]">{r}</Text>
                                            </View>
                                        ))}
                                    </View>
                                </View>

                                <View className="flex-row justify-between items-center py-[8px] border-b border-b-[#f1f5f9]">
                                    <Text className="text-[11px] font-bold text-[#64748b]">LOGIN EMAIL</Text>
                                    <Text className="text-[13px] font-semibold text-[#0f172a]">{createdAccountResult.user?.email}</Text>
                                </View>

                                <View className={["flex-row justify-between items-center py-[8px] border-b border-b-[#f1f5f9]", (!createdAccountResult.user?.dateOfBirth ? "border-b-0" : '')].filter(Boolean).join(' ')}>
                                    <Text className="text-[11px] font-bold text-[#64748b]">TEMP PASSWORD</Text>
                                    <Text className={["text-[13px] font-semibold text-[#0f172a]", "text-[#b91c1c] font-bold"].filter(Boolean).join(' ')} style={[undefined, inlineStyles.credPassword].filter(Boolean)}>
                                        {createdAccountResult.temporaryPassword}
                                    </Text>
                                </View>

                                {createdAccountResult.user?.dateOfBirth && (
                                    <View className={["flex-row justify-between items-center py-[8px] border-b border-b-[#f1f5f9]", "border-b-0"].filter(Boolean).join(' ')}>
                                        <Text className="text-[11px] font-bold text-[#64748b]">BIRTHDAY</Text>
                                        <Text className="text-[13px] font-semibold text-[#0f172a]">🎂 {createdAccountResult.user.dateOfBirth}</Text>
                                    </View>
                                )}
                            </View>

                            {
                                createdAccountResult.user?.reportingManagerIds && createdAccountResult.user.reportingManagerIds.length > 0 ? (
                                    <View className="bg-[#eff6ff] rounded-[8px] px-[12px] py-[8px] w-[100%] mb-[16px]">
                                        <Text className="text-[12px] font-bold text-[#1e40af] mb-[4px]">
                                            👥 Approval Hierarchy ({createdAccountResult.user.reportingManagerIds.length} Sequential Levels):
                                        </Text>
                                        {createdAccountResult.user.reportingManagerIds.map((rmId: string, idx: number) => {
                                            const m = approvers.find(a => a.id === rmId);
                                            return (
                                                <Text key={rmId} className="text-[12px] text-[#1e40af] text-center">
                                                    • Level {idx + 1}: <Text className="font-bold">{m ? m.fullName : rmId}</Text> {m ? `(${m.role})` : ''}
                                                </Text>
                                            );
                                        })}
                                    </View>
                                ) : isSuperAdminRole ? (
                                    <View className={["bg-[#eff6ff] rounded-[8px] px-[12px] py-[8px] w-[100%] mb-[16px]", "bg-[#f0fdf4] border-[#bbf7d0]"].filter(Boolean).join(' ')}>
                                        <Text className="text-[12px] font-bold text-[#166534]">
                                            ⚡ Super Admin: Auto-Approved (0 Approval Levels Required)
                                        </Text>
                                    </View>
                                ) : null}

                            <View className="w-[100%] flex-row gap-[10px]">
                                <TouchableOpacity
                                    className={["flex-1 py-[12px] rounded-[8px] items-center justify-center", "border border-[#2563eb] bg-[#ffffff]"].filter(Boolean).join(' ')}
                                    onPress={handleCreateAnother}
                                    activeOpacity={0.7}
                                >
                                    <Text className="text-[#2563eb] text-[13px] font-semibold">+ Create Another Account</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className={["flex-1 py-[12px] rounded-[8px] items-center justify-center", "bg-[#18181b]"].filter(Boolean).join(' ')}
                                    onPress={() => navigation.navigate('AdminHub', { initialTab: 'directory' })}
                                    activeOpacity={0.7}
                                >
                                    <Text className="text-[#ffffff] text-[13px] font-bold">View Directory</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : (
                        /* FORM VIEW */
                        <View>
                            {/* 1. ROLE SELECTION WITH MULTI-SELECT DROPDOWN */}
                            <View className="flex-row items-center justify-between mt-[14px] mb-[8px]">
                                <Text className="text-[11px] font-bold text-[#71717a] tracking-[0.8px] mt-[14px] mb-[8px]">ACCOUNT ROLES (MULTI-SELECT) *</Text>
                                <View className="bg-[#dbeafe] px-[8px] py-[2px] rounded-[12px]">
                                    <Text className="text-[10px] font-extrabold text-[#1e40af] tracking-[0.5px]">
                                        {selectedRoles.length} {selectedRoles.length === 1 ? 'ROLE' : 'ROLES'} SELECTED
                                    </Text>
                                </View>
                            </View>

                            {/* DROPDOWN TRIGGER BOX */}
                            <TouchableOpacity
                                className={["flex-row items-center justify-between bg-[#ffffff] border-[1.5px] border-[#cbd5e1] rounded-[10px] px-[12px] py-[10px] mb-[8px]", (roleDropdownOpen ? "border-[#2563eb] bg-[#f8faff]" : '')].filter(Boolean).join(' ')}
                                onPress={() => setRoleDropdownOpen(!roleDropdownOpen)}
                                activeOpacity={0.8}
                            >
                                <View className="flex-1">
                                    <View className="flex-row flex-wrap gap-[6px] mb-[4px]">
                                        {selectedRoles.map(r => (
                                            <View key={r} className="flex-row items-center bg-[#eff6ff] border border-[#93c5fd] py-[4px] px-[8px] rounded-[6px]">
                                                <Text className="text-[12px] font-bold text-[#1d4ed8] mr-[4px]">{r}</Text>
                                                {selectedRoles.length > 1 && (
                                                    <TouchableOpacity
                                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                        onPress={() => toggleRole(r)}
                                                    >
                                                        <Text className="text-[11px] font-extrabold text-[#3b82f6] px-[2px]">✕</Text>
                                                    </TouchableOpacity>
                                                )}
                                            </View>
                                        ))}
                                    </View>
                                    <Text className="text-[11px] text-[#64748b] mt-[2px]">
                                        {roleDropdownOpen ? '▲ Tap to collapse role dropdown' : '▼ Tap to open dropdown & select multiple roles'}
                                    </Text>
                                </View>
                                <View className="ml-[10px] w-[28px] h-[28px] rounded-[14px] bg-[#f1f5f9] items-center justify-center">
                                    <Text className="text-[12px] text-[#1e293b] font-extrabold">{roleDropdownOpen ? '▲' : '▼'}</Text>
                                </View>
                            </TouchableOpacity>

                            {/* EXPANDABLE DROPDOWN MENU */}
                            {roleDropdownOpen && (
                                <View className="bg-[#ffffff] border border-[#bfdbfe] rounded-[10px] mb-[12px] overflow-hidden">
                                    <View className="flex-row justify-between items-center px-[14px] py-[8px] bg-[#eff6ff] border-b border-b-[#dbeafe]">
                                        <Text className="text-[12px] font-bold text-[#1e40af]">Select One or More Roles</Text>
                                        <TouchableOpacity
                                            className="bg-[#2563eb] px-[10px] py-[4px] rounded-[6px]"
                                            onPress={() => setRoleDropdownOpen(false)}
                                            activeOpacity={0.7}
                                        >
                                            <Text className="text-[11px] font-bold text-[#ffffff]">Done ✓</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <View className="p-[6px]">
                                        {roles.map(role => {
                                            const isChecked = selectedRoles.includes(role);
                                            return (
                                                <TouchableOpacity
                                                    key={role}
                                                    className={["flex-row items-center py-[8px] px-[10px] rounded-[6px] mb-[4px]", (isChecked ? "bg-[#f0f7ff]" : '')].filter(Boolean).join(' ')}
                                                    onPress={() => toggleRole(role)}
                                                    activeOpacity={0.7}
                                                >
                                                    <View className={["w-[20px] h-[20px] rounded-[4px] border-[1.5px] border-[#94a3b8] items-center justify-center bg-[#ffffff]", (isChecked ? "bg-[#2563eb] border-[#2563eb]" : '')].filter(Boolean).join(' ')}>
                                                        {isChecked && <Text className="text-[#ffffff] text-[12px] font-black">✓</Text>}
                                                    </View>
                                                    <View className="flex-1 ml-[10px]">
                                                        <Text className={["text-[13px] font-semibold text-[#1e293b]", (isChecked ? "text-[#1d4ed8] font-bold" : '')].filter(Boolean).join(' ')}>
                                                            {role}
                                                        </Text>
                                                        <Text className="text-[11px] text-[#64748b] mt-[1px]">
                                                            {DEFAULT_ROLES.includes(role) ? 'System Default Role' : 'Granular Custom Role'}
                                                        </Text>
                                                    </View>
                                                    {isChecked && (
                                                        <View className="bg-[#dbeafe] px-[6px] py-[2px] rounded-[4px]">
                                                            <Text className="text-[9px] font-extrabold text-[#1e40af]">ASSIGNED</Text>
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
                                <View className="flex-row items-center bg-[#fafafa] rounded-[8px] px-[12px] py-[10px] my-[8px] border border-[#e4e4e7]">
                                    <Text className="text-[16px] mr-[8px]">⚡</Text>
                                    <View className="flex-1">
                                        <Text className="text-[13px] font-bold text-[#166534]">Super Admin: Zero Approvals Required</Text>
                                        <Text className="text-[12px] text-[#52525b] flex-1">
                                            Super Admin leave requests are auto-approved directly. No reporting managers needed.
                                        </Text>
                                    </View>
                                </View>
                            ) : (
                                <View className="bg-[#f8faff] rounded-[12px] p-[12px] my-[10px] border border-[#bfdbfe]">
                                    <View className="flex-row items-center justify-between mb-[4px]">
                                        <Text className="text-[11px] font-bold text-[#1e40af] flex-1">APPROVAL WORKFLOW (1 TO 3 RMs) *</Text>
                                        <View className="bg-[#dbeafe] px-[6px] py-[2px] rounded-[4px]">
                                            <Text className="text-[9px] font-extrabold text-[#1e40af]">{selectedRmIds.length} OF 3 CONFIGURED</Text>
                                        </View>
                                    </View>
                                    <Text className="text-[12px] text-[#475569] mb-[10px] leading-[16px]">
                                        Sequential approval: Level 1 must allow before advancing to Level 2, then Level 3 for final approval.
                                    </Text>

                                    {selectedRmIds.map((rmId, idx) => {
                                        const approver = approvers.find(a => a.id === rmId);
                                        const isLevel1 = idx === 0;
                                        const levelLabel = `LEVEL ${idx + 1} APPROVER${isLevel1 ? ' (PRIMARY)' : idx === selectedRmIds.length - 1 ? ' (FINAL)' : ''}`;

                                        return (
                                            <View key={idx} className="mb-[10px]">
                                                <View className="flex-row justify-between items-center mb-[4px]">
                                                    <Text className="text-[11px] font-bold text-[#0284c7]">{levelLabel}</Text>
                                                    {!isLevel1 && (
                                                        <TouchableOpacity onPress={() => handleRemoveRmLevel(idx)}>
                                                            <Text className="text-[11px] text-[#ef4444] font-semibold">✕ Remove Level</Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                                <TouchableOpacity
                                                    className="flex-row items-center bg-[#ffffff] border border-[#93c5fd] rounded-[8px] px-[12px] py-[10px]"
                                                    onPress={() => openRmPickerForLevel(idx)}
                                                    activeOpacity={0.8}
                                                >
                                                    <View className="flex-1">
                                                        {approver ? (
                                                            <>
                                                                <Text className="text-[14px] font-bold text-[#0f172a]">{approver.fullName}</Text>
                                                                <Text className="text-[12px] text-[#64748b] mt-[2px]">
                                                                    {approver.employeeCode} · {approver.role} ({approver.department})
                                                                </Text>
                                                            </>
                                                        ) : (
                                                            <Text className="text-[13px] text-[#94a3b8]">Select approver for Level {idx + 1}...</Text>
                                                        )}
                                                    </View>
                                                    <Text className="text-[12px] text-[#2563eb] ml-[8px]">▼ Change</Text>
                                                </TouchableOpacity>
                                            </View>
                                        );
                                    })}

                                    {selectedRmIds.length < 3 && (
                                        <TouchableOpacity
                                            className="flex-row items-center justify-center bg-[#f0fdf4] border border-[#bbf7d0] rounded-[8px] py-[10px] mt-[4px]"
                                            onPress={handleAddRmLevel}
                                            activeOpacity={0.8}
                                        >
                                            <Text className="text-[#16a34a] text-[13px] font-bold">
                                                + Add Level {selectedRmIds.length + 1} Reporting Manager
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            )}

                            {/* 3. BASIC CREDENTIALS */}
                            <Text className="text-[11px] font-bold text-[#71717a] tracking-[0.8px] mt-[14px] mb-[8px]">LOGIN CREDENTIALS & IDENTITY</Text>

                            <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[10px]">FULL NAME *</Text>
                            <TextInput
                                className="bg-[#ffffff] border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b]"
                                placeholder="e.g. Aarav Mehta, Ananya Sharma"
                                placeholderTextColor="#9ca3af"
                                value={fullName}
                                onChangeText={setFullName}
                            />

                            <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[10px]">WORK EMAIL (LOGIN ID) *</Text>
                            <TextInput
                                className="bg-[#ffffff] border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b]"
                                placeholder="e.g. name@feathrtech.internal"
                                placeholderTextColor="#9ca3af"
                                value={email}
                                onChangeText={setEmail}
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />

                            <View className="flex-row">
                                <View className="flex-1 mr-[8px]">
                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[10px]">EMPLOYEE ID *</Text>
                                    <TextInput
                                        className="bg-[#ffffff] border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b]"
                                        value={employeeCode}
                                        onChangeText={setEmployeeCode}
                                        autoCapitalize="characters"
                                    />
                                </View>

                                <View className="flex-1 ml-[8px]">
                                    <View className="flex-row justify-between items-center mt-[10px] mb-[4px]">
                                        <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[10px]">TEMP PASSWORD *</Text>
                                        <TouchableOpacity onPress={handleGeneratePassword}>
                                            <Text className="text-[11px] font-bold text-[#2563eb]">🎲 Generate</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <View className="flex-row items-center bg-[#ffffff] border border-[#e4e4e7] rounded-[8px]">
                                        <TextInput
                                            className="flex-1 px-[12px] py-[9px] text-[14px] text-[#09090b]"
                                            value={tempPassword}
                                            onChangeText={setTempPassword}
                                            secureTextEntry={!showPassword}
                                            autoCapitalize="none"
                                            onFocus={() => scrollToInput(300)}
                                        />
                                        <TouchableOpacity
                                            className="px-[10px]"
                                            onPress={() => setShowPassword(!showPassword)}
                                        >
                                            <Text className="text-[13px]">{showPassword ? '🙈' : '👁️'}</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            </View>
                            <Text className="text-[11px] text-[#71717a] mt-[5px] leading-[15px]">
                                Temporary password is sent to the user. They can change it in More → Profile after initial login.
                            </Text>

                            {/* 4. HR DETAILS */}
                            <Text className="text-[11px] font-bold text-[#71717a] tracking-[0.8px] mt-[14px] mb-[8px]">ORGANIZATIONAL DETAILS</Text>

                            <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[10px]">DEPARTMENT</Text>
                            <View className="flex-row flex-wrap gap-[6px] mb-[4px]">
                                {DEPARTMENTS.slice(0, 4).map(d => (
                                    <TouchableOpacity
                                        key={d}
                                        className={["px-[10px] py-[6px] rounded-[6px] bg-[#f4f4f5] border border-[#e4e4e7]", (department === d ? "bg-[#eff6ff] border-[#93c5fd]" : '')].filter(Boolean).join(' ')}
                                        onPress={() => setDepartment(d)}
                                    >
                                        <Text className={["text-[12px] text-[#52525b]", (department === d ? "text-[#1d4ed8] font-bold" : '')].filter(Boolean).join(' ')}>
                                            {d}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[10px]">DESIGNATION</Text>
                            <TextInput
                                className="bg-[#ffffff] border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b]"
                                value={designation}
                                onChangeText={setDesignation}
                                onFocus={() => scrollToInput(480)}
                            />

                            <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[10px]">LOCATION</Text>
                            <TextInput
                                className="bg-[#ffffff] border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b]"
                                placeholder="e.g. Noida, Gurgaon, Remote"
                                placeholderTextColor="#9ca3af"
                                value={location}
                                onChangeText={setLocation}
                                onFocus={() => scrollToInput()}
                            />

                            <View className="flex-row">
                                <View className="flex-1 mr-[8px]">
                                    <DatePickerField
                                        label="JOINING DATE"
                                        value={joiningDate}
                                        onChange={setJoiningDate}
                                        required={true}
                                    />
                                </View>

                                <View className="flex-1 ml-[8px]">
                                    <DatePickerField
                                        label="DATE OF BIRTH (OPTIONAL)"
                                        value={dateOfBirth}
                                        onChange={setDateOfBirth}
                                    />
                                </View>
                            </View>

                            {/* SUBMIT BUTTON */}
                            <TouchableOpacity
                                className={["bg-[#18181b] rounded-[10px] py-[14px] items-center justify-center mt-[24px]", (submitting ? "opacity-[0.7px]" : '')].filter(Boolean).join(' ')}
                                onPress={handleCreateAccount}
                                disabled={submitting}
                                activeOpacity={0.8}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <Text className="text-[15px] font-bold text-[#ffffff]">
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
                <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center items-center p-[16px]">
                    <View className="w-[100%] max-w-[440px] bg-[#ffffff] rounded-[16px] p-[18px]">
                        <Text className="text-[16px] font-bold text-[#09090b]">
                            Select Level {activePickingLevel !== null ? activePickingLevel + 1 : 1} Reporting Manager
                        </Text>
                        <Text className="text-[12px] text-[#71717a] mt-[2px] mb-[14px]">Choose from verified managers and management approvers</Text>

                        {loadingApprovers ? (
                            <ActivityIndicator size="large" color="#2563eb" className="my-[30px]" />
                        ) : approvers.length === 0 ? (
                            <Text className="text-[13px] text-[#71717a] text-center my-[20px]">No approvers found.</Text>
                        ) : (
                            <ScrollView className="max-h-[340px]">
                                {approvers.map(a => {
                                    const isSelectedAtThisLevel = activePickingLevel !== null && selectedRmIds[activePickingLevel] === a.id;
                                    const isSelectedAtOtherLevel = selectedRmIds.includes(a.id) && !isSelectedAtThisLevel;
                                    const existingLevelIndex = selectedRmIds.indexOf(a.id);

                                    return (
                                        <TouchableOpacity
                                            key={a.id}
                                            className={["flex-row items-center py-[10px] px-[12px] rounded-[8px] border border-[#e4e4e7] mb-[8px] bg-[#fafafa]", (isSelectedAtThisLevel ? "border-[#2563eb] bg-[#eff6ff]" : ''), (isSelectedAtOtherLevel ? "opacity-[0.5px]" : '')].filter(Boolean).join(' ')}
                                            disabled={isSelectedAtOtherLevel}
                                            onPress={() => handleSelectRm(a.id)}
                                            activeOpacity={0.7}
                                        >
                                            <View className="flex-1">
                                                <Text className={["text-[14px] font-bold text-[#09090b]", (isSelectedAtThisLevel ? "text-[#1d4ed8]" : '')].filter(Boolean).join(' ')}>
                                                    {a.fullName}
                                                </Text>
                                                <Text className="text-[12px] text-[#71717a] mt-[2px]">
                                                    {a.employeeCode} · {a.role} ({a.department})
                                                </Text>
                                                {isSelectedAtOtherLevel && (
                                                    <Text className="text-[11px] text-[#f59e0b] font-semibold mt-[2px]">
                                                        Already selected for Level {existingLevelIndex + 1}
                                                    </Text>
                                                )}
                                            </View>
                                            {isSelectedAtThisLevel && <Text className="text-[16px] font-extrabold text-[#2563eb] ml-[8px]">✓</Text>}
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        )}

                        <TouchableOpacity
                            className="mt-[10px] py-[10px] rounded-[8px] bg-[#f4f4f5] items-center"
                            onPress={() => setApproverModalVisible(false)}
                        >
                            <Text className="text-[13px] font-semibold text-[#52525b]">Close</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const inlineStyles: Record<string, any> = {
    "safeArea": { backgroundColor: colors.background },
    "header": { backgroundColor: colors.surface, borderColor: colors.border },
    "credPassword": { fontFamily: 'monospace' }
};

