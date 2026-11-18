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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import apiClient from '../api/client';
import { colors } from '../constants/theme';

type AdminHubTab = 'policies' | 'directory' | 'roles' | 'operations' | 'settings';

export default function AdminHubScreen({ navigation, route }: { navigation: any; route?: any }) {
    const [activeTab, setActiveTab] = useState<AdminHubTab>(route?.params?.initialTab || 'policies');
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Tab 1: Policies, Workflows & Weekly Offs
    const [policies, setPolicies] = useState<any[]>([]);
    const [workflows, setWorkflows] = useState<any[]>([]);
    const [weeklyOffs, setWeeklyOffs] = useState<any[]>([]);

    // Tab 2: HR Directory
    const [employees, setEmployees] = useState<any[]>([]);
    const [employeeSearch, setEmployeeSearch] = useState('');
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

    // User Permissions & Roles Modal
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [userPermModalVisible, setUserPermModalVisible] = useState(false);
    const [selectedUserForPerms, setSelectedUserForPerms] = useState<any>(null);
    const [userAssignedRoles, setUserAssignedRoles] = useState<string[]>([]);
    const [userDirectPermKeys, setUserDirectPermKeys] = useState<string[]>([]);
    const [savingUserPerms, setSavingUserPerms] = useState(false);
    const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});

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

    // Tab 5: Settings & Audit
    const [workSettings, setWorkSettings] = useState<any>({
        timeLogLockDay: 'Monday (11:59 PM)',
        dailyTimesheetReminder: true,
        workloadRedThreshold: 100,
    });
    const [notificationTemplates, setNotificationTemplates] = useState<any[]>([]);
    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [roleDropdownVisible, setRoleDropdownVisible] = useState(false);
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
                auditRes,
                rolesRes,
                permsRes,
                meRes,
            ] = await Promise.all([
                apiClient.get('/admin/leave-policies').catch(() => ({ data: [] })),
                apiClient.get('/admin/approval-workflows').catch(() => ({ data: [] })),
                apiClient.get('/admin/weekly-offs').catch(() => ({ data: [] })),
                apiClient.get('/admin/employees').catch(() => ({ data: [] })),
                apiClient.get('/admin/work-settings').catch(() => ({ data: {} })),
                apiClient.get('/admin/notification-templates').catch(() => ({ data: [] })),
                apiClient.get('/admin/audit-logs').catch(() => ({ data: [] })),
                apiClient.get('/roles').catch(() => ({ data: [] })),
                apiClient.get('/permissions').catch(() => ({ data: { grouped: {} } })),
                apiClient.get('/auth/me').catch(() => ({ data: { user: null } })),
            ]);

            setPolicies(Array.isArray(polRes.data) ? polRes.data : []);
            setWorkflows(Array.isArray(wfRes.data) ? wfRes.data : []);
            setWeeklyOffs(Array.isArray(offRes.data) ? offRes.data : []);
            setEmployees(Array.isArray(empRes.data) ? empRes.data : []);
            if (wsRes.data && Object.keys(wsRes.data).length > 0) setWorkSettings(wsRes.data);
            setNotificationTemplates(Array.isArray(notifRes.data) ? notifRes.data : []);
            setAuditLogs(Array.isArray(auditRes.data) ? auditRes.data : []);
            setRoles(Array.isArray(rolesRes.data) ? rolesRes.data : []);
            if (meRes.data?.user) setCurrentUser(meRes.data.user);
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
        setEmpModalVisible(true);
    };

    const handleSaveEmployee = async () => {
        if (!selectedEmployee) return;
        if (empRoles.length === 0) {
            Alert.alert('Role Required', 'Employee must have at least one role assigned.');
            return;
        }
        try {
            setLoading(true);
            const res = await apiClient.patch(`/admin/employees/${selectedEmployee.id}`, {
                department: empDept,
                designation: empDesig,
                location: empLoc,
                reportingManagerId: empManagerId || null,
                joiningDate: empJoining,
                dateOfBirth: empDOB,
                isActive: empActive,
                roles: empRoles,
            });

            Alert.alert('Success', res.data?.message || 'Employee profile updated');
            setEmpModalVisible(false);
            fetchAllData();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to update employee');
            setLoading(false);
        }
    };

    // User Permissions Management Helpers & Handlers
    const canManagePermissions = useMemo(() => {
        if (!currentUser) return true;
        if (currentUser.role === 'Super Admin') return true;
        if (Array.isArray(currentUser.roles) && currentUser.roles.some((r: any) => r.name === 'Super Admin' || r.slug === 'super_admin')) return true;
        if (Array.isArray(currentUser.permissions) && (currentUser.permissions.includes('user.edit_permissions') || currentUser.permissions.includes('role.assign_to_user'))) return true;
        return false;
    }, [currentUser]);

    const roleInheritedPermKeys = useMemo(() => {
        const set = new Set<string>();
        for (const rName of userAssignedRoles) {
            const found = roles.find(r => r.name === rName || r.slug === rName);
            if (found && Array.isArray(found.permissions)) {
                for (const p of found.permissions) set.add(p.key);
            }
        }
        return set;
    }, [userAssignedRoles, roles]);

    const openUserPermissionsModal = (emp: any) => {
        setSelectedUserForPerms(emp);
        const existingRoles = Array.isArray(emp.roles) && emp.roles.length > 0
            ? emp.roles.map((r: any) => r.name || r)
            : (emp.role ? [emp.role] : ['Employee']);
        setUserAssignedRoles(existingRoles);
        const existingDirect = Array.isArray(emp.directPermissions)
            ? emp.directPermissions.map((p: any) => p.key || p)
            : [];
        setUserDirectPermKeys(existingDirect);
        setUserPermModalVisible(true);
    };

    const toggleDirectPermission = (permKey: string) => {
        setUserDirectPermKeys(prev => {
            if (prev.includes(permKey)) {
                return prev.filter(k => k !== permKey);
            } else {
                return [...prev, permKey];
            }
        });
    };

    const handleSaveUserPermissions = async () => {
        if (!selectedUserForPerms) return;
        if (userAssignedRoles.length === 0) {
            Alert.alert('Role Required', 'User must keep at least one assigned role.');
            return;
        }
        try {
            setSavingUserPerms(true);
            const res = await apiClient.patch(`/admin/employees/${selectedUserForPerms.id}`, {
                roles: userAssignedRoles,
                permissions: userDirectPermKeys,
            });
            Alert.alert('Success', res.data?.message || 'User permissions & roles updated successfully');
            setUserPermModalVisible(false);
            fetchAllData();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to update permissions');
        } finally {
            setSavingUserPerms(false);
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
                        <Text style={styles.headerTitle}>Admin Hub (SCR-AD-01)</Text>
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
                    <TouchableOpacity
                        style={[styles.topTabBtn, activeTab === 'policies' && styles.topTabBtnActive]}
                        onPress={() => setActiveTab('policies')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.topTabText, activeTab === 'policies' && styles.topTabTextActive]}>
                            Policies
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.topTabBtn, activeTab === 'directory' && styles.topTabBtnActive]}
                        onPress={() => setActiveTab('directory')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.topTabText, activeTab === 'directory' && styles.topTabTextActive]}>
                            HR Directory
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.topTabBtn, activeTab === 'roles' && styles.topTabBtnActive]}
                        onPress={() => setActiveTab('roles')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.topTabText, activeTab === 'roles' && styles.topTabTextActive]}>
                            Roles & RBAC
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.topTabBtn, activeTab === 'operations' && styles.topTabBtnActive]}
                        onPress={() => setActiveTab('operations')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.topTabText, activeTab === 'operations' && styles.topTabTextActive]}>
                            Operations
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.topTabBtn, activeTab === 'settings' && styles.topTabBtnActive]}
                        onPress={() => setActiveTab('settings')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.topTabText, activeTab === 'settings' && styles.topTabTextActive]}>
                            Settings & Logs
                        </Text>
                    </TouchableOpacity>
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
                                            <Text style={styles.actionHeroTitle}>Configure Leave Types (SCR-AD-02)</Text>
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

                                {/* Weekly Offs */}
                                <Text style={styles.sectionHeading}>WEEKLY OFF PATTERNS BY LOCATION</Text>
                                {weeklyOffs.map((wo, idx) => (
                                    <View key={idx} style={styles.card}>
                                        <Text style={styles.cardTitle}>{wo.location}</Text>
                                        <Text style={styles.cardSub}>{wo.pattern}</Text>
                                        <View style={styles.badgeRow}>
                                            {wo.daysOff?.map((d: string, dIdx: number) => (
                                                <View key={dIdx} style={[styles.metaChip, { backgroundColor: '#fef3c7' }]}>
                                                    <Text style={[styles.metaChipText, { color: '#92400e' }]}>🗓️ {d}</Text>
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}

                        {/* TAB 2: HR DIRECTORY & PROFILES */}
                        {activeTab === 'directory' && (
                            <View>
                                {/* Shortcut to Create Account */}
                                <TouchableOpacity
                                    style={styles.actionHeroCard}
                                    onPress={() => navigation.navigate('CreateUserAccount')}
                                    activeOpacity={0.8}
                                >
                                    <View style={styles.actionHeroLeft}>
                                        <Text style={styles.actionHeroEmoji}>➕</Text>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.actionHeroTitle}>Create User Account (Super Admin)</Text>
                                            <Text style={styles.actionHeroSub}>Provision new account with temporary password & approver</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.actionHeroArrow}>›</Text>
                                </TouchableOpacity>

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
                                                    {emp.directPermissions && emp.directPermissions.length > 0 && (
                                                        <View style={styles.directPermTag}>
                                                            <Text style={styles.directPermTagText}>⚡ {emp.directPermissions.length} Direct</Text>
                                                        </View>
                                                    )}
                                                </View>
                                            </View>
                                            <View style={[styles.pillBadge, { backgroundColor: emp.isActive ? '#f0fdf4' : '#fef2f2' }]}>
                                                <Text style={[styles.pillBadgeText, { color: emp.isActive ? '#166534' : '#991b1b' }]}>
                                                    {emp.isActive ? 'ACTIVE' : 'INACTIVE'}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.badgeRow}>
                                            <View style={styles.metaChip}><Text style={styles.metaChipText}>📍 {emp.location || 'Noida'}</Text></View>
                                            <View style={styles.metaChip}><Text style={styles.metaChipText}>📅 Joined: {emp.joiningDate || '2021-01-01'}</Text></View>
                                            <View style={styles.metaChip}><Text style={styles.metaChipText}>🎂 DOB: {emp.dateOfBirth || '—'}</Text></View>
                                        </View>

                                        <View style={styles.cardActionsRow}>
                                            <TouchableOpacity
                                                style={styles.cardActionEditBtn}
                                                onPress={() => openEmployeeEdit(emp)}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={styles.cardActionEditText}>✏️ Edit Profile</Text>
                                            </TouchableOpacity>

                                            {canManagePermissions && (
                                                <TouchableOpacity
                                                    style={styles.cardActionPermBtn}
                                                    onPress={() => openUserPermissionsModal(emp)}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={styles.cardActionPermText}>🛡️ Permissions</Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}

                        {/* TAB: ROLES & GRANULAR RBAC */}
                        {activeTab === 'roles' && (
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
                                    <TouchableOpacity
                                        style={[styles.btn, styles.btnPrimary, { paddingHorizontal: 12, flex: undefined }]}
                                        onPress={handleOpenCreateRole}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={styles.btnPrimaryText}>+ New Role</Text>
                                    </TouchableOpacity>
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
                                                                {r.isSystem ? '🔒 SYSTEM' : '⚙️ CUSTOM'}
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
                                                        🔑 {isSuperAdminRole ? 'All Permissions (Bypass)' : `${permCount} Permissions`}
                                                    </Text>
                                                </View>
                                                <View style={styles.metaChip}>
                                                    <Text style={styles.metaChipText}>
                                                        👥 {userCount} {userCount === 1 ? 'User' : 'Users'} Assigned
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={[styles.buttonRow, { marginTop: 10 }]}>
                                                {!isSuperAdminRole && (
                                                    <TouchableOpacity
                                                        style={[styles.btn, styles.btnOutline]}
                                                        onPress={() => handleOpenEditRole(r)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text style={styles.btnOutlineText}>Configure Permissions</Text>
                                                    </TouchableOpacity>
                                                )}

                                                {!r.isSystem && (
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

                                <Text style={styles.sectionHeading}>AUDIT TRAIL & CHANGE LOG</Text>
                                {auditLogs.map(log => (
                                    <View key={log.id} style={styles.card}>
                                        <View style={styles.cardHeaderRow}>
                                            <Text style={styles.cardTitle}>{log.action}</Text>
                                            <Text style={styles.logTimeText}>
                                                {new Date(log.createdAt).toLocaleDateString()}
                                            </Text>
                                        </View>
                                        <Text style={styles.logActor}>
                                            👤 {log.actorName} ({log.actorRole})
                                        </Text>
                                        <Text style={styles.logDetails}>{log.details}</Text>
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
                            <Text style={styles.inputLabel}>ASSIGNED ROLES (MULTI-SELECT)</Text>
                            <View style={styles.roleMultiSelectBox}>
                                {roles.map(r => {
                                    const rName = r.name || r;
                                    const isAssigned = empRoles.includes(rName);
                                    return (
                                        <TouchableOpacity
                                            style={styles.roleDropdown}
                                            onPress={() => setRoleDropdownVisible(true)}
                                        >

                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <Text style={styles.inputLabel}>DESIGNATION</Text>
                            <TextInput style={styles.modalInput} value={empDesig} onChangeText={setEmpDesig} />

                            <Text style={styles.inputLabel}>DEPARTMENT</Text>
                            <TextInput style={styles.modalInput} value={empDept} onChangeText={setEmpDept} />

                            <Text style={styles.inputLabel}>LOCATION / WORK SITE</Text>
                            <TextInput style={styles.modalInput} value={empLoc} onChangeText={setEmpLoc} />

                            <Text style={styles.inputLabel}>JOINING DATE (YYYY-MM-DD)</Text>
                            <TextInput style={styles.modalInput} value={empJoining} onChangeText={setEmpJoining} />

                            <Text style={styles.inputLabel}>DATE OF BIRTH (YYYY-MM-DD)</Text>
                            <TextInput style={styles.modalInput} value={empDOB} onChangeText={setEmpDOB} />

                            <View style={styles.toggleRow}>
                                <Text style={styles.toggleTitle}>Active Employment Status</Text>
                                <Switch value={empActive} onValueChange={setEmpActive} />
                            </View>
                        </ScrollView>

                        <View style={styles.modalActions}>
                            <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setEmpModalVisible(false)}>
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSaveEmployee}>
                                <Text style={styles.modalSaveText}>Save Changes</Text>
                            </TouchableOpacity>
                        </View>

                        {canManagePermissions && (
                            <TouchableOpacity
                                style={styles.openPermsModalBtn}
                                onPress={() => {
                                    setEmpModalVisible(false);
                                    openUserPermissionsModal(selectedEmployee);
                                }}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.openPermsModalBtnText}>
                                    🛡️ Configure Granular Permissions & Overrides ›
                                </Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </Modal>

            {/* MODAL: EDIT USER PERMISSIONS & ROLES */}
            <Modal
                visible={userPermModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setUserPermModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalBox, { maxHeight: '90%', paddingBottom: 12 }]}>
                        <View style={styles.userPermHeaderRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalHeader}>User Permissions & Roles</Text>
                                <Text style={styles.modalSub}>
                                    {selectedUserForPerms?.fullName} ({selectedUserForPerms?.employeeCode}) · {selectedUserForPerms?.department}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.closeRoundBtn}
                                onPress={() => setUserPermModalVisible(false)}
                            >
                                <Text style={styles.closeRoundBtnText}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                            {/* 1. ASSIGNED ROLES */}
                            <Text style={styles.inputLabel}>ASSIGNED ROLES (MULTI-SELECT)</Text>
                            <View style={styles.roleMultiSelectBox}>
                                {roles.map(r => {
                                    const rName = r.name || r;
                                    const isAssigned = userAssignedRoles.includes(rName);
                                    return (
                                        <TouchableOpacity
                                            key={r.id || rName}
                                            style={[styles.roleSelectChip, isAssigned && styles.roleSelectChipActive]}
                                            onPress={() => {
                                                if (isAssigned) {
                                                    if (userAssignedRoles.length === 1) {
                                                        Alert.alert('Role Required', 'User must keep at least one role assigned.');
                                                        return;
                                                    }
                                                    setUserAssignedRoles(userAssignedRoles.filter(x => x !== rName));
                                                } else {
                                                    setUserAssignedRoles([...userAssignedRoles, rName]);
                                                }
                                            }}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={[styles.roleSelectChipText, isAssigned && styles.roleSelectChipTextActive]}>
                                                {isAssigned ? '✓ ' : '+ '}{rName}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* 2. GRANULAR PERMISSIONS MATRIX */}
                            <View style={styles.matrixHeaderRow}>
                                <Text style={styles.inputLabel}>GRANULAR PERMISSIONS SELECTION</Text>
                                <View style={styles.effectiveCountPill}>
                                    <Text style={styles.effectiveCountPillText}>
                                        {new Set([...Array.from(roleInheritedPermKeys), ...userDirectPermKeys]).size} ACTIVE
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.matrixHintText}>
                                Blue = Role Inherited · Green = Direct User Grant · Tap any permission to toggle direct override
                            </Text>

                            {Object.entries(groupedPermissions).map(([moduleKey, perms]) => {
                                const isCollapsed = collapsedModules[moduleKey] === true;
                                const activeCount = perms.filter((p: any) => roleInheritedPermKeys.has(p.key) || userDirectPermKeys.includes(p.key)).length;

                                return (
                                    <View key={moduleKey} style={styles.userPermModuleCard}>
                                        <TouchableOpacity
                                            style={styles.userPermModuleHeader}
                                            onPress={() => setCollapsedModules(prev => ({ ...prev, [moduleKey]: !prev[moduleKey] }))}
                                            activeOpacity={0.7}
                                        >
                                            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                                                <Text style={styles.userPermModuleTitle}>{moduleKey.toUpperCase()}</Text>
                                                <View style={styles.moduleCountPill}>
                                                    <Text style={styles.moduleCountPillText}>{activeCount}/{perms.length} active</Text>
                                                </View>
                                            </View>
                                            <Text style={styles.accordionChevron}>{isCollapsed ? '▼' : '▲'}</Text>
                                        </TouchableOpacity>

                                        {!isCollapsed && (
                                            <View style={styles.userPermModuleBody}>
                                                {perms.map((p: any) => {
                                                    const isInherited = roleInheritedPermKeys.has(p.key);
                                                    const isDirect = userDirectPermKeys.includes(p.key);
                                                    const isEffective = isInherited || isDirect;

                                                    return (
                                                        <TouchableOpacity
                                                            key={p.id || p.key}
                                                            style={[
                                                                styles.userPermItemRow,
                                                                isDirect && styles.userPermItemRowDirect,
                                                                isInherited && !isDirect && styles.userPermItemRowInherited,
                                                            ]}
                                                            onPress={() => toggleDirectPermission(p.key)}
                                                            activeOpacity={0.7}
                                                        >
                                                            <View style={[
                                                                styles.permCheckbox,
                                                                isDirect && styles.permCheckboxDirect,
                                                                isInherited && !isDirect && styles.permCheckboxInherited,
                                                            ]}>
                                                                {isEffective && <Text style={styles.permCheckboxCheck}>✓</Text>}
                                                            </View>

                                                            <View style={{ flex: 1, marginLeft: 8 }}>
                                                                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                                                    <Text style={[styles.permKeyName, isEffective && styles.permKeyNameActive]}>
                                                                        {p.key}
                                                                    </Text>
                                                                    {isDirect && (
                                                                        <View style={styles.directTag}>
                                                                            <Text style={styles.directTagText}>⚡ DIRECT</Text>
                                                                        </View>
                                                                    )}
                                                                    {isInherited && (
                                                                        <View style={styles.inheritedTag}>
                                                                            <Text style={styles.inheritedTagText}>ROLES INHERITED</Text>
                                                                        </View>
                                                                    )}
                                                                </View>
                                                                <Text style={styles.permDescSub}>{p.description || p.action}</Text>
                                                            </View>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </View>
                                        )}
                                    </View>
                                );
                            })}
                        </ScrollView>

                        {/* MODAL ACTIONS */}
                        <View style={[styles.modalActions, { marginTop: 12 }]}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setUserPermModalVisible(false)}
                                disabled={savingUserPerms}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalSaveBtn, savingUserPerms && { opacity: 0.7 }]}
                                onPress={handleSaveUserPermissions}
                                disabled={savingUserPerms}
                                activeOpacity={0.8}
                            >
                                {savingUserPerms ? (
                                    <ActivityIndicator size="small" color="#ffffff" />
                                ) : (
                                    <Text style={styles.modalSaveText}>
                                        Save Permissions ({new Set([...Array.from(roleInheritedPermKeys), ...userDirectPermKeys]).size} Active)
                                    </Text>
                                )}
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
    roleDropdown: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 8,
        padding: 12,
        marginVertical: 8,
    },

    roleDropdownText: {
        flex: 1,
        color: '#333',
    },

    dropdownOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'center',
        padding: 25,
    },

    roleDropdownContainer: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        elevation: 5,
    },

    dropdownTitle: {
        fontSize: 17,
        fontWeight: 'bold',
        marginBottom: 12,
    },

    roleDropdownItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },

    dropdownDone: {
        backgroundColor: '#2563eb',
        padding: 12,
        borderRadius: 8,
        alignItems: 'center',
        marginTop: 12,
    },

    dropdownDoneText: {
        color: '#fff',
        fontWeight: 'bold',
    },
    directPermTag: {
        backgroundColor: '#dcfce7',
        borderWidth: 1,
        borderColor: '#86efac',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    directPermTagText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#15803d',
    },
    cardActionsRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
    },
    cardActionEditBtn: {
        flex: 1,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderRadius: 6,
        backgroundColor: '#f4f4f5',
        alignItems: 'center',
    },
    cardActionEditText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#3f3f46',
    },
    cardActionPermBtn: {
        flex: 1,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderRadius: 6,
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
        alignItems: 'center',
    },
    cardActionPermText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    openPermsModalBtn: {
        marginTop: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#93c5fd',
        alignItems: 'center',
    },
    openPermsModalBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    userPermHeaderRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    closeRoundBtn: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 10,
    },
    closeRoundBtnText: {
        fontSize: 13,
        fontWeight: '800',
        color: '#475569',
    },
    matrixHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 12,
        marginBottom: 2,
    },
    effectiveCountPill: {
        backgroundColor: '#dbeafe',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
    },
    effectiveCountPillText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#1e40af',
    },
    matrixHintText: {
        fontSize: 11,
        color: '#64748b',
        marginBottom: 10,
    },
    userPermModuleCard: {
        backgroundColor: '#ffffff',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 8,
        overflow: 'hidden',
    },
    userPermModuleHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: '#f8fafc',
    },
    userPermModuleTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1e293b',
        marginRight: 8,
    },
    moduleCountPill: {
        backgroundColor: '#e2e8f0',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    moduleCountPillText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#334155',
    },
    accordionChevron: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '800',
    },
    userPermModuleBody: {
        padding: 8,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
    },
    userPermItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 7,
        paddingHorizontal: 8,
        borderRadius: 6,
        marginBottom: 4,
        backgroundColor: '#ffffff',
    },
    userPermItemRowDirect: {
        backgroundColor: '#f0fdf4',
        borderWidth: 1,
        borderColor: '#bbf7d0',
    },
    userPermItemRowInherited: {
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
    },
    permCheckbox: {
        width: 18,
        height: 18,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#94a3b8',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ffffff',
    },
    permCheckboxDirect: {
        backgroundColor: '#16a34a',
        borderColor: '#16a34a',
    },
    permCheckboxInherited: {
        backgroundColor: '#2563eb',
        borderColor: '#2563eb',
    },
    permCheckboxCheck: {
        color: '#ffffff',
        fontSize: 11,
        fontWeight: '900',
    },
    permKeyName: {
        fontSize: 12,
        fontWeight: '600',
        color: '#1e293b',
    },
    permKeyNameActive: {
        fontWeight: '700',
    },
    directTag: {
        backgroundColor: '#dcfce7',
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 4,
    },
    directTagText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#15803d',
    },
    inheritedTag: {
        backgroundColor: '#dbeafe',
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 4,
    },
    inheritedTagText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#1e40af',
    },
    permDescSub: {
        fontSize: 10,
        color: '#64748b',
        marginTop: 2,
    },
});

