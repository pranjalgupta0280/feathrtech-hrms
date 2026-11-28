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
import * as DocumentPicker from 'expo-document-picker';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';
import DatePickerField from '../../components/DatePickerField';

type AdminHubTab = 'directory' | 'roles' | 'operations';

export default function AdminHubScreen({ navigation, route }: { navigation: any; route?: any }) {
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [activeTab, setActiveTab] = useState<AdminHubTab>(route?.params?.initialTab || 'directory');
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

    const canEditPassword = useMemo(() => {
        return isSuperAdmin(currentUser) || hasPermission(currentUser, 'user.edit_password');
    }, [currentUser]);

    // Automatic tab fallback if user does not have permission for the current activeTab
    useEffect(() => {
        if (!currentUser) return;
        if (activeTab === 'roles' && !canViewRoles) {
            if (canViewDirectory) setActiveTab('directory');
            else if (canViewOperations) setActiveTab('operations');
        } else if (activeTab === 'operations' && !canViewOperations) {
            if (canViewDirectory) setActiveTab('directory');
            else if (canViewRoles) setActiveTab('roles');
        } else if (activeTab === 'directory' && !canViewDirectory) {
            if (canViewRoles) setActiveTab('roles');
            else if (canViewOperations) setActiveTab('operations');
        }
    }, [currentUser, activeTab, canViewRoles, canViewDirectory, canViewOperations]);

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
    const [empReportingManagerIds, setEmpReportingManagerIds] = useState<string[]>([]);
    const [empRmPickerLevel, setEmpRmPickerLevel] = useState<number | null>(null);
    const [empRmModalVisible, setEmpRmModalVisible] = useState(false);
    const [availableApprovers, setAvailableApprovers] = useState<any[]>([]);
    const [empJoining, setEmpJoining] = useState('');
    const [empDOB, setEmpDOB] = useState('');
    const [empActive, setEmpActive] = useState(true);
    const [empRoles, setEmpRoles] = useState<string[]>([]);
    const [empDirectPerms, setEmpDirectPerms] = useState<string[]>([]);
    const [empDirectPermsOpen, setEmpDirectPermsOpen] = useState(false);
    const [empDirectPermSearch, setEmpDirectPermSearch] = useState('');
    const [empNewPassword, setEmpNewPassword] = useState('');
    const [showEmpPassword, setShowEmpPassword] = useState(false);
    const [empEmail, setEmpEmail] = useState('');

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

    // Leave Balance Adjustments State
    const [adjustModalVisible, setAdjustModalVisible] = useState(false);
    const [adjustTab, setAdjustTab] = useState<'single' | 'file'>('single');
    const [adjustAction, setAdjustAction] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
    const [targetUserId, setTargetUserId] = useState('');
    const [targetLeaveTypeId, setTargetLeaveTypeId] = useState('');
    const [adjustmentDays, setAdjustmentDays] = useState('');
    const [adjustReason, setAdjustReason] = useState('');
    const [adjustEmployeeSearch, setAdjustEmployeeSearch] = useState('');
    const [showAdjustEmployeePicker, setShowAdjustEmployeePicker] = useState(false);
    const [targetUserBalances, setTargetUserBalances] = useState<any[]>([]);
    const [adjusting, setAdjusting] = useState(false);
    const [leaveTypesList, setLeaveTypesList] = useState<any[]>([]);
    const [showLeaveTypeDropdown, setShowLeaveTypeDropdown] = useState(false);

    // Bulk File Adjustment State
    const [bulkFile, setBulkFile] = useState<any | null>(null);
    const [bulkCsvText, setBulkCsvText] = useState('');
    const [bulkDefaultReason, setBulkDefaultReason] = useState('');
    const [bulkProcessing, setBulkProcessing] = useState(false);
    const [bulkResult, setBulkResult] = useState<any | null>(null);

    useEffect(() => {
        if (route?.params?.openAdjustModal) {
            setAdjustModalVisible(true);
            if (route?.params?.initialTab) {
                setActiveTab(route.params.initialTab);
            }
        }
    }, [route?.params?.openAdjustModal, route?.params?.initialTab]);

    useEffect(() => {
        if (targetUserId) {
            apiClient.get(`/leaves/balances?userId=${targetUserId}`)
                .then(res => {
                    if (Array.isArray(res.data)) {
                        setTargetUserBalances(res.data);
                    }
                })
                .catch(() => { });
        } else {
            setTargetUserBalances([]);
        }
    }, [targetUserId]);

    const fetchAllData = useCallback(async () => {
        try {
            setLoading(true);
            const [
                empRes,
                rolesRes,
                permsRes,
                ltRes,
            ] = await Promise.all([
                apiClient.get('/admin/employees').catch(() => ({ data: [] })),
                apiClient.get('/roles').catch(() => ({ data: [] })),
                apiClient.get('/permissions').catch(() => ({ data: { grouped: {} } })),
                apiClient.get('/leaves/types').catch(() => ({ data: [] })),
            ]);

            setEmployees(Array.isArray(empRes.data) ? empRes.data : []);
            setRoles(Array.isArray(rolesRes.data) ? rolesRes.data : []);
            if (Array.isArray(ltRes.data) && ltRes.data.length > 0) {
                setLeaveTypesList(ltRes.data);
                setTargetLeaveTypeId((prev) => prev || ltRes.data[0].id);
            } else {
                setLeaveTypesList([]);
            }
            apiClient.get('/admin/approvers').then(res => {
                if (Array.isArray(res.data)) setAvailableApprovers(res.data);
            }).catch(() => { });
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

        const initialRmIds = Array.isArray(emp.reportingManagerIds) && emp.reportingManagerIds.length > 0
            ? emp.reportingManagerIds
            : (emp.reportingManagerId ? [emp.reportingManagerId] : []);
        setEmpReportingManagerIds(initialRmIds);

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
        setEmpEmail(emp.email || '');
        setEmpNewPassword('');
        setShowEmpPassword(false);
        setRoleDropdownVisible(false);
        setEmpModalVisible(true);
    };

    // Reporting Manager Level Selection for HR Profile
    const openEmpRmPicker = (levelIdx: number) => {
        setEmpRmPickerLevel(levelIdx);
        setEmpRmModalVisible(true);
    };

    const handleAddEmpRmLevel = () => {
        if (empReportingManagerIds.length >= 3) return;
        const candidateApprovers = availableApprovers.length > 0 ? availableApprovers : employees;
        const unused = candidateApprovers.find(a => a.id !== selectedEmployee?.id && !empReportingManagerIds.includes(a.id));
        if (unused) {
            setEmpReportingManagerIds(prev => [...prev, unused.id]);
        } else {
            openEmpRmPicker(empReportingManagerIds.length);
        }
    };

    const handleRemoveEmpRmLevel = (index: number) => {
        if (empReportingManagerIds.length <= 1) {
            Alert.alert('Minimum 1 Approver', 'At least 1 reporting manager is required.');
            return;
        }
        setEmpReportingManagerIds(prev => prev.filter((_, i) => i !== index));
    };

    const handleSelectEmpRm = (approverId: string) => {
        if (empRmPickerLevel === null) return;
        setEmpReportingManagerIds(prev => {
            const next = [...prev];
            next[empRmPickerLevel] = approverId;
            return next;
        });
        setEmpRmModalVisible(false);
        setEmpRmPickerLevel(null);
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

        const isEmpSuperAdmin = empRoles.some(r => r.toLowerCase().includes('super admin')) || selectedEmployee.role === 'Super Admin';
        if (!isEmpSuperAdmin) {
            if (empReportingManagerIds.length < 1 || empReportingManagerIds.length > 3) {
                Alert.alert('Reporting Managers Required', 'Please configure between 1 and 3 reporting managers for approval workflow.');
                return;
            }
            if (new Set(empReportingManagerIds).size !== empReportingManagerIds.length) {
                Alert.alert('Duplicate Approvers', 'Please select distinct managers for each approval level.');
                return;
            }
        }

        if (empNewPassword.trim()) {
            if (empNewPassword.trim().length < 6) {
                Alert.alert('Validation Error', 'Password must be at least 6 characters long');
                return;
            }
        }

        try {
            setLoading(true);
            const res = await apiClient.patch(`/admin/employees/${selectedEmployee.id}`, {
                department: empDept.trim() || undefined,
                designation: empDesig.trim() || undefined,
                location: empLoc.trim() || undefined,
                email: empEmail.trim() || undefined,
                reportingManagerId: !isEmpSuperAdmin && empReportingManagerIds.length > 0 ? empReportingManagerIds[0] : null,
                reportingManagerIds: !isEmpSuperAdmin ? empReportingManagerIds : [],
                joiningDate: empJoining.trim() ? empJoining.trim().split('T')[0] : (selectedEmployee.joiningDate ? selectedEmployee.joiningDate.split('T')[0] : undefined),
                dateOfBirth: empDOB.trim() ? empDOB.trim().split('T')[0] : null,
                isActive: empActive,
                roles: empRoles,
                directPermissions: empDirectPerms,
                newPassword: empNewPassword.trim() || undefined,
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

    // Balance Adjustments Handlers
    const handleAdjustBalance = async () => {
        if (!targetUserId || !targetLeaveTypeId || !adjustmentDays) {
            Alert.alert('Missing Field', 'Please select an employee, leave type, and day count');
            return;
        }
        if (!adjustReason.trim()) {
            Alert.alert('Missing Reason', 'Please provide a mandatory reason for this balance adjustment');
            return;
        }

        const daysNum = parseInt(adjustmentDays, 10);
        if (isNaN(daysNum) || daysNum <= 0 || parseFloat(adjustmentDays) !== daysNum) {
            Alert.alert('Invalid Days', 'Only complete (full) days are allowed. Half-days or fractional days cannot be adjusted.');
            return;
        }

        try {
            setAdjusting(true);
            const signedDays = adjustAction === 'DEBIT' ? -Math.abs(daysNum) : Math.abs(daysNum);
            const res = await apiClient.post('/leaves/admin/adjust-balance', {
                userId: targetUserId,
                leaveTypeId: targetLeaveTypeId,
                adjustmentDays: signedDays,
                action: adjustAction,
                reason: adjustReason.trim(),
            });
            Alert.alert('Success', res.data?.message || 'Employee leave balance adjusted successfully');
            setAdjustModalVisible(false);
            setAdjustmentDays('');
            setAdjustReason('');
            fetchAllData();
        } catch (err: any) {
            Alert.alert('Adjustment Failed', err.response?.data?.message || 'Server error');
        } finally {
            setAdjusting(false);
        }
    };

    const handlePickCsvFile = async () => {
        try {
            const res = await DocumentPicker.getDocumentAsync({
                type: ['text/csv', 'text/plain', 'text/comma-separated-values', 'application/vnd.ms-excel', '*/*'],
                copyToCacheDirectory: true,
            });
            if (!res.canceled && res.assets && res.assets.length > 0) {
                const f = res.assets[0];
                setBulkFile(f);
                try {
                    const content = await fetch(f.uri).then(r => r.text());
                    if (content) {
                        setBulkCsvText(content);
                    }
                } catch {
                    // direct file send fallback
                }
            }
        } catch (err: any) {
            Alert.alert('File Picker Error', err.message || 'Could not access file');
        }
    };

    const handleLoadSampleTemplate = () => {
        const sample = `employee,leave_type,action,days,reason\nemp.01@feathrtech.com,CL,CREDIT,2.0,Weekend deployment comp off\nemp.02@feathrtech.com,SL,DEBIT,1.0,Leave policy correction\nFT-DEV-03,PL,CREDIT,1.5,Annual bonus adjustment`;
        setBulkCsvText(sample);
        setBulkFile(null);
    };

    const handleBulkAdjust = async () => {
        if (!bulkCsvText.trim() && !bulkFile) {
            Alert.alert('No File or Data', 'Please select a CSV file or paste CSV rows into the text area');
            return;
        }

        try {
            setBulkProcessing(true);
            setBulkResult(null);

            let res;
            if (bulkFile) {
                const formData = new FormData();
                formData.append('file', {
                    uri: bulkFile.uri,
                    name: bulkFile.name || 'adjustments.csv',
                    type: bulkFile.mimeType || 'text/csv',
                } as any);
                if (bulkDefaultReason.trim()) {
                    formData.append('defaultReason', bulkDefaultReason.trim());
                }
                res = await apiClient.post('/leaves/admin/bulk-adjust-balance', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
            } else {
                res = await apiClient.post('/leaves/admin/bulk-adjust-balance', {
                    csvText: bulkCsvText.trim(),
                    defaultReason: bulkDefaultReason.trim() || undefined,
                });
            }

            setBulkResult(res.data);
            if (res.data?.successCount > 0) {
                fetchAllData();
            }
            Alert.alert('Bulk Processed', res.data?.message || 'Bulk adjustment processed');
        } catch (err: any) {
            Alert.alert('Bulk Adjustment Failed', err.response?.data?.message || 'Failed to process bulk adjustments');
        } finally {
            setBulkProcessing(false);
        }
    };

    const parsedCsvPreview = useMemo(() => {
        if (!bulkCsvText || !bulkCsvText.trim()) return [];
        const lines = bulkCsvText.trim().split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
        if (lines.length === 0) return [];
        const firstLine = lines[0].toLowerCase();
        const hasHeader =
            firstLine.includes('employee') ||
            firstLine.includes('leave') ||
            firstLine.includes('days') ||
            firstLine.includes('reason');
        const dataLines = hasHeader ? lines.slice(1) : lines;
        return dataLines.slice(0, 10).map((line, idx) => {
            const cols = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(c => c.replace(/^"|"$/g, '').trim());
            let emp = cols[0] || 'Unknown';
            let lt = cols[1] || 'CL';
            let act = 'CREDIT';
            let d = 0;
            let reas = cols.slice(4).join(', ') || cols[3] || 'Bulk balance adjustment';
            if (cols.length >= 5) {
                act = cols[2]?.toUpperCase() || 'CREDIT';
                d = parseFloat(cols[3]) || 0;
            } else if (cols.length === 4) {
                if (isNaN(parseFloat(cols[2]))) {
                    act = cols[2]?.toUpperCase() || 'CREDIT';
                    d = parseFloat(cols[3]) || 0;
                } else {
                    d = parseFloat(cols[2]) || 0;
                    act = d >= 0 ? 'CREDIT' : 'DEBIT';
                }
            } else if (cols.length === 3) {
                d = parseFloat(cols[2]) || 0;
                act = d >= 0 ? 'CREDIT' : 'DEBIT';
            }
            return {
                id: idx,
                employee: emp,
                leaveType: lt,
                action: act,
                days: Math.abs(d),
                reason: reas,
            };
        });
    }, [bulkCsvText]);

    const filteredAdjustEmployees = useMemo(() => {
        if (!adjustEmployeeSearch.trim()) return employees.slice(0, 8);
        const q = adjustEmployeeSearch.toLowerCase().trim();
        return employees.filter(
            e =>
                (e.fullName && e.fullName.toLowerCase().includes(q)) ||
                (e.email && e.email.toLowerCase().includes(q)) ||
                (e.employeeCode && e.employeeCode.toLowerCase().includes(q)) ||
                (e.department && e.department.toLowerCase().includes(q))
        ).slice(0, 10);
    }, [employees, adjustEmployeeSearch]);

    const selectedAdjustEmployeeObj = useMemo(() => {
        return employees.find(e => e.id === targetUserId);
    }, [employees, targetUserId]);

    const selectedAdjustLeaveTypeObj = useMemo(() => {
        return leaveTypesList.find(lt => lt.id === targetLeaveTypeId);
    }, [leaveTypesList, targetLeaveTypeId]);

    const currentAllocatedBalance = useMemo(() => {
        if (!targetLeaveTypeId || targetUserBalances.length === 0) return 0;
        const b = targetUserBalances.find(bal => bal.leaveTypeId === targetLeaveTypeId);
        return b ? Number(b.allocated) : (selectedAdjustLeaveTypeObj?.defaultQuota || 12);
    }, [targetLeaveTypeId, targetUserBalances, selectedAdjustLeaveTypeObj]);

    const projectedAllocatedBalance = useMemo(() => {
        const d = parseInt(adjustmentDays, 10) || 0;
        const signed = adjustAction === 'DEBIT' ? -Math.abs(d) : Math.abs(d);
        return currentAllocatedBalance + signed;
    }, [currentAllocatedBalance, adjustmentDays, adjustAction]);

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
        const q = employeeSearch.toLowerCase().trim();
        return employees.filter(
            e =>
                e.fullName?.toLowerCase().includes(q) ||
                e.email?.toLowerCase().includes(q) ||
                e.employeeCode?.toLowerCase().includes(q) ||
                e.department?.toLowerCase().includes(q) ||
                e.designation?.toLowerCase().includes(q) ||
                e.id?.toLowerCase().includes(q)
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
                        <Text style={styles.headerSub}>Governance, Roles & Directory</Text>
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

                                {canViewOperations && (
                                    <TouchableOpacity
                                        style={[styles.actionHeroCard, { marginTop: canCreateUser ? -6 : 0, marginBottom: 16 }]}
                                        onPress={() => setAdjustModalVisible(true)}
                                        activeOpacity={0.8}
                                    >
                                        <View style={styles.actionHeroLeft}>
                                            <Text style={styles.actionHeroEmoji}>⚖️</Text>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.actionHeroTitle}>Adjust Leave Balance</Text>
                                                <Text style={styles.actionHeroSub}>Credit or debit employee quota individually or in bulk from a CSV file</Text>
                                            </View>
                                        </View>
                                        <Text style={styles.actionHeroArrow}>›</Text>
                                    </TouchableOpacity>
                                )}

                                <Text style={styles.sectionHeading}>EMPLOYEE HR PROFILES & GOVERNANCE</Text>
                                <TextInput
                                    style={styles.searchInput}
                                    placeholder="Search by name, email, code, ID or department..."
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
                                                <Text style={styles.empEmailText} selectable={true}>
                                                    ✉ {emp.email}
                                                </Text>
                                                <Text style={styles.cardSub}>
                                                    {emp.designation} ({emp.department})
                                                </Text>
                                                <View style={styles.empIdRow}>
                                                    <View style={styles.empCodeBadge}>
                                                        <Text style={styles.empCodeLabel}>EMP CODE: </Text>
                                                        <Text style={styles.empCodeValue}>{emp.employeeCode}</Text>
                                                    </View>
                                                    <View style={styles.empEmailPillBadge}>
                                                        <Text style={styles.empEmailPillLabel}>EMAIL ID: </Text>
                                                        <Text style={styles.empEmailPillValue} numberOfLines={1} ellipsizeMode="tail" selectable={true}>
                                                            {emp.email}
                                                        </Text>
                                                    </View>
                                                </View>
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
                                            <View style={styles.metaChip}><Text style={styles.metaChipText}>{emp.location || 'Noida'}</Text></View>
                                            <View style={styles.metaChip}><Text style={styles.metaChipText}> Joined: {emp.joiningDate || '2021-01-01'}</Text></View>
                                            {emp.role === 'Super Admin' ? (
                                                <View style={[styles.metaChip, { backgroundColor: '#f0fdf4' }]}>
                                                    <Text style={[styles.metaChipText, { color: '#166534', fontWeight: '700' }]}> Super Admin (Exempt)</Text>
                                                </View>
                                            ) : (
                                                <View style={[styles.metaChip, { backgroundColor: '#eff6ff' }]}>
                                                    <Text style={[styles.metaChipText, { color: '#1d4ed8' }]}>
                                                        {Array.isArray(emp.reportingManagerIds) && emp.reportingManagerIds.length > 0 ? emp.reportingManagerIds.length : (emp.reportingManagerId ? 1 : 0)} Level RM Flow
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                        <Text style={styles.editHintText}>
                                            {canEditPassword ? 'Tap to edit HR details, roles & reset password ›' : 'Tap to edit HR details & manager ›'}
                                        </Text>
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

                        {/* TAB 4: OPERATIONS (YEAR-END & IMPORTS & BALANCE ADJUSTMENT) */}
                        {activeTab === 'operations' && (
                            <View>
                                <Text style={styles.sectionHeading}>LEAVE BALANCE ADJUSTMENTS</Text>
                                <TouchableOpacity
                                    style={styles.actionHeroCard}
                                    onPress={() => setAdjustModalVisible(true)}
                                    activeOpacity={0.8}
                                >
                                    <View style={styles.actionHeroLeft}>
                                        <Text style={styles.actionHeroEmoji}>⚖️</Text>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.actionHeroTitle}>Adjust Leave Balance</Text>
                                            <Text style={styles.actionHeroSub}>
                                                Credit or debit employee quota individually or in bulk from a CSV file with mandatory audit reason
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.actionHeroArrow}>›</Text>
                                </TouchableOpacity>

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


                    </>
                )}
            </ScrollView>

            {/* MODAL: EDIT EMPLOYEE HR PROFILE */}
            <Modal visible={empModalVisible} transparent animationType="fade" onRequestClose={() => setEmpModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <Text style={styles.modalHeader}>Edit Employee HR Profile</Text>
                        <Text style={styles.modalSub}>{selectedEmployee?.fullName}</Text>
                        <View style={styles.modalIdContainer}>
                            <View style={styles.modalIdPill}>
                                <Text style={styles.modalIdPillLabel}>EMP CODE: </Text>
                                <Text style={styles.modalIdPillValue}>{selectedEmployee?.employeeCode}</Text>
                            </View>
                            <View style={[styles.modalIdPill, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
                                <Text style={[styles.modalIdPillLabel, { color: '#1d4ed8' }]}>EMAIL ID: </Text>
                                <Text style={[styles.modalIdPillValue, { color: '#1d4ed8' }]} selectable={true}>
                                    {empEmail || selectedEmployee?.email}
                                </Text>
                            </View>
                        </View>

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

                            <Text style={styles.inputLabel}>WORKING EMAIL ID</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={empEmail}
                                onChangeText={setEmpEmail}
                                placeholder="e.g. emp.01@feathrtech.com"
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />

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

                            {/* REPORTING MANAGERS APPROVAL HIERARCHY (1 TO 3 RMs) */}
                            {empRoles.some(r => r.toLowerCase().includes('super admin')) || selectedEmployee?.role === 'Super Admin' ? (
                                <View style={{ backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', borderRadius: 8, padding: 12, marginVertical: 10 }}>
                                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#166534' }}>⚡ Super Admin Account</Text>
                                    <Text style={{ fontSize: 11, color: '#15803d', marginTop: 2 }}>
                                        Super Admin is exempt from approval workflows. All leave requests auto-approve immediately.
                                    </Text>
                                </View>
                            ) : (
                                <View style={{ backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 12, marginVertical: 10 }}>
                                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#0f172a', letterSpacing: 0.5 }}>
                                            REPORTING MANAGERS WORKFLOW ({empReportingManagerIds.length} OF 3) *
                                        </Text>
                                        <View style={{ backgroundColor: '#eff6ff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#1d4ed8' }}>SEQUENTIAL ORDER</Text>
                                        </View>
                                    </View>
                                    <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 10, lineHeight: 15 }}>
                                        Sequential approval order: Level 1 allows → advances to Level 2 → Level 3 finalizes.
                                    </Text>

                                    {empReportingManagerIds.map((rmId, idx) => {
                                        const approver = availableApprovers.find(a => a.id === rmId) || employees.find(e => e.id === rmId);
                                        const isLevel1 = idx === 0;
                                        const levelLabel = `LEVEL ${idx + 1} APPROVER${isLevel1 ? ' (PRIMARY)' : idx === empReportingManagerIds.length - 1 ? ' (FINAL)' : ''}`;

                                        return (
                                            <View key={idx} style={{ marginBottom: 8, backgroundColor: '#ffffff', borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', padding: 10 }}>
                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#0284c7' }}>{levelLabel}</Text>
                                                    {!isLevel1 && (
                                                        <TouchableOpacity onPress={() => handleRemoveEmpRmLevel(idx)}>
                                                            <Text style={{ fontSize: 11, color: '#ef4444', fontWeight: '600' }}>✕ Remove Level</Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                                <TouchableOpacity
                                                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}
                                                    onPress={() => openEmpRmPicker(idx)}
                                                    activeOpacity={0.7}
                                                >
                                                    <View style={{ flex: 1 }}>
                                                        {approver ? (
                                                            <>
                                                                <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>{approver.fullName || approver.name}</Text>
                                                                <Text style={{ fontSize: 11, color: '#64748b' }}>
                                                                    Code: {approver.employeeCode} · {approver.role || approver.designation} ({approver.department})
                                                                </Text>
                                                                <Text style={{ fontSize: 11, color: '#2563eb', fontWeight: '500' }}>
                                                                    Email: {approver.email}
                                                                </Text>
                                                            </>
                                                        ) : (
                                                            <Text style={{ fontSize: 12, color: '#94a3b8' }}>Tap to select approver...</Text>
                                                        )}
                                                    </View>
                                                    <Text style={{ fontSize: 12, color: '#2563eb', fontWeight: '700' }}>Change ›</Text>
                                                </TouchableOpacity>
                                            </View>
                                        );
                                    })}

                                    {empReportingManagerIds.length < 3 && (
                                        <TouchableOpacity
                                            style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                backgroundColor: '#ffffff',
                                                borderWidth: 1,
                                                borderColor: '#93c5fd',
                                                borderRadius: 8,
                                                paddingVertical: 9,
                                                marginTop: 2,
                                            }}
                                            onPress={handleAddEmpRmLevel}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={{ color: '#2563eb', fontSize: 12, fontWeight: '700' }}>
                                                + Add Level {empReportingManagerIds.length + 1} Reporting Manager
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            )}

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

                            {/* RESET EMPLOYEE PASSWORD (Super Admin / user.edit_password) */}
                            {canEditPassword && (
                                <View style={{ marginTop: 16, padding: 12, backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0' }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                        <Text style={[styles.inputLabel, { marginBottom: 0 }]}>RESET EMPLOYEE PASSWORD</Text>
                                        <View style={{ backgroundColor: '#eff6ff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                                            <Text style={{ fontSize: 9, fontWeight: '700', color: '#2563eb' }}>SUPER ADMIN ONLY</Text>
                                        </View>
                                    </View>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 6, borderWidth: 1, borderColor: '#d1d5db', paddingHorizontal: 10 }}>
                                        <TextInput
                                            style={{ flex: 1, height: 40, fontSize: 13, color: '#09090b' }}
                                            placeholder="Enter new password (min 6 chars)"
                                            placeholderTextColor="#9ca3af"
                                            value={empNewPassword}
                                            onChangeText={setEmpNewPassword}
                                            secureTextEntry={!showEmpPassword}
                                            autoCapitalize="none"
                                        />
                                        <TouchableOpacity onPress={() => setShowEmpPassword(!showEmpPassword)} style={{ padding: 6 }}>
                                            <Text style={{ fontSize: 12, color: '#2563eb', fontWeight: '600' }}>
                                                {showEmpPassword ? 'Hide' : 'Show'}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                    <Text style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                                        Leave blank to keep existing password. Super Admin permission granted.
                                    </Text>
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

            {/* MODAL: SELECT REPORTING MANAGER LEVEL */}
            <Modal
                visible={empRmModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setEmpRmModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <Text style={styles.modalHeader}>
                            Select Level {empRmPickerLevel !== null ? empRmPickerLevel + 1 : 1} Reporting Manager
                        </Text>
                        <Text style={styles.modalSub}>
                            Choose an authorized manager for {selectedEmployee?.fullName}
                        </Text>

                        <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
                            {(availableApprovers.length > 0 ? availableApprovers : employees)
                                .filter(a => a.id !== selectedEmployee?.id)
                                .map(a => {
                                    const isSelectedAtThisLevel = empRmPickerLevel !== null && empReportingManagerIds[empRmPickerLevel] === a.id;
                                    const isSelectedAtOtherLevel = empReportingManagerIds.includes(a.id) && !isSelectedAtThisLevel;
                                    const existingLevelIndex = empReportingManagerIds.indexOf(a.id);

                                    return (
                                        <TouchableOpacity
                                            key={a.id}
                                            style={{
                                                padding: 10,
                                                borderRadius: 8,
                                                borderWidth: 1,
                                                borderColor: isSelectedAtThisLevel ? '#2563eb' : '#e2e8f0',
                                                backgroundColor: isSelectedAtThisLevel ? '#eff6ff' : '#ffffff',
                                                marginBottom: 6,
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                opacity: isSelectedAtOtherLevel ? 0.45 : 1,
                                            }}
                                            disabled={isSelectedAtOtherLevel}
                                            onPress={() => handleSelectEmpRm(a.id)}
                                            activeOpacity={0.7}
                                        >
                                            <View style={{ flex: 1 }}>
                                                <Text style={{ fontSize: 13, fontWeight: '700', color: isSelectedAtThisLevel ? '#1d4ed8' : '#0f172a' }}>
                                                    {a.fullName || a.name}
                                                </Text>
                                                <Text style={{ fontSize: 11, color: '#64748b' }}>
                                                    Code: {a.employeeCode} · {a.role || a.designation} ({a.department})
                                                </Text>
                                                <Text style={{ fontSize: 11, color: '#2563eb', fontWeight: '500' }}>
                                                    Email: {a.email}
                                                </Text>
                                                {isSelectedAtOtherLevel && (
                                                    <Text style={{ fontSize: 10, color: '#f59e0b', fontWeight: '700', marginTop: 2 }}>
                                                        Already selected for Level {existingLevelIndex + 1}
                                                    </Text>
                                                )}
                                            </View>
                                            {isSelectedAtThisLevel && (
                                                <Text style={{ fontSize: 16, color: '#2563eb', fontWeight: '800' }}>✓</Text>
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                        </ScrollView>

                        <TouchableOpacity
                            style={[styles.modalCancelBtn, { marginTop: 12, width: '100%', alignItems: 'center' }]}
                            onPress={() => setEmpRmModalVisible(false)}
                        >
                            <Text style={styles.modalCancelText}>Close</Text>
                        </TouchableOpacity>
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
            {/* MODAL: BALANCE ADJUSTMENTS (SINGLE OR FILE) */}
            <Modal visible={adjustModalVisible} animationType="slide" transparent onRequestClose={() => setAdjustModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.adjustModalContent}>
                        {/* Header */}
                        <View style={styles.adjustModalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.adjustModalTitle}>Balance Adjustments</Text>
                                <Text style={styles.adjustModalSub}>
                                    Credit or debit leave for one employee or many (from a file)
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.adjustCloseBtn}
                                onPress={() => setAdjustModalVisible(false)}
                            >
                                <Text style={styles.adjustCloseBtnText}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Top Mode Switcher */}
                        <View style={styles.adjustTabRow}>
                            <TouchableOpacity
                                style={[styles.adjustTabBtn, adjustTab === 'single' && styles.adjustTabBtnActive]}
                                onPress={() => setAdjustTab('single')}
                            >
                                <Text style={[styles.adjustTabText, adjustTab === 'single' && styles.adjustTabTextActive]}>
                                    Single Employee
                                </Text>
                            </TouchableOpacity>

                            {/* <TouchableOpacity
                                style={[styles.adjustTabBtn, adjustTab === 'file' && styles.adjustTabBtnActive]}
                                onPress={() => setAdjustTab('file')}
                            >
                                <Text style={[styles.adjustTabText, adjustTab === 'file' && styles.adjustTabTextActive]}>
                                    📁 Many (From a File)
                                </Text>
                            </TouchableOpacity> */}
                        </View>

                        <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                            {adjustTab === 'single' ? (
                                <View style={{ paddingTop: 6 }}>
                                    {/* 1. SELECT EMPLOYEE */}
                                    <Text style={styles.fieldLabel}>TARGET EMPLOYEE *</Text>
                                    {selectedAdjustEmployeeObj ? (
                                        <View style={styles.selectedEmpCard}>
                                            <View style={styles.empAvatarCircle}>
                                                <Text style={styles.empAvatarText}>
                                                    {(selectedAdjustEmployeeObj.fullName || 'U').charAt(0).toUpperCase()}
                                                </Text>
                                            </View>
                                            <View style={{ flex: 1, marginLeft: 10 }}>
                                                <Text style={styles.selectedEmpName}>{selectedAdjustEmployeeObj.fullName}</Text>
                                                <Text style={styles.selectedEmpSub}>
                                                    {selectedAdjustEmployeeObj.email || selectedAdjustEmployeeObj.employeeCode || selectedAdjustEmployeeObj.department}
                                                </Text>
                                            </View>
                                            <TouchableOpacity
                                                style={styles.changeEmpBtn}
                                                onPress={() => {
                                                    setTargetUserId('');
                                                    setShowAdjustEmployeePicker(true);
                                                }}
                                            >
                                                <Text style={styles.changeEmpBtnText}>Change</Text>
                                            </TouchableOpacity>
                                        </View>
                                    ) : (
                                        <View>
                                            <TextInput
                                                style={styles.modalInput}
                                                placeholder="Type name, email, or employee code..."
                                                placeholderTextColor="#a1a1aa"
                                                value={adjustEmployeeSearch}
                                                onChangeText={(txt) => {
                                                    setAdjustEmployeeSearch(txt);
                                                    setShowAdjustEmployeePicker(true);
                                                }}
                                                onFocus={() => setShowAdjustEmployeePicker(true)}
                                            />
                                            {showAdjustEmployeePicker && (
                                                <View style={styles.pickerDropdown}>
                                                    <ScrollView style={{ maxHeight: 150 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                                                        {filteredAdjustEmployees.map((emp) => (
                                                            <TouchableOpacity
                                                                key={emp.id}
                                                                style={styles.pickerItem}
                                                                onPress={() => {
                                                                    setTargetUserId(emp.id);
                                                                    setShowAdjustEmployeePicker(false);
                                                                    setAdjustEmployeeSearch('');
                                                                }}
                                                            >
                                                                <Text style={styles.pickerItemName}>{emp.fullName}</Text>
                                                                <Text style={styles.pickerItemSub}>
                                                                    {emp.employeeCode ? `[${emp.employeeCode}] ` : ''}{emp.email || emp.department}
                                                                </Text>
                                                            </TouchableOpacity>
                                                        ))}
                                                    </ScrollView>
                                                </View>
                                            )}
                                        </View>
                                    )}

                                    {/* 2. SELECT LEAVE TYPE DROPDOWN */}
                                    <Text style={[styles.fieldLabel, { marginTop: 12 }]}>LEAVE TYPE *</Text>
                                    <TouchableOpacity
                                        style={styles.dropdownSelectorBtn}
                                        onPress={() => setShowLeaveTypeDropdown(!showLeaveTypeDropdown)}
                                        activeOpacity={0.8}
                                    >
                                        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                            {selectedAdjustLeaveTypeObj ? (
                                                <>
                                                    <View style={styles.dropdownBadge}>
                                                        <Text style={styles.dropdownBadgeText}>{selectedAdjustLeaveTypeObj.code}</Text>
                                                    </View>
                                                    <Text style={styles.dropdownSelectedText} numberOfLines={1}>
                                                        {selectedAdjustLeaveTypeObj.name}
                                                    </Text>
                                                </>
                                            ) : (
                                                <Text style={styles.dropdownPlaceholderText}>
                                                    Select leave type available in company...
                                                </Text>
                                            )}
                                        </View>
                                        <Text style={styles.dropdownChevronText}>{showLeaveTypeDropdown ? '▲' : '▼'}</Text>
                                    </TouchableOpacity>

                                    {showLeaveTypeDropdown && (
                                        <View style={styles.dropdownMenu}>
                                            <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                                                {leaveTypesList.length === 0 ? (
                                                    <View style={styles.dropdownMenuItem}>
                                                        <Text style={{ fontSize: 12, color: '#94a3b8' }}>No leave types configured for this company</Text>
                                                    </View>
                                                ) : (
                                                    leaveTypesList.map((lt) => {
                                                        const isSelected = targetLeaveTypeId === lt.id;
                                                        return (
                                                            <TouchableOpacity
                                                                key={lt.id}
                                                                style={[styles.dropdownMenuItem, isSelected && styles.dropdownMenuItemActive]}
                                                                onPress={() => {
                                                                    setTargetLeaveTypeId(lt.id);
                                                                    setShowLeaveTypeDropdown(false);
                                                                }}
                                                            >
                                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                                                                    <View style={[styles.dropdownBadge, isSelected && { backgroundColor: '#09090b' }]}>
                                                                        <Text style={[styles.dropdownBadgeText, isSelected && { color: '#ffffff' }]}>
                                                                            {lt.code}
                                                                        </Text>
                                                                    </View>
                                                                    <Text style={[styles.dropdownMenuItemText, isSelected && { fontWeight: '700', color: '#09090b' }]}>
                                                                        {lt.name}
                                                                    </Text>
                                                                </View>
                                                                {isSelected && <Text style={{ color: '#09090b', fontWeight: '800' }}>✓</Text>}
                                                            </TouchableOpacity>
                                                        );
                                                    })
                                                )}
                                            </ScrollView>
                                        </View>
                                    )}

                                    {/* 3. ACTION (CREDIT VS DEBIT) */}
                                    <Text style={[styles.fieldLabel, { marginTop: 12 }]}>ADJUSTMENT ACTION *</Text>
                                    <View style={styles.actionToggleRow}>
                                        <TouchableOpacity
                                            style={[styles.actionToggleBtn, adjustAction === 'CREDIT' && styles.actionCreditActive]}
                                            onPress={() => setAdjustAction('CREDIT')}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={[styles.actionToggleText, adjustAction === 'CREDIT' && styles.actionCreditTextActive]} numberOfLines={1}>
                                                ➕ Credit (Add)
                                            </Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={[styles.actionToggleBtn, adjustAction === 'DEBIT' && styles.actionDebitActive]}
                                            onPress={() => setAdjustAction('DEBIT')}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={[styles.actionToggleText, adjustAction === 'DEBIT' && styles.actionDebitTextActive]} numberOfLines={1}>
                                                ➖ Debit (Deduct)
                                            </Text>
                                        </TouchableOpacity>
                                    </View>

                                    {/* 4. NUMBER OF DAYS */}
                                    <Text style={[styles.fieldLabel, { marginTop: 12 }]}>NUMBER OF DAYS (COMPLETE DAYS ONLY) *</Text>
                                    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                                        <TextInput
                                            style={[styles.modalInput, { flex: 1, marginBottom: 0 }]}
                                            placeholder="e.g. 1, 2, 5"
                                            placeholderTextColor="#a1a1aa"
                                            keyboardType="number-pad"
                                            value={adjustmentDays}
                                            onChangeText={(txt) => setAdjustmentDays(txt.replace(/[^0-9]/g, ''))}
                                        />
                                        <View style={{ flexDirection: 'row', gap: 6 }}>
                                            {['1', '2', '3', '5'].map((d) => (
                                                <TouchableOpacity
                                                    key={d}
                                                    style={styles.quickDayPill}
                                                    onPress={() => setAdjustmentDays(d)}
                                                >
                                                    <Text style={styles.quickDayPillText}>+{d}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    </View>

                                    {/* 5. LIVE BALANCE CALCULATION PREVIEW */}
                                    {targetUserId && targetLeaveTypeId && (
                                        <View style={styles.calcPreviewCard}>
                                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                                                <Text style={styles.calcLabel}>Current Balance:</Text>
                                                <Text style={styles.calcVal}>{currentAllocatedBalance} days</Text>
                                            </View>
                                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                                                <Text style={styles.calcLabel}>Adjustment:</Text>
                                                <Text style={[styles.calcVal, { color: adjustAction === 'CREDIT' ? '#16a34a' : '#e11d48' }]}>
                                                    {adjustAction === 'CREDIT' ? '+' : '-'}{parseInt(adjustmentDays, 10) || 0} days
                                                </Text>
                                            </View>
                                            <View style={styles.calcDivider} />
                                            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                                <Text style={[styles.calcLabel, { fontWeight: '700', color: '#09090b' }]}>New Total Quota:</Text>
                                                <Text style={[styles.calcVal, { fontWeight: '800', color: '#09090b' }]}>
                                                    {projectedAllocatedBalance} days
                                                </Text>
                                            </View>
                                        </View>
                                    )}

                                    {/* 6. REASON / AUDIT TRAIL */}
                                    <Text style={[styles.fieldLabel, { marginTop: 12 }]}>REASON FOR ADJUSTMENT *</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        placeholder="e.g. Compensatory off for weekend deployment, correction..."
                                        placeholderTextColor="#a1a1aa"
                                        value={adjustReason}
                                        onChangeText={setAdjustReason}
                                    />
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 12 }}>
                                        {['Compensatory Off Grant', 'Policy Adjustment', 'Lapse Correction', 'Disciplinary Debit'].map((tag) => (
                                            <TouchableOpacity
                                                key={tag}
                                                style={styles.reasonTag}
                                                onPress={() => setAdjustReason(tag)}
                                            >
                                                <Text style={styles.reasonTagText}>{tag}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </ScrollView>

                                    {/* SUBMIT BUTTON */}
                                    <TouchableOpacity
                                        style={[styles.saveAdjustBtn, adjusting && { opacity: 0.7 }]}
                                        onPress={handleAdjustBalance}
                                        disabled={adjusting}
                                        activeOpacity={0.8}
                                    >
                                        {adjusting ? (
                                            <ActivityIndicator size="small" color="#ffffff" />
                                        ) : (
                                            <Text style={styles.saveAdjustBtnText}>
                                                {adjustAction === 'CREDIT' ? '➕ Apply Credit Adjustment' : '➖ Apply Debit Adjustment'}
                                            </Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            )
                                :
                                (
                                    <View style={{ paddingTop: 6 }}>
                                        {/* FILE PICKER ACTIONS */}
                                        <View style={styles.fileActionRow}>
                                            <TouchableOpacity
                                                style={styles.pickFileBtn}
                                                onPress={handlePickCsvFile}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={styles.pickFileBtnText}>📂 Pick CSV File</Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={styles.sampleTemplateBtn}
                                                onPress={handleLoadSampleTemplate}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={styles.sampleTemplateBtnText}>📋 Load Sample CSV</Text>
                                            </TouchableOpacity>

                                            {bulkCsvText.length > 0 && (
                                                <TouchableOpacity
                                                    style={styles.clearBulkBtn}
                                                    onPress={() => {
                                                        setBulkCsvText('');
                                                        setBulkFile(null);
                                                        setBulkResult(null);
                                                    }}
                                                >
                                                    <Text style={styles.clearBulkBtnText}>✕ Clear</Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>

                                        {bulkFile && (
                                            <View style={styles.fileSelectedCard}>
                                                <Text style={styles.fileSelectedIcon}>📄</Text>
                                                <View style={{ flex: 1, marginLeft: 8 }}>
                                                    <Text style={styles.fileSelectedName} numberOfLines={1}>{bulkFile.name}</Text>
                                                    <Text style={styles.fileSelectedSize}>{bulkFile.size ? `${Math.round(bulkFile.size / 1024)} KB` : 'CSV File'}</Text>
                                                </View>
                                                <TouchableOpacity onPress={() => setBulkFile(null)}>
                                                    <Text style={{ color: '#ef4444', fontWeight: '700' }}>Remove</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}

                                        {/* CSV CONTENT TEXT AREA */}
                                        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>
                                            CSV ROWS (employee, leave_type, action, days, reason)
                                        </Text>
                                        <TextInput
                                            style={styles.csvTextArea}
                                            placeholder={`employee,leave_type,action,days,reason\nemp.01@feathrtech.com,CL,CREDIT,2.0,Weekend deployment\nemp.02@feathrtech.com,SL,DEBIT,1.0,Policy correction`}
                                            placeholderTextColor="#a1a1aa"
                                            multiline
                                            numberOfLines={6}
                                            value={bulkCsvText}
                                            onChangeText={setBulkCsvText}
                                        />

                                        {/* LIVE PREVIEW OF PARSED ROWS */}
                                        {parsedCsvPreview.length > 0 && (
                                            <View style={styles.previewContainer}>
                                                <Text style={styles.csvPreviewHeading}>
                                                    📋 Parsed Rows Preview ({parsedCsvPreview.length} items):
                                                </Text>
                                                {parsedCsvPreview.map((item) => (
                                                    <View key={item.id} style={styles.previewRowCard}>
                                                        <View style={{ flex: 1 }}>
                                                            <Text style={styles.previewEmpText}>{item.employee}</Text>
                                                            <Text style={styles.previewReasonText} numberOfLines={1}>
                                                                {item.reason}
                                                            </Text>
                                                        </View>
                                                        <View style={[styles.previewActionBadge, item.action === 'DEBIT' ? styles.previewDebitBadge : styles.previewCreditBadge]}>
                                                            <Text style={[styles.previewActionText, item.action === 'DEBIT' ? styles.previewDebitText : styles.previewCreditText]}>
                                                                {item.action === 'DEBIT' ? '-' : '+'}{item.days}d {item.leaveType}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                ))}
                                            </View>
                                        )}

                                        {/* DEFAULT REASON FALLBACK */}
                                        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>FALLBACK REASON (OPTIONAL)</Text>
                                        <TextInput
                                            style={styles.modalInput}
                                            placeholder="e.g. Q4 Company-wide leave balance reconciliation"
                                            placeholderTextColor="#a1a1aa"
                                            value={bulkDefaultReason}
                                            onChangeText={setBulkDefaultReason}
                                        />

                                        {/* EXECUTION RESULTS */}
                                        {bulkResult && (
                                            <View style={styles.resultsCard}>
                                                <Text style={styles.resultsTitle}>{bulkResult.message}</Text>
                                                <View style={styles.resultsCountersRow}>
                                                    <View style={styles.successPill}>
                                                        <Text style={styles.successPillText}>✅ {bulkResult.successCount} Succeeded</Text>
                                                    </View>
                                                    {bulkResult.errorCount > 0 && (
                                                        <View style={styles.errorPill}>
                                                            <Text style={styles.errorPillText}>❌ {bulkResult.errorCount} Failed</Text>
                                                        </View>
                                                    )}
                                                </View>
                                                {Array.isArray(bulkResult.errors) && bulkResult.errors.length > 0 && (
                                                    <View style={{ marginTop: 8 }}>
                                                        {bulkResult.errors.map((e: any, idx: number) => (
                                                            <Text key={idx} style={styles.errorItemText}>
                                                                • Row {e.row}: {e.employee} - {e.error}
                                                            </Text>
                                                        ))}
                                                    </View>
                                                )}
                                            </View>
                                        )}

                                        {/* EXECUTE BULK ADJUSTMENT BUTTON */}
                                        <TouchableOpacity
                                            style={[styles.saveAdjustBtn, bulkProcessing && { opacity: 0.7 }]}
                                            onPress={handleBulkAdjust}
                                            disabled={bulkProcessing}
                                            activeOpacity={0.8}
                                        >
                                            {bulkProcessing ? (
                                                <ActivityIndicator size="small" color="#ffffff" />
                                            ) : (
                                                <Text style={styles.saveAdjustBtnText}>🚀 Execute Bulk Balance Adjustments</Text>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                )
                            }
                        </ScrollView>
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
    empIdRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 4,
        marginBottom: 2,
    },
    empCodeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    empCodeLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#475569',
    },
    empCodeValue: {
        fontSize: 10,
        fontWeight: '800',
        color: '#0f172a',
    },
    empEmailPillBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#eff6ff',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#bfdbfe',
        maxWidth: 240,
    },
    empEmailPillLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    empEmailPillValue: {
        fontSize: 10,
        fontWeight: '700',
        color: '#1e40af',
        fontFamily: 'monospace',
    },
    modalIdContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 4,
        marginBottom: 12,
    },
    modalIdPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    modalIdPillLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b',
    },
    modalIdPillValue: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0f172a',
        fontFamily: 'monospace',
    },
    empEmailText: {
        fontSize: 12,
        color: '#2563eb',
        fontWeight: '600',
        marginTop: 2,
        marginBottom: 2,
    },
    modalEmailText: {
        fontSize: 12,
        color: '#2563eb',
        fontWeight: '600',
        marginTop: 2,
        marginBottom: 6,
    },
    // Balance Adjustments Modal Styles
    adjustModalContent: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 20,
        width: '92%',
        maxWidth: 500,
        maxHeight: '85%',
        borderWidth: 1,
        borderColor: colors.border,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 8,
    },
    adjustModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    adjustModalTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: colors.textPrimary,
        letterSpacing: -0.2,
    },
    adjustModalSub: {
        fontSize: 11.5,
        color: colors.textMuted,
        marginTop: 2,
    },
    adjustCloseBtn: {
        padding: 6,
        borderRadius: 8,
        backgroundColor: colors.surfaceSubtle,
    },
    adjustCloseBtnText: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    adjustTabRow: {
        flexDirection: 'row',
        gap: 8,
        backgroundColor: colors.surfaceSubtle,
        padding: 4,
        borderRadius: 10,
        marginBottom: 12,
    },
    adjustTabBtn: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        borderRadius: 8,
    },
    adjustTabBtnActive: {
        backgroundColor: colors.surface,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowOffset: { width: 0, height: 1 },
        shadowRadius: 2,
        elevation: 1,
    },
    adjustTabText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textMuted,
    },
    adjustTabTextActive: {
        color: colors.textPrimary,
        fontWeight: '700',
    },
    fieldLabel: {
        fontSize: 11,
        fontWeight: '800',
        color: colors.textSecondary,
        marginBottom: 6,
        letterSpacing: 0.4,
    },
    selectedEmpCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 10,
    },
    empAvatarCircle: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#0284c7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    empAvatarText: {
        color: '#ffffff',
        fontWeight: '800',
        fontSize: 14,
    },
    selectedEmpName: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    selectedEmpSub: {
        fontSize: 11,
        color: colors.textMuted,
    },
    changeEmpBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: '#e0f2fe',
    },
    changeEmpBtnText: {
        color: '#0369a1',
        fontSize: 11,
        fontWeight: '700',
    },
    pickerDropdown: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        marginTop: 4,
        elevation: 3,
    },
    pickerItem: {
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderBottomWidth: 1,
        borderColor: colors.borderSubtle,
    },
    pickerItemName: {
        fontSize: 12.5,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    pickerItemSub: {
        fontSize: 11,
        color: colors.textMuted,
    },
    leaveTypeChip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceSubtle,
    },
    leaveTypeChipActive: {
        backgroundColor: '#0f172a',
        borderColor: '#0f172a',
    },
    leaveTypeChipText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    leaveTypeChipTextActive: {
        color: '#ffffff',
    },
    dropdownSelectorBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 11,
        marginBottom: 4,
    },
    dropdownBadge: {
        backgroundColor: '#e0f2fe',
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    dropdownBadgeText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#0369a1',
    },
    dropdownSelectedText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#09090b',
        flex: 1,
    },
    dropdownPlaceholderText: {
        fontSize: 13,
        color: '#a1a1aa',
        flex: 1,
    },
    dropdownChevronText: {
        fontSize: 11,
        color: '#64748b',
        marginLeft: 6,
    },
    dropdownMenu: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        marginTop: 2,
        marginBottom: 8,
        overflow: 'hidden',
    },
    dropdownMenuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    dropdownMenuItemActive: {
        backgroundColor: '#f8fafc',
    },
    dropdownMenuItemText: {
        fontSize: 13,
        color: '#334155',
        fontWeight: '500',
        flex: 1,
    },
    actionToggleRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 8,
    },
    actionToggleBtn: {
        flex: 1,
        paddingVertical: 12,
        paddingHorizontal: 8,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.surfaceSubtle,
    },
    actionCreditActive: {
        backgroundColor: '#f0fdf4',
        borderColor: '#16a34a',
    },
    actionDebitActive: {
        backgroundColor: '#fff1f2',
        borderColor: '#e11d48',
    },
    actionToggleText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    actionCreditTextActive: {
        color: '#16a34a',
        fontWeight: '700',
    },
    actionDebitTextActive: {
        color: '#e11d48',
        fontWeight: '700',
    },
    quickDayPill: {
        paddingHorizontal: 10,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: '#f4f4f5',
        borderWidth: 1,
        borderColor: '#e4e4e7',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 38,
    },
    quickDayPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#09090b',
    },
    calcPreviewCard: {
        backgroundColor: '#f8fafc',
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginTop: 10,
        marginBottom: 6,
    },
    calcLabel: {
        fontSize: 12,
        color: '#64748b',
    },
    calcVal: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0f172a',
    },
    calcDivider: {
        height: 1,
        backgroundColor: '#e2e8f0',
        marginVertical: 6,
    },
    reasonTag: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 6,
        backgroundColor: '#f1f5f9',
    },
    reasonTagText: {
        fontSize: 11,
        color: '#475569',
        fontWeight: '600',
    },
    saveAdjustBtn: {
        backgroundColor: '#09090b',
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 10,
        marginBottom: 12,
    },
    saveAdjustBtnText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '700',
    },
    fileActionRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 10,
    },
    pickFileBtn: {
        flex: 1,
        backgroundColor: '#0284c7',
        paddingVertical: 9,
        borderRadius: 8,
        alignItems: 'center',
    },
    pickFileBtnText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
    sampleTemplateBtn: {
        flex: 1,
        backgroundColor: '#f4f4f5',
        borderWidth: 1,
        borderColor: '#d4d4d8',
        paddingVertical: 9,
        borderRadius: 8,
        alignItems: 'center',
    },
    sampleTemplateBtnText: {
        color: '#27272a',
        fontSize: 12,
        fontWeight: '700',
    },
    clearBulkBtn: {
        paddingHorizontal: 10,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: '#fee2e2',
        alignItems: 'center',
    },
    clearBulkBtnText: {
        color: '#b91c1c',
        fontSize: 12,
        fontWeight: '700',
    },
    fileSelectedCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f0fdf4',
        borderWidth: 1,
        borderColor: '#bbf7d0',
        padding: 10,
        borderRadius: 8,
        marginBottom: 10,
    },
    fileSelectedIcon: {
        fontSize: 18,
    },
    fileSelectedName: {
        fontSize: 12,
        fontWeight: '700',
        color: '#166534',
    },
    fileSelectedSize: {
        fontSize: 10,
        color: '#15803d',
    },
    csvTextArea: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 10,
        fontSize: 12,
        color: colors.textPrimary,
        minHeight: 85,
        textAlignVertical: 'top',
        marginBottom: 8,
    },
    previewContainer: {
        backgroundColor: '#fafafa',
        borderWidth: 1,
        borderColor: '#e4e4e7',
        borderRadius: 10,
        padding: 10,
        marginBottom: 10,
    },
    csvPreviewHeading: {
        fontSize: 11,
        fontWeight: '700',
        color: '#71717a',
        marginBottom: 6,
    },
    previewRowCard: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 4,
        borderBottomWidth: 1,
        borderColor: '#f4f4f5',
    },
    previewEmpText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#18181b',
    },
    previewReasonText: {
        fontSize: 10,
        color: '#71717a',
    },
    previewActionBadge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    previewCreditBadge: {
        backgroundColor: '#dcfce7',
    },
    previewDebitBadge: {
        backgroundColor: '#fee2e2',
    },
    previewActionText: {
        fontSize: 10,
        fontWeight: '800',
    },
    previewCreditText: {
        color: '#15803d',
    },
    previewDebitText: {
        color: '#b91c1c',
    },
    resultsCard: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        padding: 12,
        marginBottom: 12,
    },
    resultsTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1e293b',
        marginBottom: 6,
    },
    resultsCountersRow: {
        flexDirection: 'row',
        gap: 8,
    },
    successPill: {
        backgroundColor: '#dcfce7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    successPillText: {
        color: '#166534',
        fontSize: 11,
        fontWeight: '700',
    },
    errorPill: {
        backgroundColor: '#fee2e2',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    errorPillText: {
        color: '#b91c1c',
        fontSize: 11,
        fontWeight: '700',
    },
    errorItemText: {
        fontSize: 11,
        color: '#dc2626',
        marginTop: 2,
    },
});

