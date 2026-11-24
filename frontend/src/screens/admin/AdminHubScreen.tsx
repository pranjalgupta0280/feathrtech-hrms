import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
    TextInput,
    Switch,
    Modal,
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';
import DatePickerField from '../../components/DatePickerField';

type AdminHubTab = 'policies' | 'directory' | 'roles' | 'operations' | 'settings';

const ALL_WEEK_DAYS = [
    { key: 'Monday', short: 'Mon' },
    { key: 'Tuesday', short: 'Tue' },
    { key: 'Wednesday', short: 'Wed' },
    { key: 'Thursday', short: 'Thu' },
    { key: 'Friday', short: 'Fri' },
    { key: 'Saturday', short: 'Sat' },
    { key: 'Sunday', short: 'Sun' },
];

export default function AdminHubScreen({ navigation, route }: { navigation: any; route?: any }) {
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [activeTab, setActiveTab] = useState<AdminHubTab>(route?.params?.initialTab || 'policies');
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        AsyncStorage.getItem('user').then(raw => {
            if (raw) setCurrentUser(JSON.parse(raw));
        });
        apiClient.get('/auth/me').then(res => {
            if (res.data?.user) {
                setCurrentUser(res.data.user);
                AsyncStorage.setItem('user', JSON.stringify(res.data.user));
            }
        }).catch(() => { });
    }, []);

    // Tab & Feature Permissions
    const canViewPolicies = useMemo(() => {
        return isSuperAdmin(currentUser) || currentUser?.role === 'HR Admin' || hasPermission(currentUser, 'leave.manage_types');
    }, [currentUser]);

    const canViewDirectory = useMemo(() => {
        return (
            isSuperAdmin(currentUser) ||
            currentUser?.role === 'HR Admin' ||
            hasPermission(currentUser, ['user.view_directory', 'user.create', 'user.edit_profile'])
        );
    }, [currentUser]);

    const canViewRoles = useMemo(() => {
        return (
            isSuperAdmin(currentUser) ||
            hasPermission(currentUser, ['role.view', 'role.edit', 'role.create', 'role.assign_permissions'])
        );
    }, [currentUser]);

    const canViewOperations = useMemo(() => {
        return isSuperAdmin(currentUser) || currentUser?.role === 'HR Admin' || hasPermission(currentUser, 'leave.adjust_balance');
    }, [currentUser]);

    const canViewSettings = useMemo(() => {
        return isSuperAdmin(currentUser) || currentUser?.role === 'HR Admin';
    }, [currentUser]);

    const canCreateUser = useMemo(() => {
        return isSuperAdmin(currentUser) || currentUser?.role === 'HR Admin' || hasPermission(currentUser, 'user.create');
    }, [currentUser]);

    const canAssignRoles = useMemo(() => {
        return isSuperAdmin(currentUser) || hasPermission(currentUser, 'role.assign_to_user');
    }, [currentUser]);

    const canEditPermissions = useMemo(() => {
        return isSuperAdmin(currentUser) || hasPermission(currentUser, 'user.edit_permissions');
    }, [currentUser]);

    const canCreateRole = useMemo(() => {
        return isSuperAdmin(currentUser) || hasPermission(currentUser, 'role.create');
    }, [currentUser]);

    const canEditRole = useMemo(() => {
        return isSuperAdmin(currentUser) || hasPermission(currentUser, ['role.edit', 'role.assign_permissions']);
    }, [currentUser]);

    const canDeleteRole = useMemo(() => {
        return isSuperAdmin(currentUser) || hasPermission(currentUser, 'role.delete');
    }, [currentUser]);

    // Automatic tab fallback if user does not have permission for the current activeTab
    useEffect(() => {
        if (!currentUser) return;
        if (activeTab === 'roles' && !canViewRoles) {
            if (canViewDirectory) setActiveTab('directory');
            else if (canViewPolicies) setActiveTab('policies');
            else if (canViewOperations) setActiveTab('operations');
            else if (canViewSettings) setActiveTab('settings');
        } else if (activeTab === 'policies' && !canViewPolicies) {
            if (canViewDirectory) setActiveTab('directory');
            else if (canViewRoles) setActiveTab('roles');
            else if (canViewOperations) setActiveTab('operations');
            else if (canViewSettings) setActiveTab('settings');
        }
    }, [currentUser, activeTab, canViewRoles, canViewDirectory, canViewPolicies, canViewOperations, canViewSettings]);

    // Tab 1: Policies, Workflows & Weekly Offs
    const [policies, setPolicies] = useState<any[]>([]);
    const [workflows, setWorkflows] = useState<any[]>([]);
    const [weeklyOffs, setWeeklyOffs] = useState<any[]>([]);
    const [weeklyOffModalVisible, setWeeklyOffModalVisible] = useState(false);
    const [selectedWeeklyOff, setSelectedWeeklyOff] = useState<any>(null);
    const [woLocation, setWoLocation] = useState('');
    const [woSelectedDays, setWoSelectedDays] = useState<string[]>(['Saturday', 'Sunday']);
    const [woPatternNote, setWoPatternNote] = useState('');
    const [woEffectiveFrom, setWoEffectiveFrom] = useState('2026-01-01');
    const [woAlternateSat, setWoAlternateSat] = useState(false);
    const [savingWeeklyOff, setSavingWeeklyOff] = useState(false);

    // Tab 2: HR Directory
    const [employees, setEmployees] = useState<any[]>([]);
    const [employeeSearch, setEmployeeSearch] = useState('');
    const [roleDropdownVisible, setRoleDropdownVisible] = useState(false);
    const [selectedEmployee, setSelectedEmployee] = useState<any>(null);
    const [empModalVisible, setEmpModalVisible] = useState(false);
    const [empDept, setEmpDept] = useState('');
    const [empDesig, setEmpDesig] = useState('');
    const [empLoc, setEmpLoc] = useState('');
    const [empManagerId, setEmpManagerId] = useState('');
    const [empJoining, setEmpJoining] = useState('');
    const [empDOB, setEmpDOB] = useState('');
    const [empActive, setEmpActive] = useState(true);
    const [empRoles, setEmpRoles] = useState<string[]>([]);
    const [empDirectPerms, setEmpDirectPerms] = useState<string[]>([]);
    const [empDirectPermsOpen, setEmpDirectPermsOpen] = useState(false);
    const [empDirectPermSearch, setEmpDirectPermSearch] = useState('');

    // Tab 3: Roles & Granular RBAC
    const [roles, setRoles] = useState<any[]>([]);
    const [groupedPermissions, setGroupedPermissions] = useState<Record<string, any[]>>({});
    const [roleModalVisible, setRoleModalVisible] = useState(false);
    const [isEditingRole, setIsEditingRole] = useState(false);
    const [selectedRoleForEdit, setSelectedRoleForEdit] = useState<any>(null);
    const [roleFormName, setRoleFormName] = useState('');
    const [roleFormDesc, setRoleFormDesc] = useState('');
    const [selectedPermIds, setSelectedPermIds] = useState<string[]>([]);
    const [savingRole, setSavingRole] = useState(false);

    // Tab 4: Operations (Year-End & Imports)
    const [yearEndPreview, setYearEndPreview] = useState<any>(null);
    const [loadingYearEnd, setLoadingYearEnd] = useState(false);
    const [importModalVisible, setImportModalVisible] = useState(false);
    const [importType, setImportType] = useState<'employees' | 'balances' | 'holidays' | 'tasks'>('employees');
    const [importText, setImportText] = useState('');
    const [importResult, setImportResult] = useState<any>(null);

    // Tab 5: Settings
    const [workSettings, setWorkSettings] = useState<any>({
        timeLogLockDay: 'Monday (11:59 PM)',
        dailyTimesheetReminder: true,
        workloadRedThreshold: 100,
    });
    const [notificationTemplates, setNotificationTemplates] = useState<any[]>([]);

    const fetchAllData = useCallback(async () => {
        try {
            setLoading(true);
            const [
                polRes,
                wfRes,
                offRes,
                empRes,
                wsRes,
                notifRes,
                rolesRes,
                permsRes,
            ] = await Promise.all([
                apiClient.get('/admin/leave-policies').catch(() => ({ data: [] })),
                apiClient.get('/admin/approval-workflows').catch(() => ({ data: [] })),
                apiClient.get('/admin/weekly-offs').catch(() => ({ data: [] })),
                apiClient.get('/admin/employees').catch(() => ({ data: [] })),
                apiClient.get('/admin/work-settings').catch(() => ({ data: {} })),
                apiClient.get('/admin/notification-templates').catch(() => ({ data: [] })),
                apiClient.get('/roles').catch(() => ({ data: [] })),
                apiClient.get('/permissions').catch(() => ({ data: { grouped: {} } })),
            ]);

            setPolicies(Array.isArray(polRes.data) ? polRes.data : []);
            setWorkflows(Array.isArray(wfRes.data) ? wfRes.data : []);
            setWeeklyOffs(Array.isArray(offRes.data) ? offRes.data : []);
            setEmployees(Array.isArray(empRes.data) ? empRes.data : []);
            if (wsRes.data && Object.keys(wsRes.data).length > 0) setWorkSettings(wsRes.data);
            setNotificationTemplates(Array.isArray(notifRes.data) ? notifRes.data : []);
            setRoles(Array.isArray(rolesRes.data) ? rolesRes.data : []);
            if (permsRes.data?.modules) {
                setGroupedPermissions(permsRes.data.modules);
            } else if (permsRes.data?.grouped) {
                setGroupedPermissions(permsRes.data.grouped);
            }
        } catch {
            // retain existing
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchAllData();
    };

    // Weekly Offs Handlers
    const openAddWeeklyOff = () => {
        setSelectedWeeklyOff(null);
        setWoLocation('Company Default (All Locations)');
        setWoSelectedDays(['Saturday', 'Sunday']);
        setWoPatternNote('5-Day Week (Sat & Sun off)');
        setWoEffectiveFrom('2026-01-01');
        setWoAlternateSat(false);
        setWeeklyOffModalVisible(true);
    };

    const openEditWeeklyOff = (wo: any) => {
        setSelectedWeeklyOff(wo);
        setWoLocation(wo.location || '');
        const standardDays = Array.isArray(wo.daysOff)
            ? wo.daysOff.filter((d: string) => ALL_WEEK_DAYS.some((w) => w.key.toLowerCase() === d.toLowerCase()))
            : ['Sunday'];
        setWoSelectedDays(standardDays);
        const hasAlt = Boolean(
            wo.isAlternateSat ||
            (Array.isArray(wo.daysOff) && wo.daysOff.some((d: string) => d.includes('2nd') || d.includes('Alternate')))
        );
        setWoAlternateSat(hasAlt);
        setWoPatternNote(wo.pattern || '');
        setWoEffectiveFrom(wo.effectiveFrom || '2026-01-01');
        setWeeklyOffModalVisible(true);
    };

    const toggleWeeklyOffDay = (dayKey: string) => {
        setWoSelectedDays((prev) => {
            const next = prev.includes(dayKey) ? prev.filter((d) => d !== dayKey) : [...prev, dayKey];
            if (next.length === 0) {
                setWoPatternNote('No Weekly Off (7-Day Working)');
            } else if (next.length === 2 && next.includes('Saturday') && next.includes('Sunday')) {
                setWoPatternNote('5-Day Week (Sat & Sun off)');
            } else if (next.length === 1 && next.includes('Sunday')) {
                setWoPatternNote('6-Day Week (Sun Only off)');
            } else if (next.length === 2 && next.includes('Friday') && next.includes('Saturday')) {
                setWoPatternNote('Middle East Standard (Fri & Sat off)');
            } else {
                setWoPatternNote(`${next.join(' & ')} regular off`);
            }
            return next;
        });
    };

    const applyPreset = (preset: '5day' | '6day' | 'gulf' | 'clear') => {
        if (preset === '5day') {
            setWoSelectedDays(['Saturday', 'Sunday']);
            setWoAlternateSat(false);
            setWoPatternNote('5-Day Week (Sat & Sun off)');
        } else if (preset === '6day') {
            setWoSelectedDays(['Sunday']);
            setWoAlternateSat(false);
            setWoPatternNote('6-Day Week (Sun Only off)');
        } else if (preset === 'gulf') {
            setWoSelectedDays(['Friday', 'Saturday']);
            setWoAlternateSat(false);
            setWoPatternNote('Middle East Standard (Fri & Sat off)');
        } else if (preset === 'clear') {
            setWoSelectedDays([]);
            setWoAlternateSat(false);
            setWoPatternNote('Custom Working Schedule');
        }
    };

    const handleSaveWeeklyOff = async () => {
        if (!woLocation.trim()) {
            Alert.alert('Location Required', 'Please enter a location or scope for this weekly off rule (e.g. "Company Default" or "Noida").');
            return;
        }
        try {
            setSavingWeeklyOff(true);
            const daysToSave = [...woSelectedDays];
            if (woAlternateSat && !daysToSave.includes('2nd Saturday')) {
                daysToSave.push('2nd Saturday', '4th Saturday');
            }

            const payload = {
                id: selectedWeeklyOff?.id,
                location: woLocation.trim(),
                pattern: woPatternNote.trim() || `${woSelectedDays.join(' & ')} off`,
                daysOff: daysToSave,
                isAlternateSat: woAlternateSat,
                effectiveFrom: woEffectiveFrom || '2026-01-01',
            };

            const res = await apiClient.post('/admin/weekly-offs', payload);
            Alert.alert('Weekly Off Saved', res.data?.message || 'Weekly off rule updated successfully');
            setWeeklyOffModalVisible(false);
            fetchAllData();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to save weekly off rule');
        } finally {
            setSavingWeeklyOff(false);
        }
    };

    const handleDeleteWeeklyOff = (wo: any) => {
        Alert.alert(
            'Delete Weekly Off Pattern',
            `Are you sure you want to remove the weekly off rule for "${wo.location}"?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await apiClient.delete(`/admin/weekly-offs/${encodeURIComponent(wo.id || wo.location)}`);
                            fetchAllData();
                        } catch (err: any) {
                            Alert.alert('Error', err.response?.data?.message || 'Failed to delete weekly off rule');
                        }
                    },
                },
            ]
        );
    };

    // Employee Edit Modal Handlers
    const openEmployeeEdit = (emp: any) => {
        setSelectedEmployee(emp);
        setEmpDept(emp.department || '');
        setEmpDesig(emp.designation || '');
        setEmpLoc(emp.location || '');
        setEmpManagerId(emp.reportingManagerId || '');
        setEmpJoining(emp.joiningDate || '');
        setEmpDOB(emp.dateOfBirth || '');
        setEmpActive(emp.isActive !== false);
        const existingRoles = Array.isArray(emp.roles) && emp.roles.length > 0
            ? emp.roles.map((r: any) => r.name || r)
            : (emp.role ? [emp.role] : ['Employee']);
        setEmpRoles(existingRoles);
        const existingDirect = Array.isArray(emp.directPermissions)
            ? emp.directPermissions.map((p: any) => p.key || p.id).filter(Boolean)
            : [];
        setEmpDirectPerms(existingDirect);
        setEmpDirectPermsOpen(false);
        setEmpDirectPermSearch('');
        setRoleDropdownVisible(false);
        setEmpModalVisible(true);
    };

    // Fast mapping of all permissions already available from assigned role(s)
    const rolePermissionsMap = useMemo(() => {
        const map = new Map<string, string>(); // permKey -> roleName
        if (!selectedEmployee) return map;

        const currentRoleNames = empRoles.length > 0
            ? empRoles
            : (Array.isArray(selectedEmployee.roles) ? selectedEmployee.roles.map((r: any) => r.name || r) : [selectedEmployee.role]);

        roles.forEach((r: any) => {
            if (currentRoleNames.includes(r.name) || currentRoleNames.includes(r.id)) {
                (r.permissions || []).forEach((p: any) => {
                    const key = p.key || p.name;
                    if (key && !map.has(key)) {
                        map.set(key, r.name);
                    }
                    if (p.id && !map.has(p.id)) {
                        map.set(p.id, r.name);
                    }
                });
            }
        });

        if (Array.isArray(selectedEmployee.roles)) {
            selectedEmployee.roles.forEach((r: any) => {
                if (currentRoleNames.includes(r.name) || currentRoleNames.includes(r.id)) {
                    (r.permissions || []).forEach((p: any) => {
                        const key = p.key || p.name;
                        if (key && !map.has(key)) {
                            map.set(key, r.name);
                        }
                        if (p.id && !map.has(p.id)) {
                            map.set(p.id, r.name);
                        }
                    });
                }
            });
        }

        return map;
    }, [selectedEmployee, empRoles, roles]);

    const handleSaveEmployee = async () => {
        if (!selectedEmployee) return;
        if (empRoles.length === 0) {
            Alert.alert('Role Required', 'Employee must have at least one role assigned.');
            return;
        }
        try {
            setLoading(true);
            const res = await apiClient.patch(`/admin/employees/${selectedEmployee.id}`, {
                department: empDept.trim() || undefined,
                designation: empDesig.trim() || undefined,
                location: empLoc.trim() || undefined,
                reportingManagerId: empManagerId ? empManagerId : null,
                joiningDate: empJoining.trim() ? empJoining.trim().split('T')[0] : (selectedEmployee.joiningDate ? selectedEmployee.joiningDate.split('T')[0] : undefined),
                dateOfBirth: empDOB.trim() ? empDOB.trim().split('T')[0] : null,
                isActive: empActive,
                roles: empRoles,
                directPermissions: empDirectPerms,
            });

            Alert.alert('Success', res.data?.message || 'Employee profile updated');
            setEmpModalVisible(false);
            fetchAllData();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to update employee');
            setLoading(false);
        }
    };

    // Year-End Processing Handlers
    const handlePreviewYearEnd = async () => {
        try {
            setLoadingYearEnd(true);
            const res = await apiClient.get('/admin/year-end/preview');
            setYearEndPreview(res.data);
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to compute preview');
        } finally {
            setLoadingYearEnd(false);
        }
    };

    const handleExecuteYearEnd = () => {
        Alert.alert(
            'Confirm Year-End Roll-Over',
            'This will apply carry-forward caps, lapse excess unapproved days, and open 2027 balances. Proceed?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Execute Roll-Over',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            const res = await apiClient.post('/admin/year-end/execute');
                            Alert.alert('Completed', res.data?.message || '2027 accounts opened');
                            fetchAllData();
                        } catch (err: any) {
                            Alert.alert('Execution Error', err.response?.data?.message || 'Failed to roll over');
                            setLoading(false);
                        }
                    },
                },
            ]
        );
    };

    // Bulk Import Handler
    const handleRunImport = async () => {
        let rows: any[] = [];
        try {
            rows = JSON.parse(importText);
        } catch {
            Alert.alert('Format Error', 'Please paste valid JSON array of records');
            return;
        }

        try {
            setLoading(true);
            const res = await apiClient.post(`/admin/import/${importType}`, { rows });
            setImportResult(res.data);
            Alert.alert('Import Finished', `Success: ${res.data?.successCount}, Failures: ${res.data?.failureCount}`);
            fetchAllData();
        } catch (err: any) {
            Alert.alert('Import Failed', err.response?.data?.message || 'Failed to import data');
            setLoading(false);
        }
    };

    // Work Settings Update Handler
    const handleToggleTimesheetReminder = async (val: boolean) => {
        const updated = { ...workSettings, dailyTimesheetReminder: val };
        setWorkSettings(updated);
        apiClient.patch('/admin/work-settings', updated).catch(() => { });
    };

    // Notification Template Toggle
    const handleToggleNotificationTemplate = async (key: string, enabled: boolean) => {
        setNotificationTemplates(prev =>
            prev.map(t => (t.key === key ? { ...t, isEnabled: enabled } : t))
        );
        apiClient.post('/admin/notification-templates', { key, isEnabled: enabled }).catch(() => { });
    };

    // Role Management Handlers
    const handleOpenCreateRole = () => {
        setIsEditingRole(false);
        setSelectedRoleForEdit(null);
        setRoleFormName('');
        setRoleFormDesc('');
        setSelectedPermIds([]);
        setRoleModalVisible(true);
    };

    const handleOpenEditRole = (roleItem: any) => {
        setIsEditingRole(true);
        setSelectedRoleForEdit(roleItem);
        setRoleFormName(roleItem.name);
        setRoleFormDesc(roleItem.description || '');
        setSelectedPermIds(roleItem.permissions?.map((p: any) => p.id) || []);
        setRoleModalVisible(true);
    };

    const togglePermission = (id: string) => {
        setSelectedPermIds(prev =>
            prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
        );
    };

    const toggleModuleAll = (modulePerms: any[]) => {
        const ids = modulePerms.map(p => p.id);
        const allSelected = ids.every(id => selectedPermIds.includes(id));
        if (allSelected) {
            setSelectedPermIds(prev => prev.filter(id => !ids.includes(id)));
        } else {
            setSelectedPermIds(prev => Array.from(new Set([...prev, ...ids])));
        }
    };

    const handleSaveRole = async () => {
        if (!roleFormName.trim()) {
            Alert.alert('Required Field', 'Please enter a name for the role.');
            return;
        }
        try {
            setSavingRole(true);
            if (isEditingRole && selectedRoleForEdit) {
                await apiClient.patch(`/roles/${selectedRoleForEdit.id}`, {
                    name: roleFormName.trim(),
                    description: roleFormDesc.trim() || undefined,
                    permissionIds: selectedPermIds,
                });
                Alert.alert('Role Updated', `Role "${roleFormName.trim()}" updated successfully.`);
            } else {
                await apiClient.post('/roles', {
                    name: roleFormName.trim(),
                    description: roleFormDesc.trim() || undefined,
                    permissionIds: selectedPermIds,
                });
                Alert.alert('Role Created', `Custom role "${roleFormName.trim()}" created successfully.`);
            }
            setRoleModalVisible(false);
            fetchAllData();
        } catch (err: any) {
            Alert.alert('Save Failed', err.response?.data?.message || 'Failed to save role');
        } finally {
            setSavingRole(false);
        }
    };

    const handleDeleteRole = (roleItem: any) => {
        if (roleItem.isSystem) {
            Alert.alert('System Protected', 'Default system roles are protected and cannot be deleted.');
            return;
        }
        Alert.alert(
            'Delete Role',
            `Are you sure you want to permanently delete custom role "${roleItem.name}"?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            await apiClient.delete(`/roles/${roleItem.id}`);
                            Alert.alert('Deleted', `Role "${roleItem.name}" has been deleted.`);
                            fetchAllData();
                        } catch (err: any) {
                            Alert.alert('Delete Failed', err.response?.data?.message || 'Could not delete role');
                            setLoading(false);
                        }
                    },
                },
            ]
        );
    };

    // Filtered employees for directory tab
    const filteredEmployees = useMemo(() => {
        if (!employeeSearch.trim()) return employees;
        const q = employeeSearch.toLowerCase();
        return employees.filter(
            e =>
                e.fullName?.toLowerCase().includes(q) ||
                e.employeeCode?.toLowerCase().includes(q) ||
                e.department?.toLowerCase().includes(q) ||
                e.designation?.toLowerCase().includes(q)
        );
    }, [employees, employeeSearch]);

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
                        <Text style={styles.headerTitle}>Admin Hub </Text>
                        <Text style={styles.headerSub}>Governance, Policies & Settings</Text>
                    </View>
                </View>
            </View>

            {/* Segmented Top Navigation Tabs */}
            <View style={styles.topTabsWrapper}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.topTabsScroll}
                >
                    {canViewPolicies && (
                        <TouchableOpacity
                            style={[styles.topTabBtn, activeTab === 'policies' && styles.topTabBtnActive]}
                            onPress={() => setActiveTab('policies')}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.topTabText, activeTab === 'policies' && styles.topTabTextActive]}>
                                Policies
                            </Text>
                        </TouchableOpacity>
                    )}

                    {canViewDirectory && (
                        <TouchableOpacity
                            style={[styles.topTabBtn, activeTab === 'directory' && styles.topTabBtnActive]}
                            onPress={() => setActiveTab('directory')}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.topTabText, activeTab === 'directory' && styles.topTabTextActive]}>
                                HR Directory
                            </Text>
                        </TouchableOpacity>
                    )}

                    {canViewRoles && (
                        <TouchableOpacity
                            style={[styles.topTabBtn, activeTab === 'roles' && styles.topTabBtnActive]}
                            onPress={() => setActiveTab('roles')}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.topTabText, activeTab === 'roles' && styles.topTabTextActive]}>
                                Roles & RBAC
                            </Text>
                        </TouchableOpacity>
                    )}

                    {canViewOperations && (
                        <TouchableOpacity
                            style={[styles.topTabBtn, activeTab === 'operations' && styles.topTabBtnActive]}
                            onPress={() => setActiveTab('operations')}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.topTabText, activeTab === 'operations' && styles.topTabTextActive]}>
                                Operations
                            </Text>
                        </TouchableOpacity>
                    )}

                    {canViewSettings && (
                        <TouchableOpacity
                            style={[styles.topTabBtn, activeTab === 'settings' && styles.topTabBtnActive]}
                            onPress={() => setActiveTab('settings')}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.topTabText, activeTab === 'settings' && styles.topTabTextActive]}>
                                Settings
                            </Text>
                        </TouchableOpacity>
                    )}
                </ScrollView>
            </View>

            {/* Main Scroll Content */}
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563eb" />
                }
                showsVerticalScrollIndicator={false}
            >
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 40 }} />
                ) : (
                    <>
                        {/* TAB 1: POLICIES, WORKFLOWS & WEEKLY OFFS */}
                        {activeTab === 'policies' && (
                            <View>
                                {/* Quick shortcut to Edit Leave Types */}
                                <TouchableOpacity
                                    style={styles.actionHeroCard}
                                    onPress={() => navigation.navigate('LeaveTypeManagement', { initialTab: 'edit' })}
                                    activeOpacity={0.8}
                                >
                                    <View style={styles.actionHeroLeft}>
                                        <Text style={styles.actionHeroEmoji}>⚙️</Text>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.actionHeroTitle}>Configure Leave Types </Text>
                                            <Text style={styles.actionHeroSub}>Edit quotas, accrual, carry-forward cap & rules</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.actionHeroArrow}>›</Text>
                                </TouchableOpacity>

                                {/* Leave Policy Groups */}
                                <Text style={styles.sectionHeading}>LEAVE POLICIES & ASSIGNMENTS</Text>
                                {policies.map(pol => (
                                    <View key={pol.id} style={styles.card}>
                                        <View style={styles.cardHeaderRow}>
                                            <Text style={styles.cardTitle}>{pol.name}</Text>
                                            {pol.isDefault && (
                                                <View style={styles.pillBadge}>
                                                    <Text style={styles.pillBadgeText}>DEFAULT</Text>
                                                </View>
                                            )}
                                        </View>
                                        <Text style={styles.cardSub}>{pol.description}</Text>

                                        <View style={styles.badgeRow}>
                                            <View style={styles.metaChip}><Text style={styles.metaChipText}>📍 {pol.location}</Text></View>
                                            <View style={styles.metaChip}><Text style={styles.metaChipText}>💼 {pol.employmentType}</Text></View>
                                            <View style={styles.metaChip}><Text style={styles.metaChipText}>👥 {pol.assignedEmployeesCount} staff</Text></View>
                                        </View>

                                        <View style={styles.entitlementsRow}>
                                            {Object.entries(pol.entitlements || {}).map(([k, v]) => (
                                                <View key={k} style={styles.entitlementBox}>
                                                    <Text style={styles.entitleKey}>{k}</Text>
                                                    <Text style={styles.entitleVal}>{String(v)}d</Text>
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                ))}

                                {/* Approval Workflows */}
                                <Text style={styles.sectionHeading}>APPROVAL WORKFLOWS (TABLE 12)</Text>
                                {workflows.map(wf => (
                                    <View key={wf.id} style={styles.card}>
                                        <View style={styles.cardHeaderRow}>
                                            <Text style={styles.cardTitle}>{wf.name}</Text>
                                            <View style={[styles.pillBadge, { backgroundColor: '#f0fdf4' }]}>
                                                <Text style={[styles.pillBadgeText, { color: '#166534' }]}>
                                                    {wf.levelsCount} Level{wf.levelsCount > 1 ? 's' : ''}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.timelineList}>
                                            {wf.levels?.map((lvl: any, idx: number) => (
                                                <View key={idx} style={styles.timelineRow}>
                                                    <View style={styles.stepCircle}><Text style={styles.stepNum}>{lvl.level}</Text></View>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={styles.stepRole}>{lvl.role}</Text>
                                                        <Text style={styles.stepDesc}>
                                                            {lvl.action} · Escalates after {lvl.timeoutHours || 48}h
                                                        </Text>
                                                    </View>
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                ))}

                                                    {/* 3. Weekly Offs */}
                                                    <View style={styles.sectionHeaderRow}>
                                                        <View style={{ flex: 1 }}>
                                                            <Text style={styles.sectionHeading}>WEEKLY OFF PATTERNS (MON - SUN)</Text>
                                                            <Text style={styles.sectionSubText}>Configure regular non-working weekly off days</Text>
                                                        </View>
                                                        <TouchableOpacity
                                                            style={styles.addWeeklyOffBtn}
                                                            onPress={openAddWeeklyOff}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text style={styles.addWeeklyOffBtnText}>+ Set Weekly Off</Text>
                                                        </TouchableOpacity>
                                                    </View>

                                                    {weeklyOffs.length === 0 ? (
                                                        <View style={styles.card}>
                                                            <Text style={{ fontSize: 13, color: '#64748b' }}>
                                                                No weekly offs configured yet. Tap "+ Set Weekly Off" to define non-working days.
                                                            </Text>
                                                        </View>
                                                    ) : (
                                                        weeklyOffs.map((wo, idx) => {
                                                            const days = Array.isArray(wo.daysOff) ? wo.daysOff : [];
                                                            return (
                                                                <View key={wo.id || idx} style={styles.card}>
                                                                    <View style={styles.cardHeaderRow}>
                                                                        <View style={{ flex: 1 }}>
                                                                            <Text style={styles.cardTitle}>{wo.location}</Text>
                                                                            <Text style={styles.cardSub}>{wo.pattern}</Text>
                                                                        </View>
                                                                        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                                                            <TouchableOpacity
                                                                                style={styles.editPillBtn}
                                                                                onPress={() => openEditWeeklyOff(wo)}
                                                                                activeOpacity={0.7}
                                                                            >
                                                                                <Text style={styles.editPillBtnText}>✏️ Edit</Text>
                                                                            </TouchableOpacity>
                                                                            <TouchableOpacity
                                                                                style={styles.deletePillBtn}
                                                                                onPress={() => handleDeleteWeeklyOff(wo)}
                                                                                activeOpacity={0.7}
                                                                            >
                                                                                <Text style={styles.deletePillBtnText}>🗑️</Text>
                                                                            </TouchableOpacity>
                                                                        </View>
                                                                    </View>

                                            {/* 7-DAY VISUAL ROW */}
                                            <View style={styles.sevenDayRow}>
                                                {ALL_WEEK_DAYS.map((d) => {
                                                    const isOff = days.some(
                                                        (dayName: string) => dayName.toLowerCase() === d.key.toLowerCase()
                                                    );
                                                    return (
                                                        <View
                                                            key={d.key}
                                                            style={[
                                                                styles.dayDisplayPill,
                                                                isOff ? styles.dayDisplayPillOff : styles.dayDisplayPillWork,
                                                            ]}
                                                        >
                                                            <Text
                                                                style={[
                                                                    styles.dayDisplayDayText,
                                                                    isOff ? styles.dayDisplayDayTextOff : styles.dayDisplayDayTextWork,
                                                                ]}
                                                            >
                                                                {d.short}
                                                            </Text>
                                                            <Text
                                                                style={[
                                                                    styles.dayDisplayStatusText,
                                                                    isOff ? styles.dayDisplayStatusTextOff : styles.dayDisplayStatusTextWork,
                                                                ]}
                                                            >
                                                                {isOff ? 'OFF' : 'WORK'}
                                                            </Text>
                                                        </View>
                                                    );
                                                })}
                                            </View>

                                            {/* Badges */}
                                            <View style={styles.badgeRow}>
                                                {days.map((d: string, dIdx: number) => (
                                                    <View key={dIdx} style={[styles.metaChip, { backgroundColor: '#fef3c7' }]}>
                                                        <Text style={[styles.metaChipText, { color: '#92400e' }]}>🗓️ {d}</Text>
                                                    </View>
                                                ))}
                                                {wo.effectiveFrom && (
                                                    <View style={[styles.metaChip, { backgroundColor: '#f1f5f9' }]}>
                                                        <Text style={[styles.metaChipText, { color: '#475569' }]}>Eff: {wo.effectiveFrom}</Text>
                                                    </View>
                                                )}
                                            </View>
                                        </View>
                                        );
                                    })
                                )}
                                    </View>
                                )}

                                {/* TAB 2: HR DIRECTORY & PROFILES */}
                                {activeTab === 'directory' && (
                                    <View>
                                        {/* Shortcut to Create Account */}
                                        {canCreateUser && (
                                            <TouchableOpacity
                                                style={styles.actionHeroCard}
                                                onPress={() => navigation.navigate('CreateUserAccount')}
                                                activeOpacity={0.8}
                                            >
                                                <View style={styles.actionHeroLeft}>
                                                    <Text style={styles.actionHeroEmoji}>➕</Text>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={styles.actionHeroTitle}>Create User Account</Text>
                                                        <Text style={styles.actionHeroSub}>Provision new account with temporary password & approver</Text>
                                                    </View>
                                                </View>
                                                <Text style={styles.actionHeroArrow}>›</Text>
                                            </TouchableOpacity>
                                        )}

                                        <Text style={styles.sectionHeading}>EMPLOYEE HR PROFILES & GOVERNANCE</Text>
                                        <TextInput
                                            style={styles.searchInput}
                                            placeholder="Search by name, code or department..."
                                            placeholderTextColor="#9ca3af"
                                            value={employeeSearch}
                                            onChangeText={setEmployeeSearch}
                                        />

                                        {filteredEmployees.map(emp => (
                                            <TouchableOpacity
                                                key={emp.id}
                                                style={styles.card}
                                                onPress={() => openEmployeeEdit(emp)}
                                                activeOpacity={0.7}
                                            >
                                                <View style={styles.cardHeaderRow}>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={styles.cardTitle}>{emp.fullName}</Text>
                                                        <Text style={styles.cardSub}>
                                                            {emp.employeeCode} · {emp.designation} ({emp.department})
                                                        </Text>
                                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                                                            {(Array.isArray(emp.roles) && emp.roles.length > 0 ? emp.roles : [{ name: emp.role || 'Employee' }]).map((r: any) => (
                                                                <View key={r.id || r.name || r} style={styles.empRoleBadge}>
                                                                    <Text style={styles.empRoleBadgeText}>{r.name || r}</Text>
                                                                </View>
                                                            ))}
                                                        </View>
                                                    </View>
                                                    <View style={[styles.pillBadge, { backgroundColor: emp.isActive ? '#f0fdf4' : '#fef2f2' }]}>
                                                        <Text style={[styles.pillBadgeText, { color: emp.isActive ? '#166534' : '#991b1b' }]}>
                                                            {emp.isActive ? 'ACTIVE' : 'INACTIVE'}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View style={styles.badgeRow}>
                                                    <View style={styles.metaChip}><Text style={styles.metaChipText}> {emp.location || 'Noida'}</Text></View>
                                                    <View style={styles.metaChip}><Text style={styles.metaChipText}> Joined: {emp.joiningDate || '2021-01-01'}</Text></View>
                                                    <View style={styles.metaChip}><Text style={styles.metaChipText}> DOB: {emp.dateOfBirth || '—'}</Text></View>
                                                </View>
                                                <Text style={styles.editHintText}>Tap to edit HR details & manager ›</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                )}

                                {/* TAB: ROLES & GRANULAR RBAC */}
                                {activeTab === 'roles' && canViewRoles && (
                                    <View>
                                        {/* Hero Card: Create Role Action */}
                                        <View style={styles.actionHeroCard}>
                                            <View style={styles.actionHeroLeft}>
                                                <Text style={styles.actionHeroEmoji}>🛡️</Text>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.actionHeroTitle}>Granular Role-Based Access Control</Text>
                                                    <Text style={styles.actionHeroSub}>
                                                        Configure permissions across 9 operational modules or create custom roles
                                                    </Text>
                                                </View>
                                            </View>
                                            {canCreateRole && (
                                                <TouchableOpacity
                                                    style={[styles.btn, styles.btnPrimary, { paddingHorizontal: 12, flex: undefined }]}
                                                    onPress={handleOpenCreateRole}
                                                    activeOpacity={0.8}
                                                >
                                                    <Text style={styles.btnPrimaryText}>+ New Role</Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>

                                        <Text style={styles.sectionHeading}>CONFIGURED ROLES ({roles.length})</Text>

                                        {roles.map(r => {
                                            const permCount = r.permissions?.length || 0;
                                            const userCount = r.userCount ?? r.users?.length ?? 0;
                                            const isSuperAdminRole = r.slug === 'super_admin';

                                            return (
                                                <View key={r.id} style={styles.card}>
                                                    <View style={styles.cardHeaderRow}>
                                                        <View style={{ flex: 1 }}>
                                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                                                <Text style={styles.cardTitle}>{r.name}</Text>
                                                                <View
                                                                    style={[
                                                                        styles.pillBadge,
                                                                        {
                                                                            backgroundColor: r.isSystem ? '#f4f4f5' : '#eff6ff',
                                                                            borderColor: r.isSystem ? '#e4e4e7' : '#bfdbfe',
                                                                            borderWidth: 1,
                                                                        },
                                                                    ]}
                                                                >
                                                                    <Text
                                                                        style={[
                                                                            styles.pillBadgeText,
                                                                            { color: r.isSystem ? '#52525b' : '#1d4ed8' },
                                                                        ]}
                                                                    >
                                                                        {r.isSystem ? ' SYSTEM' : ' CUSTOM'}
                                                                    </Text>
                                                                </View>
                                                            </View>
                                                            <Text style={styles.cardSub}>
                                                                {r.description || (r.isSystem ? 'Default system role' : 'Custom organization role')}
                                                            </Text>
                                                        </View>
                                                    </View>

                                                    <View style={styles.badgeRow}>
                                                        <View style={styles.metaChip}>
                                                            <Text style={styles.metaChipText}>
                                                                {isSuperAdminRole ? 'All Permissions (Bypass)' : `${permCount} Permissions`}
                                                            </Text>
                                                        </View>
                                                        <View style={styles.metaChip}>
                                                            <Text style={styles.metaChipText}>
                                                                {userCount} {userCount === 1 ? 'User' : 'Users'} Assigned
                                                            </Text>
                                                        </View>
                                                    </View>

                                                    <View style={[styles.buttonRow, { marginTop: 10 }]}>
                                                        {!isSuperAdminRole && canEditRole && (
                                                            <TouchableOpacity
                                                                style={[styles.btn, styles.btnOutline]}
                                                                onPress={() => handleOpenEditRole(r)}
                                                                activeOpacity={0.7}
                                                            >
                                                                <Text style={styles.btnOutlineText}>Configure Permissions</Text>
                                                            </TouchableOpacity>
                                                        )}

                                                        {!r.isSystem && canDeleteRole && (
                                                            <TouchableOpacity
                                                                style={[styles.btn, { backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fca5a5' }]}
                                                                onPress={() => handleDeleteRole(r)}
                                                                activeOpacity={0.7}
                                                            >
                                                                <Text style={{ color: '#b91c1c', fontSize: 13, fontWeight: '600' }}>Delete</Text>
                                                            </TouchableOpacity>
                                                        )}
                                                    </View>
                                                </View>
                                            );
                                        })}
                                    </View>
                                )}

                                {/* TAB 4: OPERATIONS (YEAR-END & IMPORTS) */}
                                {activeTab === 'operations' && (
                                    <View>
                                        <Text style={styles.sectionHeading}>YEAR-END PROCESSING & CARRY FORWARD</Text>
                                        <View style={styles.card}>
                                            <Text style={styles.cardTitle}>2026 Year-End Transition Engine</Text>
                                            <Text style={styles.cardSub}>
                                                Calculates carry-forward caps (e.g. 30d for EL), lapses expired quotas, and opens 2027 balances.
                                            </Text>

                                            <View style={styles.buttonRow}>
                                                <TouchableOpacity
                                                    style={[styles.btn, styles.btnOutline]}
                                                    onPress={handlePreviewYearEnd}
                                                    disabled={loadingYearEnd}
                                                >
                                                    {loadingYearEnd ? (
                                                        <ActivityIndicator size="small" color="#2563eb" />
                                                    ) : (
                                                        <Text style={styles.btnOutlineText}>Preview Calculation</Text>
                                                    )}
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.btn, styles.btnPrimary]}
                                                    onPress={handleExecuteYearEnd}
                                                >
                                                    <Text style={styles.btnPrimaryText}>Execute Roll-Over</Text>
                                                </TouchableOpacity>
                                            </View>

                                            {yearEndPreview && (
                                                <View style={styles.previewBox}>
                                                    <Text style={styles.previewHeading}>Simulation Result (2026 → 2027):</Text>
                                                    <Text style={styles.previewItem}>• Total Eligible Employees: {yearEndPreview.totalEligibleEmployees}</Text>
                                                    <Text style={styles.previewItem}>• Carried Forward: {yearEndPreview.totalCarryForwardDays} days</Text>
                                                    <Text style={styles.previewItem}>• Lapsed (Lost): {yearEndPreview.totalLapsedDays} days</Text>
                                                </View>
                                            )}
                                        </View>

                                        <Text style={styles.sectionHeading}>DATA IMPORTS (SPREADSHEET TEMPLATES)</Text>
                                        <View style={styles.card}>
                                            <Text style={styles.cardTitle}>Bulk Import Engine</Text>
                                            <Text style={styles.cardSub}>
                                                Upload employees, opening balances, holidays, or tasks from spreadsheet templates with error checking.
                                            </Text>

                                            <TouchableOpacity
                                                style={[styles.btn, styles.btnPrimary, { marginTop: 10 }]}
                                                onPress={() => setImportModalVisible(true)}
                                            >
                                                <Text style={styles.btnPrimaryText}>+ Launch Import Assistant</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                )}

                                {/* TAB 4: SETTINGS & AUDIT LOG */}
                                {activeTab === 'settings' && (
                                    <View>
                                        <Text style={styles.sectionHeading}>ORGANIZATIONAL WORK SETTINGS</Text>
                                        <View style={styles.card}>
                                            <View style={styles.toggleRow}>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.toggleTitle}>Weekly Timesheet Lock</Text>
                                                    <Text style={styles.toggleSub}>{workSettings.timeLogLockDay}</Text>
                                                </View>
                                            </View>

                                            <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: '#f4f4f5', paddingTop: 10, marginTop: 10 }]}>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.toggleTitle}>Daily Timesheet Reminder (Evening)</Text>
                                                    <Text style={styles.toggleSub}>Pushes 6:00 PM reminder on working days</Text>
                                                </View>
                                                <Switch
                                                    value={workSettings.dailyTimesheetReminder}
                                                    onValueChange={handleToggleTimesheetReminder}
                                                    trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                                    thumbColor={workSettings.dailyTimesheetReminder ? '#2563eb' : '#f4f4f5'}
                                                />
                                            </View>

                                            <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: '#f4f4f5', paddingTop: 10, marginTop: 10 }]}>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.toggleTitle}>Team Monitoring Load Warning</Text>
                                                    <Text style={styles.toggleSub}>Highlights red when workload &gt; {workSettings.workloadRedThreshold}%</Text>
                                                </View>
                                            </View>
                                        </View>

                                        <Text style={styles.sectionHeading}>NOTIFICATION TEMPLATES (TABLE 14)</Text>
                                        {notificationTemplates.map(tpl => (
                                            <View key={tpl.key} style={styles.card}>
                                                <View style={styles.cardHeaderRow}>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={styles.cardTitle}>{tpl.name}</Text>
                                                        <Text style={styles.cardSub}>Recipient: {tpl.recipient}</Text>
                                                    </View>
                                                    <Switch
                                                        value={tpl.isEnabled !== false}
                                                        onValueChange={(val) => handleToggleNotificationTemplate(tpl.key, val)}
                                                        trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                                        thumbColor={tpl.isEnabled ? '#2563eb' : '#f4f4f5'}
                                                    />
                                                </View>
                                                <View style={styles.templatePreview}>
                                                    <Text style={styles.tplTitle}>{tpl.title}</Text>
                                                    <Text style={styles.tplBody}>{tpl.body}</Text>
                                                </View>
                                            </View>
                                        ))}
                                    </View>
                                )}
                            </>
                        )}
                    </ScrollView>

                {/* MODAL: EDIT EMPLOYEE HR PROFILE */}
                <Modal visible={empModalVisible} transparent animationType="fade" onRequestClose={() => setEmpModalVisible(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalBox}>
                            <Text style={styles.modalHeader}>Edit Employee HR Profile</Text>
                            <Text style={styles.modalSub}>{selectedEmployee?.fullName} ({selectedEmployee?.employeeCode})</Text>

                            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                                {/* MULTIPLE ROLES ASSIGNMENT */}
                                {canAssignRoles && (
                                    <View>
                                        <View style={styles.roleHeaderRow}>
                                            <Text style={styles.inputLabel}>ASSIGNED ROLES (MULTI-SELECT)</Text>
                                            <View style={styles.roleCountPill}>
                                                <Text style={styles.roleCountPillText}>
                                                    {empRoles.length} {empRoles.length === 1 ? 'ROLE' : 'ROLES'}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* DROPDOWN TRIGGER BOX */}
                                        <TouchableOpacity
                                            style={[styles.dropdownBox, roleDropdownVisible && styles.dropdownBoxOpen]}
                                            onPress={() => setRoleDropdownVisible(prev => !prev)}
                                            activeOpacity={0.8}
                                        >
                                            <View style={styles.dropdownTriggerLeft}>
                                                <View style={styles.selectedPillsContainer}>
                                                    {empRoles.map(r => (
                                                        <View key={r} style={styles.activeRolePill}>
                                                            <Text style={styles.activeRolePillText}>{r}</Text>
                                                            {empRoles.length > 1 && (
                                                                <TouchableOpacity
                                                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                                    onPress={() => setEmpRoles(prev => prev.filter(x => x !== r))}
                                                                >
                                                                    <Text style={styles.activeRolePillRemove}>✕</Text>
                                                                </TouchableOpacity>
                                                            )}
                                                        </View>
                                                    ))}
                                                </View>
                                                <Text style={styles.dropdownActionHint}>
                                                    {roleDropdownVisible ? '▲ Tap to collapse role dropdown' : '▼ Tap to open dropdown & select roles'}
                                                </Text>
                                            </View>
                                            <View style={styles.chevronContainer}>
                                                <Text style={styles.chevronIcon}>{roleDropdownVisible ? '▲' : '▼'}</Text>
                                            </View>
                                        </TouchableOpacity>

                                        {/* EXPANDABLE DROPDOWN MENU */}
                                        {roleDropdownVisible && (
                                            <View style={styles.dropdownMenuBox}>
                                                <View style={styles.dropdownMenuHeader}>
                                                    <Text style={styles.dropdownMenuTitle}>Select Assigned Roles</Text>
                                                    <TouchableOpacity
                                                        style={styles.dropdownDoneBtn}
                                                        onPress={() => setRoleDropdownVisible(false)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text style={styles.dropdownDoneBtnText}>Done ✓</Text>
                                                    </TouchableOpacity>
                                                </View>
                                                <ScrollView style={styles.dropdownList} nestedScrollEnabled={true}>
                                                    {roles.map(r => {
                                                        const rName = r.name || r;
                                                        const isChecked = empRoles.includes(rName);

                                                        return (
                                                            <TouchableOpacity
                                                                key={r.id || rName}
                                                                style={[styles.dropdownOptionRow, isChecked && styles.dropdownOptionRowChecked]}
                                                                onPress={() => {
                                                                    if (isChecked) {
                                                                        if (empRoles.length === 1) {
                                                                            Alert.alert('Role Required', 'Employee must keep at least one role assigned.');
                                                                            return;
                                                                        }
                                                                        setEmpRoles(prev => prev.filter(x => x !== rName));
                                                                    } else {
                                                                        setEmpRoles(prev => [...prev, rName]);
                                                                    }
                                                                }}
                                                                activeOpacity={0.7}
                                                            >
                                                                <View style={[styles.checkboxBox, isChecked && styles.checkboxBoxChecked]}>
                                                                    {isChecked && <Text style={styles.checkboxCheckmark}>✓</Text>}
                                                                </View>
                                                                <View style={{ flex: 1, marginLeft: 10 }}>
                                                                    <Text style={[styles.dropdownOptionText, isChecked && styles.dropdownOptionTextChecked]}>
                                                                        {rName}
                                                                    </Text>
                                                                    <Text style={styles.dropdownOptionSub}>
                                                                        {r.isSystem !== false ? 'System Role' : 'Custom Granular Role'}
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
                                                </ScrollView>
                                            </View>
                                        )}
                                    </View>
                                )}

                                <Text style={styles.inputLabel}>DESIGNATION</Text>
                                <TextInput style={styles.modalInput} value={empDesig} onChangeText={setEmpDesig} />

                                <Text style={styles.inputLabel}>DEPARTMENT</Text>
                                <TextInput style={styles.modalInput} value={empDept} onChangeText={setEmpDept} />

                                <Text style={styles.inputLabel}>LOCATION / WORK SITE</Text>
                                <TextInput style={styles.modalInput} value={empLoc} onChangeText={setEmpLoc} />

                                <DatePickerField
                                    label="JOINING DATE"
                                    value={empJoining}
                                    onChange={setEmpJoining}
                                />

                                <DatePickerField
                                    label="DATE OF BIRTH"
                                    value={empDOB}
                                    onChange={setEmpDOB}
                                />

                                <View style={styles.toggleRow}>
                                    <Text style={styles.toggleTitle}>Active Employment Status</Text>
                                    <Switch value={empActive} onValueChange={setEmpActive} />
                                </View>

                                {/* INDIVIDUAL DIRECT PERMISSIONS (CUSTOM OVERRIDES) */}
                                {canEditPermissions && (
                                    <View style={{ marginTop: 14 }}>
                                        <TouchableOpacity
                                            style={{
                                                flexDirection: 'row',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                backgroundColor: '#f8fafc',
                                                padding: 12,
                                                borderRadius: 8,
                                                borderWidth: 1,
                                                borderColor: '#e2e8f0',
                                            }}
                                            onPress={() => setEmpDirectPermsOpen(prev => !prev)}
                                            activeOpacity={0.8}
                                        >
                                            <View style={{ flex: 1 }}>
                                                <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>
                                                    Direct Individual Permissions
                                                </Text>
                                                <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                                                    {rolePermissionsMap.size} available in role • {empDirectPerms.length} direct override(s)
                                                </Text>
                                            </View>
                                            <Text style={{ fontSize: 13, color: '#0284c7', fontWeight: '600' }}>
                                                {empDirectPermsOpen ? '▲ Collapse' : '▼ Expand'}
                                            </Text>
                                        </TouchableOpacity>

                                        {empDirectPermsOpen && (
                                            <View style={{ marginTop: 8, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, padding: 10 }}>
                                                {/* Status & Counts Header Banner */}
                                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8, padding: 8, backgroundColor: '#f8fafc', borderRadius: 6, borderWidth: 1, borderColor: '#e2e8f0' }}>
                                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#16a34a' }} />
                                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#166534' }}>
                                                            {rolePermissionsMap.size} in Assigned Role ({empRoles.join(', ') || 'Employee'})
                                                        </Text>
                                                    </View>
                                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginLeft: 6 }}>
                                                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#2563eb' }} />
                                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#1d4ed8' }}>
                                                            {empDirectPerms.length} Direct Custom Override(s)
                                                        </Text>
                                                    </View>
                                                </View>

                                                <TextInput
                                                    style={[styles.modalInput, { marginBottom: 8, height: 36, fontSize: 12 }]}
                                                    placeholder="Search permission (e.g. project.create)..."
                                                    placeholderTextColor="#94a3b8"
                                                    value={empDirectPermSearch}
                                                    onChangeText={setEmpDirectPermSearch}
                                                />

                                                <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled={true}>
                                                    {Object.entries(groupedPermissions).map(([mod, perms]) => {
                                                        const filtered = (perms || []).filter((p: any) =>
                                                            !empDirectPermSearch.trim() ||
                                                            (p.key && p.key.toLowerCase().includes(empDirectPermSearch.toLowerCase())) ||
                                                            (p.description && p.description.toLowerCase().includes(empDirectPermSearch.toLowerCase()))
                                                        );
                                                        if (filtered.length === 0) return null;

                                                        return (
                                                            <View key={mod} style={{ marginBottom: 12 }}>
                                                                <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: 4 }}>
                                                                    {mod}
                                                                </Text>
                                                                {filtered.map((p: any) => {
                                                                    const isDirectlyChecked = empDirectPerms.includes(p.key) || empDirectPerms.includes(p.id);
                                                                    const inheritedRole = rolePermissionsMap.get(p.key) || rolePermissionsMap.get(p.id);
                                                                    const isAlreadyAvailable = !!inheritedRole;

                                                                    return (
                                                                        <TouchableOpacity
                                                                            key={p.id || p.key}
                                                                            style={[
                                                                                styles.dropdownOptionRow,
                                                                                (isDirectlyChecked || isAlreadyAvailable) && styles.dropdownOptionRowChecked,
                                                                                { paddingVertical: 7, paddingHorizontal: 8, marginVertical: 2, borderRadius: 6 }
                                                                            ]}
                                                                            onPress={() => {
                                                                                const permIdentifier = p.key;
                                                                                if (isDirectlyChecked) {
                                                                                    setEmpDirectPerms(prev => prev.filter(x => x !== permIdentifier && x !== p.id));
                                                                                } else {
                                                                                    setEmpDirectPerms(prev => [...prev, permIdentifier]);
                                                                                }
                                                                            }}
                                                                            activeOpacity={0.7}
                                                                        >
                                                                            <View style={[
                                                                                styles.checkboxBox,
                                                                                isDirectlyChecked
                                                                                    ? styles.checkboxBoxChecked
                                                                                    : (isAlreadyAvailable ? { backgroundColor: '#dcfce7', borderColor: '#16a34a' } : null),
                                                                                { width: 20, height: 20, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }
                                                                            ]}>
                                                                                {isDirectlyChecked ? (
                                                                                    <Text style={[styles.checkboxCheckmark, { fontSize: 11 }]}>✓</Text>
                                                                                ) : isAlreadyAvailable ? (
                                                                                    <Text style={{ fontSize: 11, color: '#16a34a', fontWeight: 'bold' }}>✓</Text>
                                                                                ) : null}
                                                                            </View>
                                                                            <View style={{ flex: 1, marginLeft: 8 }}>
                                                                                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                                                                    <Text style={[
                                                                                        styles.dropdownOptionText,
                                                                                        (isDirectlyChecked || isAlreadyAvailable) && styles.dropdownOptionTextChecked,
                                                                                        {
                                                                                            fontSize: 12,
                                                                                            fontWeight: '700',
                                                                                            color: isDirectlyChecked ? '#1d4ed8' : (isAlreadyAvailable ? '#166534' : '#0f172a')
                                                                                        }
                                                                                    ]}>
                                                                                        {p.key}
                                                                                    </Text>

                                                                                    {isAlreadyAvailable && (
                                                                                        <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                                                                                            <Text style={{ fontSize: 9.5, fontWeight: '700', color: '#166534' }}>
                                                                                                🛡️ In {inheritedRole}
                                                                                            </Text>
                                                                                        </View>
                                                                                    )}

                                                                                    {isDirectlyChecked && (
                                                                                        <View style={{ backgroundColor: '#dbeafe', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                                                                                            <Text style={{ fontSize: 9.5, fontWeight: '700', color: '#1d4ed8' }}>
                                                                                                ⚡ Direct Override
                                                                                            </Text>
                                                                                        </View>
                                                                                    )}
                                                                                </View>

                                                                                {p.description && (
                                                                                    <Text style={{ fontSize: 10, color: '#64748b', marginTop: 1 }} numberOfLines={2}>
                                                                                        {p.description}
                                                                                    </Text>
                                                                                )}
                                                                            </View>
                                                                        </TouchableOpacity>
                                                                    );
                                                                })}
                                                            </View>
                                                        );
                                                    })}
                                                </ScrollView>
                                            </View>
                                        )}
                                    </View>
                                )}
                            </ScrollView>

                            <View style={styles.modalActions}>
                                <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setEmpModalVisible(false)}>
                                    <Text style={styles.modalCancelText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSaveEmployee}>
                                    <Text style={styles.modalSaveText}>Save Changes</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>

                {/* MODAL: DATA IMPORT ASSISTANT */}
                <Modal visible={importModalVisible} transparent animationType="fade" onRequestClose={() => setImportModalVisible(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalBox}>
                            <Text style={styles.modalHeader}>Bulk Data Import Assistant</Text>
                            <Text style={styles.modalSub}>Select category and paste spreadsheet records (JSON array)</Text>

                            <View style={styles.badgeRow}>
                                {(['employees', 'balances', 'holidays', 'tasks'] as const).map(t => (
                                    <TouchableOpacity
                                        key={t}
                                        style={[styles.typeBtn, importType === t && styles.typeBtnActive]}
                                        onPress={() => setImportType(t)}
                                    >
                                        <Text style={[styles.typeBtnText, importType === t && styles.typeBtnTextActive]}>
                                            {t.toUpperCase()}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text style={styles.inputLabel}>RECORDS PAYLOAD (JSON ARRAY)</Text>
                            <TextInput
                                style={[styles.modalInput, { height: 100 }]}
                                multiline
                                placeholder='[{"fullName": "New Staff", "email": "staff@feathrtech.internal"}]'
                                value={importText}
                                onChangeText={setImportText}
                            />

                            <View style={styles.modalActions}>
                                <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setImportModalVisible(false)}>
                                    <Text style={styles.modalCancelText}>Close</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.modalSaveBtn} onPress={handleRunImport}>
                                    <Text style={styles.modalSaveText}>Run Import</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>

                {/* MODAL: CREATE / CONFIGURE ROLE & PERMISSION MATRIX */}
                <Modal
                    visible={roleModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setRoleModalVisible(false)}
                >
                    <View style={styles.modalOverlay}>
                        <View style={[styles.modalBox, { maxHeight: '90%', paddingBottom: 16 }]}>
                            <Text style={styles.modalHeader}>
                                {isEditingRole ? `Configure Permissions: ${roleFormName}` : 'Create Custom Role'}
                            </Text>
                            <Text style={styles.modalSub}>
                                {isEditingRole
                                    ? 'Toggle permissions or use module buttons to batch select.'
                                    : 'Define a new organization role with granular capabilities.'}
                            </Text>

                            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
                                {!selectedRoleForEdit?.isSystem && (
                                    <>
                                        <Text style={styles.inputLabel}>ROLE NAME *</Text>
                                        <TextInput
                                            style={styles.modalInput}
                                            placeholder="e.g. QA Lead, Project Coordinator, Payroll Specialist"
                                            placeholderTextColor="#9ca3af"
                                            value={roleFormName}
                                            onChangeText={setRoleFormName}
                                        />

                                        <Text style={styles.inputLabel}>DESCRIPTION</Text>
                                        <TextInput
                                            style={styles.modalInput}
                                            placeholder="e.g. Manages test cycles, defect triage and quality sign-off"
                                            placeholderTextColor="#9ca3af"
                                            value={roleFormDesc}
                                            onChangeText={setRoleFormDesc}
                                        />
                                    </>
                                )}

                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 8 }}>
                                    <Text style={[styles.sectionHeading, { marginBottom: 0 }]}>
                                        PERMISSIONS MATRIX ({selectedPermIds.length} SELECTED)
                                    </Text>
                                </View>

                                {Object.entries(groupedPermissions).map(([moduleKey, perms]) => {
                                    const allInModuleSelected = perms.every((p: any) => selectedPermIds.includes(p.id));
                                    return (
                                        <View key={moduleKey} style={styles.permModuleBox}>
                                            <View style={styles.permModuleHeader}>
                                                <Text style={styles.permModuleTitle}>
                                                    📁 {moduleKey.toUpperCase()} ({perms.length})
                                                </Text>
                                                <TouchableOpacity
                                                    style={styles.permSelectAllBtn}
                                                    onPress={() => toggleModuleAll(perms)}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={styles.permSelectAllText}>
                                                        {allInModuleSelected ? 'Deselect All' : 'Select All'}
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>

                                            <View style={styles.permGrid}>
                                                {perms.map((p: any) => {
                                                    const isChecked = selectedPermIds.includes(p.id);
                                                    return (
                                                        <TouchableOpacity
                                                            key={p.id}
                                                            style={[styles.permItem, isChecked && styles.permItemChecked]}
                                                            onPress={() => togglePermission(p.id)}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text style={[styles.permCheckMark, isChecked && styles.permCheckMarkChecked]}>
                                                                {isChecked ? '☑' : '☐'}
                                                            </Text>
                                                            <View style={{ flex: 1 }}>
                                                                <Text style={[styles.permKeyText, isChecked && styles.permKeyTextChecked]}>
                                                                    {p.key}
                                                                </Text>
                                                                {p.description ? (
                                                                    <Text style={styles.permDescText} numberOfLines={1}>
                                                                        {p.description}
                                                                    </Text>
                                                                ) : null}
                                                            </View>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </View>
                                        </View>
                                    );
                                })}
                            </ScrollView>

                            <View style={[styles.modalActions, { marginTop: 14 }]}>
                                <TouchableOpacity
                                    style={styles.modalCancelBtn}
                                    onPress={() => setRoleModalVisible(false)}
                                    disabled={savingRole}
                                >
                                    <Text style={styles.modalCancelText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.modalSaveBtn, savingRole && { opacity: 0.7 }]}
                                    onPress={handleSaveRole}
                                    disabled={savingRole}
                                >
                                    {savingRole ? (
                                        <ActivityIndicator size="small" color="#ffffff" />
                                    ) : (
                                        <Text style={styles.modalSaveText}>
                                            {isEditingRole ? 'Save Changes' : 'Create Role'}
                                        </Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>

                {/* MODAL: CONFIGURE REGULAR WEEKLY OFF */}
                <Modal
                    visible={weeklyOffModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setWeeklyOffModalVisible(false)}
                >
                    <KeyboardAvoidingView
                        style={{ flex: 1 }}
                        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    >
                        <View style={styles.modalOverlay}>
                            <View style={styles.modalBox}>
                                <View style={styles.modalHeaderRow}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.modalHeader}>
                                            {selectedWeeklyOff ? 'Edit Weekly Off Pattern' : 'Configure Weekly Off'}
                                        </Text>
                                        <Text style={styles.modalSub}>
                                            Select any days from Monday to Sunday as non-working weekly offs
                                        </Text>
                                    </View>
                                    <TouchableOpacity onPress={() => setWeeklyOffModalVisible(false)} style={styles.modalCloseBtn}>
                                        <Text style={styles.modalCloseText}>✕</Text>
                                    </TouchableOpacity>
                                </View>

                                <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                                    {/* Location / Scope */}
                                    <Text style={styles.inputLabel}>LOCATION / SCOPE *</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        placeholder="e.g. Company Default, Noida, or Bengaluru"
                                        placeholderTextColor="#9ca3af"
                                        value={woLocation}
                                        onChangeText={setWoLocation}
                                    />

                                    {/* Quick Presets */}
                                    <Text style={[styles.inputLabel, { marginTop: 12 }]}>QUICK PRESETS</Text>
                                    <View style={styles.presetsRow}>
                                        <TouchableOpacity style={styles.presetPill} onPress={() => applyPreset('5day')}>
                                            <Text style={styles.presetPillText}>⚡ Sat & Sun (5-Day)</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.presetPill} onPress={() => applyPreset('6day')}>
                                            <Text style={styles.presetPillText}>⚡ Sun Only (6-Day)</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.presetPill} onPress={() => applyPreset('gulf')}>
                                            <Text style={styles.presetPillText}>⚡ Fri & Sat</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.presetPill} onPress={() => applyPreset('clear')}>
                                            <Text style={styles.presetPillText}>Clear All</Text>
                                        </TouchableOpacity>
                                    </View>

                                    {/* 7 Days Toggle Buttons (Monday to Sunday) */}
                                    <Text style={[styles.inputLabel, { marginTop: 14 }]}>
                                        SELECT WEEKLY OFF DAYS (MONDAY TO SUNDAY)
                                    </Text>
                                    <View style={styles.daysSelectorRow}>
                                        {ALL_WEEK_DAYS.map((d) => {
                                            const isSelected = woSelectedDays.includes(d.key);
                                            return (
                                                <TouchableOpacity
                                                    key={d.key}
                                                    style={[
                                                        styles.daySelectBtn,
                                                        isSelected ? styles.daySelectBtnActive : styles.daySelectBtnInactive,
                                                    ]}
                                                    onPress={() => toggleWeeklyOffDay(d.key)}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.daySelectShort,
                                                            isSelected ? styles.daySelectShortActive : styles.daySelectShortInactive,
                                                        ]}
                                                    >
                                                        {d.short}
                                                    </Text>
                                                    <Text
                                                        style={[
                                                            styles.daySelectSub,
                                                            isSelected ? styles.daySelectSubActive : styles.daySelectSubInactive,
                                                        ]}
                                                    >
                                                        {isSelected ? '✓ OFF' : 'WORK'}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>

                                    {/* Summary Box */}
                                    <View style={styles.summaryInfoBox}>
                                        <Text style={styles.summaryInfoTitle}>
                                            📋 Selected: {woSelectedDays.length === 0 ? 'No Weekly Off' : woSelectedDays.join(', ')}
                                        </Text>
                                        <Text style={styles.summaryInfoSub}>
                                            {woSelectedDays.length} off day(s) · {7 - woSelectedDays.length} working day(s) per week
                                        </Text>
                                    </View>

                                    {/* Alternate Saturdays Switch */}
                                    <View style={styles.switchRow}>
                                        <View style={{ flex: 1, marginRight: 8 }}>
                                            <Text style={styles.switchTitle}>Alternate Saturdays Off</Text>
                                            <Text style={styles.switchSub}>Declare 2nd & 4th Saturdays of every month as off</Text>
                                        </View>
                                        <Switch
                                            value={woAlternateSat}
                                            onValueChange={setWoAlternateSat}
                                            trackColor={{ false: '#e2e8f0', true: '#0284c7' }}
                                            thumbColor="#ffffff"
                                        />
                                    </View>

                                    {/* Pattern Title / Note */}
                                    <Text style={[styles.inputLabel, { marginTop: 12 }]}>SCHEDULE TITLE / PATTERN NOTE</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        placeholder="e.g. 5-Day Week (Sat & Sun off)"
                                        placeholderTextColor="#9ca3af"
                                        value={woPatternNote}
                                        onChangeText={setWoPatternNote}
                                    />

                                    {/* Effective Date */}
                                    <DatePickerField
                                        label="EFFECTIVE FROM DATE"
                                        value={woEffectiveFrom}
                                        onChange={setWoEffectiveFrom}
                                    />
                                </ScrollView>

                                <View style={[styles.modalActions, { marginTop: 14 }]}>
                                    <TouchableOpacity
                                        style={styles.modalCancelBtn}
                                        onPress={() => setWeeklyOffModalVisible(false)}
                                        disabled={savingWeeklyOff}
                                    >
                                        <Text style={styles.modalCancelText}>Cancel</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.modalSaveBtn, { backgroundColor: '#0284c7' }, savingWeeklyOff && { opacity: 0.7 }]}
                                        onPress={handleSaveWeeklyOff}
                                        disabled={savingWeeklyOff}
                                    >
                                        {savingWeeklyOff ? (
                                            <ActivityIndicator size="small" color="#ffffff" />
                                        ) : (
                                            <Text style={styles.modalSaveText}>Save Weekly Off</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </KeyboardAvoidingView>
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
    topTabsWrapper: {
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderColor: '#e4e4e7',
    },
    topTabsScroll: {
        flexDirection: 'row',
        paddingHorizontal: 12,
        paddingVertical: 8,
        gap: 6,
    },
    topTabBtn: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        alignItems: 'center',
        borderRadius: 8,
        backgroundColor: '#f4f4f5',
    },
    topTabBtnActive: {
        backgroundColor: '#18181b',
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowOffset: { width: 0, height: 1 },
        shadowRadius: 2,
        elevation: 1,
    },
    topTabText: {
        fontSize: 12,
        fontWeight: '500',
        color: '#71717a',
    },
    topTabTextActive: {
        fontWeight: '700',
        color: '#ffffff',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        paddingBottom: 40,
    },
    actionHeroCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#eff6ff',
        borderRadius: 12,
        padding: 14,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#bfdbfe',
    },
    actionHeroLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    actionHeroEmoji: {
        fontSize: 22,
        marginRight: 12,
    },
    actionHeroTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1e40af',
    },
    actionHeroSub: {
        fontSize: 12,
        color: '#3b82f6',
        marginTop: 2,
    },
    actionHeroArrow: {
        fontSize: 20,
        fontWeight: '600',
        color: '#2563eb',
        marginLeft: 8,
    },
    sectionHeading: {
        fontSize: 11,
        fontWeight: '700',
        color: '#71717a',
        letterSpacing: 0.8,
        marginTop: 12,
        marginBottom: 8,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#09090b',
    },
    cardSub: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 2,
    },
    pillBadge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        backgroundColor: '#f4f4f5',
    },
    pillBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#52525b',
    },
    badgeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 8,
    },
    metaChip: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: '#f4f4f5',
    },
    metaChipText: {
        fontSize: 11,
        color: '#52525b',
        fontWeight: '500',
    },
    entitlementsRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#f4f4f5',
    },
    entitlementBox: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: '#fafafa',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#e4e4e7',
        alignItems: 'center',
    },
    entitleKey: {
        fontSize: 10,
        fontWeight: '700',
        color: '#71717a',
    },
    entitleVal: {
        fontSize: 12,
        fontWeight: '700',
        color: '#09090b',
    },
    timelineList: {
        marginTop: 10,
    },
    timelineRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    stepCircle: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: '#2563eb',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    stepNum: {
        color: '#ffffff',
        fontSize: 11,
        fontWeight: '700',
    },
    stepRole: {
        fontSize: 13,
        fontWeight: '600',
        color: '#09090b',
    },
    stepDesc: {
        fontSize: 11,
        color: '#71717a',
    },
    searchInput: {
        borderWidth: 1,
        borderColor: '#e4e4e7',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 13,
        color: '#09090b',
        backgroundColor: '#ffffff',
        marginBottom: 10,
    },
    editHintText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#2563eb',
        marginTop: 8,
    },
    buttonRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 12,
    },
    btn: {
        flex: 1,
        paddingVertical: 9,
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
        fontWeight: '600',
    },
    btnOutline: {
        borderWidth: 1,
        borderColor: '#2563eb',
    },
    btnOutlineText: {
        color: '#2563eb',
        fontSize: 13,
        fontWeight: '600',
    },
    previewBox: {
        marginTop: 12,
        padding: 10,
        backgroundColor: '#f8faff',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#bfdbfe',
    },
    previewHeading: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1e40af',
        marginBottom: 4,
    },
    previewItem: {
        fontSize: 12,
        color: '#334155',
        marginBottom: 2,
    },
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    toggleTitle: {
        fontSize: 13,
        fontWeight: '600',
        color: '#09090b',
    },
    toggleSub: {
        fontSize: 11,
        color: '#71717a',
        marginTop: 1,
    },
    templatePreview: {
        marginTop: 8,
        padding: 8,
        backgroundColor: '#fafafa',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#f4f4f5',
    },
    tplTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#09090b',
    },
    tplBody: {
        fontSize: 11,
        color: '#71717a',
        marginTop: 2,
    },
    logTimeText: {
        fontSize: 11,
        color: '#a1a1aa',
    },
    logActor: {
        fontSize: 12,
        color: '#52525b',
        fontWeight: '600',
        marginTop: 2,
    },
    logDetails: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 2,
    },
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
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 18,
        maxHeight: '90%',
    },
    modalHeader: {
        fontSize: 17,
        fontWeight: '700',
        color: '#09090b',
    },
    modalSub: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 2,
        marginBottom: 12,
    },
    inputLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#52525b',
        marginBottom: 3,
        marginTop: 6,
        textTransform: 'uppercase',
    },
    modalInput: {
        borderWidth: 1,
        borderColor: '#e4e4e7',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 7,
        fontSize: 13,
        color: '#09090b',
        backgroundColor: '#fafafa',
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 16,
    },
    modalCancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#f4f4f5',
    },
    modalCancelText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#52525b',
    },
    modalSaveBtn: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#2563eb',
    },
    modalSaveText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#ffffff',
    },
    typeBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: '#f4f4f5',
    },
    typeBtnActive: {
        backgroundColor: '#2563eb',
    },
    typeBtnText: {
        fontSize: 11,
        color: '#52525b',
        fontWeight: '600',
    },
    typeBtnTextActive: {
        color: '#ffffff',
    },
    permModuleBox: {
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 10,
        marginBottom: 10,
    },
    permModuleHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    permModuleTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1e293b',
    },
    permSelectAllBtn: {
        paddingVertical: 3,
        paddingHorizontal: 8,
        backgroundColor: '#e2e8f0',
        borderRadius: 6,
    },
    permSelectAllText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#334155',
    },
    permGrid: {
        gap: 6,
    },
    permItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 8,
    },
    permItemChecked: {
        borderColor: '#2563eb',
        backgroundColor: '#eff6ff',
    },
    permCheckMark: {
        fontSize: 16,
        marginRight: 8,
        color: '#94a3b8',
    },
    permCheckMarkChecked: {
        color: '#2563eb',
        fontWeight: '700',
    },
    permKeyText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#1e293b',
    },
    permKeyTextChecked: {
        color: '#1d4ed8',
    },
    permDescText: {
        fontSize: 10,
        color: '#64748b',
        marginTop: 1,
    },
    empRoleBadge: {
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    empRoleBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    roleMultiSelectBox: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 10,
    },
    roleSelectChip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        backgroundColor: '#f8fafc',
    },
    roleSelectChipActive: {
        backgroundColor: '#eff6ff',
        borderColor: '#2563eb',
    },
    roleSelectChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
    },
    roleSelectChipTextActive: {
        color: '#1d4ed8',
        fontWeight: '700',
    },
    roleHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 6,
        marginBottom: 6,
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
        maxHeight: 220,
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
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 18,
        marginBottom: 8,
    },
    sectionSubText: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 1,
    },
    addWeeklyOffBtn: {
        backgroundColor: '#0284c7',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    addWeeklyOffBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#ffffff',
    },
    editPillBtn: {
        backgroundColor: '#e0f2fe',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    editPillBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0369a1',
    },
    deletePillBtn: {
        backgroundColor: '#fee2e2',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    deletePillBtnText: {
        fontSize: 12,
    },
    sevenDayRow: {
        flexDirection: 'row',
        gap: 5,
        marginVertical: 10,
    },
    dayDisplayPill: {
        flex: 1,
        paddingVertical: 6,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dayDisplayPillOff: {
        backgroundColor: '#fef3c7',
        borderWidth: 1,
        borderColor: '#fde68a',
    },
    dayDisplayPillWork: {
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    dayDisplayDayText: {
        fontSize: 11,
        fontWeight: '800',
    },
    dayDisplayDayTextOff: {
        color: '#92400e',
    },
    dayDisplayDayTextWork: {
        color: '#64748b',
    },
    dayDisplayStatusText: {
        fontSize: 9,
        fontWeight: '700',
        marginTop: 1,
    },
    dayDisplayStatusTextOff: {
        color: '#b45309',
    },
    dayDisplayStatusTextWork: {
        color: '#94a3b8',
    },
    presetsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 10,
    },
    presetPill: {
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 6,
    },
    presetPillText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#334155',
    },
    daysSelectorRow: {
        flexDirection: 'row',
        gap: 5,
        marginBottom: 10,
    },
    daySelectBtn: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    daySelectBtnActive: {
        backgroundColor: '#0284c7',
        borderWidth: 1,
        borderColor: '#0369a1',
    },
    daySelectBtnInactive: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    daySelectShort: {
        fontSize: 12,
        fontWeight: '800',
    },
    daySelectShortActive: {
        color: '#ffffff',
    },
    daySelectShortInactive: {
        color: '#475569',
    },
    daySelectSub: {
        fontSize: 9,
        fontWeight: '700',
        marginTop: 2,
    },
    daySelectSubActive: {
        color: '#e0f2fe',
    },
    daySelectSubInactive: {
        color: '#94a3b8',
    },
    summaryInfoBox: {
        backgroundColor: '#f0f9ff',
        borderWidth: 1,
        borderColor: '#bae6fd',
        padding: 10,
        borderRadius: 8,
        marginBottom: 12,
    },
    summaryInfoTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0369a1',
    },
    summaryInfoSub: {
        fontSize: 11,
        color: '#0284c7',
        marginTop: 2,
    },
    switchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 12,
        borderRadius: 8,
        marginBottom: 12,
    },
    switchTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#1e293b',
    },
    switchSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    modalHeaderRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    modalCloseBtn: {
        padding: 4,
    },
    modalCloseText: {
        fontSize: 18,
        color: '#64748b',
        fontWeight: 'bold',
    },
});

