import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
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
    Platform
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
                        <Text className="text-[18px] font-bold text-[#09090b]">Admin Hub </Text>
                        <Text className="text-[12px] text-[#71717a] mt-[1px]">Governance, Roles & Directory</Text>
                    </View>
                </View>
            </View>

            {/* Segmented Top Navigation Tabs */}
            <View className="bg-[#ffffff] border-b border-[#e4e4e7]">
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerClassName="flex-row px-[12px] py-[8px] gap-[6px]"
                >
                    {canViewDirectory && (
                        <TouchableOpacity
                            className={`py-[7px] px-[12px] items-center rounded-[8px] border ${activeTab === 'directory' ? 'bg-[#09090b] border-[#09090b]' : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                }`}
                            style={activeTab === 'directory' ? inlineStyles.topTabBtnActive : undefined}
                            onPress={() => setActiveTab('directory')}
                            activeOpacity={0.7}
                        >
                                <Text className={`text-[12px] ${activeTab === 'directory' ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525b]'}`}>
                                    HR Directory
                                </Text>
                        </TouchableOpacity>
                    )}

                    {canViewRoles && (
                        <TouchableOpacity
                            className={`py-[7px] px-[12px] items-center rounded-[8px] border ${activeTab === 'roles' ? 'bg-[#09090b] border-[#09090b]' : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                }`}
                            style={activeTab === 'roles' ? inlineStyles.topTabBtnActive : undefined}
                            onPress={() => setActiveTab('roles')}
                            activeOpacity={0.7}
                        >
                                <Text className={`text-[12px] ${activeTab === 'roles' ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525b]'}`}>
                                    Roles & RBAC
                                </Text>
                        </TouchableOpacity>
                    )}

                    {canViewOperations && (
                        <TouchableOpacity
                            className={`py-[7px] px-[12px] items-center rounded-[8px] border ${activeTab === 'operations' ? 'bg-[#09090b] border-[#09090b]' : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                }`}
                            style={activeTab === 'operations' ? inlineStyles.topTabBtnActive : undefined}
                            onPress={() => setActiveTab('operations')}
                            activeOpacity={0.7}
                        >
                                <Text className={`text-[12px] ${activeTab === 'operations' ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525b]'}`}>
                                    Operations
                                </Text>
                        </TouchableOpacity>
                    )}
                </ScrollView>
            </View>

            {/* Main Scroll Content */}
            <ScrollView
                className="flex-1"
                contentContainerClassName="px-[16px] py-[12px] pb-[40px]"
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563eb" />
                }
                showsVerticalScrollIndicator={false}
            >
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#2563eb" className="mt-[40px]" />
                ) : (
                    <>


                        {/* TAB 2: HR DIRECTORY & PROFILES */}
                        {activeTab === 'directory' && (
                            <View>
                                {/* Shortcut to Create Account */}
                                {canCreateUser && (
                                    <TouchableOpacity
                                        className="flex-row items-center justify-between bg-[#eff6ff] rounded-[12px] p-[14px] mb-[16px] border border-[#bfdbfe]"
                                        onPress={() => navigation.navigate('CreateUserAccount')}
                                        activeOpacity={0.8}
                                    >
                                        <View className="flex-row items-center flex-1">
                                            <Text className="text-[22px] mr-[12px]">➕</Text>
                                            <View className="flex-1">
                                                <Text className="text-[14px] font-bold text-[#1e40af]">Create User Account</Text>
                                                <Text className="text-[12px] text-[#3b82f6] mt-[2px]">Provision new account with temporary password & approver</Text>
                                            </View>
                                        </View>
                                        <Text className="text-[20px] font-semibold text-[#2563eb] ml-[8px]">›</Text>
                                    </TouchableOpacity>
                                )}

                                {canViewOperations && (
                                    <TouchableOpacity
                                        className={["flex-row items-center justify-between bg-[#eff6ff] rounded-[12px] p-[14px] mb-[16px] border border-[#bfdbfe]", "mb-[16px]"].filter(Boolean).join(' ')} style={[undefined, { marginTop: canCreateUser ? -6 : 0 }].filter(Boolean)}
                                        onPress={() => setAdjustModalVisible(true)}
                                        activeOpacity={0.8}
                                    >
                                        <View className="flex-row items-center flex-1">
                                            <Text className="text-[22px] mr-[12px]">⚖️</Text>
                                            <View className="flex-1">
                                                <Text className="text-[14px] font-bold text-[#1e40af]">Adjust Leave Balance</Text>
                                                <Text className="text-[12px] text-[#3b82f6] mt-[2px]">Credit or debit employee quota individually </Text>
                                            </View>
                                        </View>
                                        <Text className="text-[20px] font-semibold text-[#2563eb] ml-[8px]">›</Text>
                                    </TouchableOpacity>
                                )}

                                <TouchableOpacity
                                    className="flex-row items-center justify-between bg-[#ffffff] rounded-[12px] p-[14px] mb-[16px] border border-[#e2e8f0]"
                                    onPress={() => navigation.navigate('AuditLog')}
                                    activeOpacity={0.8}
                                >
                                    <View className="flex-row items-center flex-1">
                                        <Text className="text-[22px] mr-[12px]">📋</Text>
                                        <View className="flex-1">
                                            <Text className="text-[14px] font-bold text-[#09090b]">Enterprise Audit Trail & Logs</Text>
                                            <Text className="text-[12px] text-[#64748b] mt-[2px]">Review category-segregated activity across tasks, attendance, settings & projects</Text>
                                        </View>
                                    </View>
                                    <Text className="text-[20px] font-semibold text-[#71717a] ml-[8px]">›</Text>
                                </TouchableOpacity>

                                <Text className="text-[11px] font-bold text-[#71717a] tracking-[0.8px] mt-[12px] mb-[8px]">EMPLOYEE HR PROFILES & GOVERNANCE</Text>
                                <TextInput
                                    className="border border-[#e4e4e7] rounded-[8px] px-[12px] py-[8px] text-[13px] text-[#09090b] bg-[#ffffff] mb-[10px]"
                                    placeholder="Search by name, email, code, ID or department..."
                                    placeholderTextColor="#9ca3af"
                                    value={employeeSearch}
                                    onChangeText={setEmployeeSearch}
                                />

                                {filteredEmployees.map(emp => (
                                    <TouchableOpacity
                                        key={emp.id}
                                        className="rounded-[12px] p-[14px] mb-[10px] border" style={inlineStyles.card}
                                        onPress={() => openEmployeeEdit(emp)}
                                        activeOpacity={0.7}
                                    >
                                        <View className="flex-row justify-between items-center">
                                            <View className="flex-1">
                                                <Text className="text-[15px] font-bold text-[#09090b]">{emp.fullName}</Text>
                                                <Text className="text-[12px] text-[#2563eb] font-semibold mt-[2px] mb-[2px]" selectable={true}>
                                                    ✉ {emp.email}
                                                </Text>
                                                <Text className="text-[12px] text-[#71717a] mt-[2px]">
                                                    {emp.designation} ({emp.department})
                                                </Text>
                                                <View className="flex-row items-center flex-wrap gap-[6px] mt-[4px] mb-[2px]">
                                                    <View className="flex-row items-center bg-[#f1f5f9] px-[6px] py-[2px] rounded-[4px] border border-[#e2e8f0]">
                                                        <Text className="text-[10px] font-bold text-[#475569]">EMP CODE: </Text>
                                                        <Text className="text-[10px] font-extrabold text-[#0f172a]">{emp.employeeCode}</Text>
                                                    </View>
                                                    <View className="flex-row items-center bg-[#eff6ff] px-[6px] py-[2px] rounded-[4px] border border-[#bfdbfe] max-w-[240px]">
                                                        <Text className="text-[10px] font-bold text-[#1d4ed8]">EMAIL ID: </Text>
                                                        <Text className="text-[10px] font-bold text-[#1e40af]" style={inlineStyles.empEmailPillValue} numberOfLines={1} ellipsizeMode="tail" selectable={true}>
                                                            {emp.email}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <View className="flex-row flex-wrap gap-[4px] mt-[4px]">
                                                    {(Array.isArray(emp.roles) && emp.roles.length > 0 ? emp.roles : [{ name: emp.role || 'Employee' }]).map((r: any) => (
                                                        <View key={r.id || r.name || r} className="bg-[#eff6ff] border border-[#bfdbfe] px-[6px] py-[2px] rounded-[4px]">
                                                            <Text className="text-[10px] font-bold text-[#1d4ed8]">{r.name || r}</Text>
                                                        </View>
                                                    ))}
                                                </View>
                                            </View>
                                            <View className={["px-[6px] py-[2px] rounded-[4px] bg-[#f4f4f5]", ''].filter(Boolean).join(' ')} style={[undefined, { backgroundColor: emp.isActive ? '#f0fdf4' : '#fef2f2' }].filter(Boolean)}>
                                                <Text className={["text-[10px] font-bold text-[#52525b]", ''].filter(Boolean).join(' ')} style={[undefined, { color: emp.isActive ? '#166534' : '#991b1b' }].filter(Boolean)}>
                                                    {emp.isActive ? 'ACTIVE' : 'INACTIVE'}
                                                </Text>
                                            </View>
                                        </View>

                                        <View className="flex-row flex-wrap gap-[6px] mt-[8px]">
                                            <View className="px-[8px] py-[3px] rounded-[6px] bg-[#f4f4f5]"><Text className="text-[11px] text-[#52525b] font-medium">{emp.location || 'Noida'}</Text></View>
                                            <View className="px-[8px] py-[3px] rounded-[6px] bg-[#f4f4f5]"><Text className="text-[11px] text-[#52525b] font-medium"> Joined: {emp.joiningDate || '2021-01-01'}</Text></View>
                                            {emp.role === 'Super Admin' ? (
                                                <View className={["px-[8px] py-[3px] rounded-[6px] bg-[#f4f4f5]", "bg-[#f0fdf4]"].filter(Boolean).join(' ')}>
                                                    <Text className={["text-[11px] text-[#52525b] font-medium", "text-[#166534] font-bold"].filter(Boolean).join(' ')}> Super Admin (Exempt)</Text>
                                                </View>
                                            ) : (
                                                <View className={["px-[8px] py-[3px] rounded-[6px] bg-[#f4f4f5]", "bg-[#eff6ff]"].filter(Boolean).join(' ')}>
                                                    <Text className={["text-[11px] text-[#52525b] font-medium", "text-[#1d4ed8]"].filter(Boolean).join(' ')}>
                                                        {Array.isArray(emp.reportingManagerIds) && emp.reportingManagerIds.length > 0 ? emp.reportingManagerIds.length : (emp.reportingManagerId ? 1 : 0)} Level RM Flow
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                        <Text className="text-[11px] font-semibold text-[#2563eb] mt-[8px]">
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
                                <View className="flex-row items-center justify-between bg-[#eff6ff] rounded-[12px] p-[14px] mb-[16px] border border-[#bfdbfe]">
                                    <View className="flex-row items-center flex-1">
                                        <Text className="text-[22px] mr-[12px]">🛡️</Text>
                                        <View className="flex-1">
                                            <Text className="text-[14px] font-bold text-[#1e40af]">Granular Role-Based Access Control</Text>
                                            <Text className="text-[12px] text-[#3b82f6] mt-[2px]">
                                                Configure permissions across 9 operational modules or create custom roles
                                            </Text>
                                        </View>
                                    </View>
                                    {canCreateRole && (
                                        <TouchableOpacity
                                            className={["flex-1 py-[9px] rounded-[8px] items-center justify-center", "bg-[#18181b]", "px-[12px]"].filter(Boolean).join(' ')} style={[undefined, undefined, { flex: undefined }].filter(Boolean)}
                                            onPress={handleOpenCreateRole}
                                            activeOpacity={0.8}
                                        >
                                            <Text className="text-[#ffffff] text-[13px] font-semibold">+ New Role</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>

                                <Text className="text-[11px] font-bold text-[#71717a] tracking-[0.8px] mt-[12px] mb-[8px]">CONFIGURED ROLES ({roles.length})</Text>

                                {roles.map(r => {
                                    const permCount = r.permissions?.length || 0;
                                    const userCount = r.userCount ?? r.users?.length ?? 0;
                                    const isSuperAdminRole = r.slug === 'super_admin';

                                    return (
                                        <View key={r.id} className="rounded-[12px] p-[14px] mb-[10px] border" style={inlineStyles.card}>
                                            <View className="flex-row justify-between items-center">
                                                <View className="flex-1">
                                                    <View className="flex-row items-center gap-[8px]">
                                                        <Text className="text-[15px] font-bold text-[#09090b]">{r.name}</Text>
                                                        <View
                                                            className={["px-[6px] py-[2px] rounded-[4px] bg-[#f4f4f5]", "border"].filter(Boolean).join(' ')} style={[undefined, { backgroundColor: r.isSystem ? '#f4f4f5' : '#eff6ff', borderColor: r.isSystem ? '#e4e4e7' : '#bfdbfe' }].filter(Boolean)}
                                                        >
                                                            <Text
                                                                className={["text-[10px] font-bold text-[#52525b]", ''].filter(Boolean).join(' ')} style={[undefined, { color: r.isSystem ? '#52525b' : '#1d4ed8' }].filter(Boolean)}
                                                            >
                                                                {r.isSystem ? ' SYSTEM' : ' CUSTOM'}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                    <Text className="text-[12px] text-[#71717a] mt-[2px]">
                                                        {r.description || (r.isSystem ? 'Default system role' : 'Custom organization role')}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View className="flex-row flex-wrap gap-[6px] mt-[8px]">
                                                <View className="px-[8px] py-[3px] rounded-[6px] bg-[#f4f4f5]">
                                                    <Text className="text-[11px] text-[#52525b] font-medium">
                                                        {isSuperAdminRole ? 'All Permissions (Bypass)' : `${permCount} Permissions`}
                                                    </Text>
                                                </View>
                                                <View className="px-[8px] py-[3px] rounded-[6px] bg-[#f4f4f5]">
                                                    <Text className="text-[11px] text-[#52525b] font-medium">
                                                        {userCount} {userCount === 1 ? 'User' : 'Users'} Assigned
                                                    </Text>
                                                </View>
                                            </View>

                                            <View className={["flex-row gap-[10px] mt-[12px]", "mt-[10px]"].filter(Boolean).join(' ')}>
                                                {!isSuperAdminRole && canEditRole && (
                                                    <TouchableOpacity
                                                        className={["flex-1 py-[9px] rounded-[8px] items-center justify-center", "border border-[#2563eb]"].filter(Boolean).join(' ')}
                                                        onPress={() => handleOpenEditRole(r)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text className="text-[#2563eb] text-[13px] font-semibold">Configure Permissions</Text>
                                                    </TouchableOpacity>
                                                )}

                                                {!r.isSystem && canDeleteRole && (
                                                    <TouchableOpacity
                                                        className={["flex-1 py-[9px] rounded-[8px] items-center justify-center", "bg-[#fef2f2] border border-[#fca5a5]"].filter(Boolean).join(' ')}
                                                        onPress={() => handleDeleteRole(r)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text className="text-[#b91c1c] text-[13px] font-semibold">Delete</Text>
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
                                <Text className="text-[11px] font-bold text-[#71717a] tracking-[0.8px] mt-[12px] mb-[8px]">LEAVE BALANCE ADJUSTMENTS</Text>
                                <TouchableOpacity
                                    className="flex-row items-center justify-between bg-[#eff6ff] rounded-[12px] p-[14px] mb-[16px] border border-[#bfdbfe]"
                                    onPress={() => setAdjustModalVisible(true)}
                                    activeOpacity={0.8}
                                >
                                    <View className="flex-row items-center flex-1">
                                        <Text className="text-[22px] mr-[12px]">⚖️</Text>
                                        <View className="flex-1">
                                            <Text className="text-[14px] font-bold text-[#1e40af]">Adjust Leave Balance</Text>
                                            <Text className="text-[12px] text-[#3b82f6] mt-[2px]">
                                                Credit or debit employee quota individually with mandatory audit reason
                                            </Text>
                                        </View>
                                    </View>
                                    <Text className="text-[20px] font-semibold text-[#2563eb] ml-[8px]">›</Text>
                                </TouchableOpacity>

                                <Text className="text-[11px] font-bold text-[#71717a] tracking-[0.8px] mt-[12px] mb-[8px]">YEAR-END PROCESSING & CARRY FORWARD</Text>
                                <View className="rounded-[12px] p-[14px] mb-[10px] border" style={inlineStyles.card}>
                                    <Text className="text-[15px] font-bold text-[#09090b]">2026 Year-End Transition Engine</Text>
                                    <Text className="text-[12px] text-[#71717a] mt-[2px]">
                                        Calculates carry-forward caps (e.g. 30d for EL), lapses expired quotas, and opens 2027 balances.
                                    </Text>

                                    <View className="flex-row gap-[10px] mt-[12px]">
                                        <TouchableOpacity
                                            className={["flex-1 py-[9px] rounded-[8px] items-center justify-center", "border border-[#2563eb]"].filter(Boolean).join(' ')}
                                            onPress={handlePreviewYearEnd}
                                            disabled={loadingYearEnd}
                                        >
                                            {loadingYearEnd ? (
                                                <ActivityIndicator size="small" color="#2563eb" />
                                            ) : (
                                                <Text className="text-[#2563eb] text-[13px] font-semibold">Preview Calculation</Text>
                                            )}
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            className={["flex-1 py-[9px] rounded-[8px] items-center justify-center", "bg-[#18181b]"].filter(Boolean).join(' ')}
                                            onPress={handleExecuteYearEnd}
                                        >
                                            <Text className="text-[#ffffff] text-[13px] font-semibold">Execute Roll-Over</Text>
                                        </TouchableOpacity>
                                    </View>

                                    {yearEndPreview && (
                                        <View className="mt-[12px] p-[10px] bg-[#f8faff] rounded-[8px] border border-[#bfdbfe]">
                                            <Text className="text-[12px] font-bold text-[#1e40af] mb-[4px]">Simulation Result (2026 → 2027):</Text>
                                            <Text className="text-[12px] text-[#334155] mb-[2px]">• Total Eligible Employees: {yearEndPreview.totalEligibleEmployees}</Text>
                                            <Text className="text-[12px] text-[#334155] mb-[2px]">• Carried Forward: {yearEndPreview.totalCarryForwardDays} days</Text>
                                            <Text className="text-[12px] text-[#334155] mb-[2px]">• Lapsed (Lost): {yearEndPreview.totalLapsedDays} days</Text>
                                        </View>
                                    )}
                                </View>

                                <Text className="text-[11px] font-bold text-[#71717a] tracking-[0.8px] mt-[12px] mb-[8px]">DATA IMPORTS (SPREADSHEET TEMPLATES)</Text>
                                <View className="rounded-[12px] p-[14px] mb-[10px] border" style={inlineStyles.card}>
                                    <Text className="text-[15px] font-bold text-[#09090b]">Bulk Import Engine</Text>
                                    <Text className="text-[12px] text-[#71717a] mt-[2px]">
                                        Upload employees, opening balances, holidays, or tasks from spreadsheet templates with error checking.
                                    </Text>

                                    <TouchableOpacity
                                        className={["flex-1 py-[9px] rounded-[8px] items-center justify-center", "bg-[#18181b]", "mt-[10px]"].filter(Boolean).join(' ')}
                                        onPress={() => setImportModalVisible(true)}
                                    >
                                        <Text className="text-[#ffffff] text-[13px] font-semibold">+ Launch Import Assistant</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}


                    </>
                )}
            </ScrollView>

            {/* MODAL: EDIT EMPLOYEE HR PROFILE */}
            <Modal visible={empModalVisible} transparent animationType="fade" onRequestClose={() => setEmpModalVisible(false)}>
                <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center items-center p-[16px]">
                    <View className="w-[100%] max-w-[440px] rounded-[16px] p-[18px] max-h-[90%]" style={inlineStyles.modalBox}>
                        <Text className="text-[17px] font-bold text-[#09090b]">Edit Employee HR Profile</Text>
                        <Text className="text-[12px] text-[#71717a] mt-[2px] mb-[12px]">{selectedEmployee?.fullName}</Text>
                        <View className="flex-row flex-wrap gap-[8px] mt-[4px] mb-[12px]">
                            <View className="flex-row items-center bg-[#f8fafc] border border-[#cbd5e1] rounded-[6px] px-[8px] py-[4px]">
                                <Text className="text-[11px] font-bold text-[#64748b]">EMP CODE: </Text>
                                <Text className="text-[11px] font-bold text-[#0f172a]" style={inlineStyles.modalIdPillValue}>{selectedEmployee?.employeeCode}</Text>
                            </View>
                            <View className={["flex-row items-center bg-[#f8fafc] border border-[#cbd5e1] rounded-[6px] px-[8px] py-[4px]", "bg-[#eff6ff] border-[#bfdbfe]"].filter(Boolean).join(' ')}>
                                <Text className={["text-[11px] font-bold text-[#64748b]", "text-[#1d4ed8]"].filter(Boolean).join(' ')}>EMAIL ID: </Text>
                                <Text className={["text-[11px] font-bold text-[#0f172a]", "text-[#1d4ed8]"].filter(Boolean).join(' ')} style={[inlineStyles.modalIdPillValue, undefined].filter(Boolean)} selectable={true}>
                                    {empEmail || selectedEmployee?.email}
                                </Text>
                            </View>
                        </View>

                        <ScrollView className="max-h-[420px]" showsVerticalScrollIndicator={false}>
                            {/* MULTIPLE ROLES ASSIGNMENT */}
                            {canAssignRoles && (
                                <View>
                                    <View className="flex-row items-center justify-between mt-[6px] mb-[6px]">
                                        <Text className="text-[10px] font-bold text-[#52525b] mb-[3px] mt-[6px] uppercase">ASSIGNED ROLES (MULTI-SELECT)</Text>
                                        <View className="bg-[#dbeafe] px-[8px] py-[2px] rounded-[12px]">
                                            <Text className="text-[10px] font-extrabold text-[#1e40af] tracking-[0.5px]">
                                                {empRoles.length} {empRoles.length === 1 ? 'ROLE' : 'ROLES'}
                                            </Text>
                                        </View>
                                    </View>

                                    {/* DROPDOWN TRIGGER BOX */}
                                    <TouchableOpacity
                                        className={["flex-row items-center justify-between bg-[#ffffff] border-[1.5px] border-[#cbd5e1] rounded-[10px] px-[12px] py-[10px] mb-[8px]", (roleDropdownVisible ? "border-[#2563eb] bg-[#f8faff]" : '')].filter(Boolean).join(' ')}
                                        onPress={() => setRoleDropdownVisible(prev => !prev)}
                                        activeOpacity={0.8}
                                    >
                                        <View className="flex-1">
                                            <View className="flex-row flex-wrap gap-[6px] mb-[4px]">
                                                {empRoles.map(r => (
                                                    <View key={r} className="flex-row items-center bg-[#eff6ff] border border-[#93c5fd] py-[4px] px-[8px] rounded-[6px]">
                                                        <Text className="text-[12px] font-bold text-[#1d4ed8] mr-[4px]">{r}</Text>
                                                        {empRoles.length > 1 && (
                                                            <TouchableOpacity
                                                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                                onPress={() => setEmpRoles(prev => prev.filter(x => x !== r))}
                                                            >
                                                                <Text className="text-[11px] font-extrabold text-[#3b82f6] px-[2px]">✕</Text>
                                                            </TouchableOpacity>
                                                        )}
                                                    </View>
                                                ))}
                                            </View>
                                            <Text className="text-[11px] text-[#64748b] mt-[2px]">
                                                {roleDropdownVisible ? '▲ Tap to collapse role dropdown' : '▼ Tap to open dropdown & select roles'}
                                            </Text>
                                        </View>
                                        <View className="ml-[10px] w-[28px] h-[28px] rounded-[14px] bg-[#f1f5f9] items-center justify-center">
                                            <Text className="text-[12px] text-[#1e293b] font-extrabold">{roleDropdownVisible ? '▲' : '▼'}</Text>
                                        </View>
                                    </TouchableOpacity>

                                    {/* EXPANDABLE DROPDOWN MENU */}
                                    {roleDropdownVisible && (
                                        <View className="bg-[#ffffff] border border-[#bfdbfe] rounded-[10px] mb-[12px] overflow-hidden">
                                            <View className="flex-row justify-between items-center px-[14px] py-[8px] bg-[#eff6ff] border-b border-b-[#dbeafe]">
                                                <Text className="text-[12px] font-bold text-[#1e40af]">Select Assigned Roles</Text>
                                                <TouchableOpacity
                                                    className="bg-[#2563eb] px-[10px] py-[4px] rounded-[6px]"
                                                    onPress={() => setRoleDropdownVisible(false)}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text className="text-[11px] font-bold text-[#ffffff]">Done ✓</Text>
                                                </TouchableOpacity>
                                            </View>
                                            <ScrollView className="max-h-[220px] p-[6px]" nestedScrollEnabled={true}>
                                                {roles.map(r => {
                                                    const rName = r.name || r;
                                                    const isChecked = empRoles.includes(rName);

                                                    return (
                                                        <TouchableOpacity
                                                            key={r.id || rName}
                                                            className={["flex-row items-center py-[8px] px-[10px] rounded-[6px] mb-[4px]", (isChecked ? "bg-[#f0f7ff]" : '')].filter(Boolean).join(' ')}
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
                                                            <View className={["w-[20px] h-[20px] rounded-[4px] border-[1.5px] border-[#94a3b8] items-center justify-center bg-[#ffffff]", (isChecked ? "bg-[#2563eb] border-[#2563eb]" : '')].filter(Boolean).join(' ')}>
                                                                {isChecked && <Text className="text-[#ffffff] text-[12px] font-black">✓</Text>}
                                                            </View>
                                                            <View className="flex-1 ml-[10px]">
                                                                <Text className={["text-[13px] font-semibold text-[#1e293b]", (isChecked ? "text-[#1d4ed8] font-bold" : '')].filter(Boolean).join(' ')}>
                                                                    {rName}
                                                                </Text>
                                                                <Text className="text-[11px] text-[#64748b] mt-[1px]">
                                                                    {r.isSystem !== false ? 'System Role' : 'Custom Granular Role'}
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
                                            </ScrollView>
                                        </View>
                                    )}
                                </View>
                            )}

                            <Text className="text-[10px] font-bold text-[#52525b] mb-[3px] mt-[6px] uppercase">WORKING EMAIL ID</Text>
                            <TextInput
                                className="border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]"
                                value={empEmail}
                                onChangeText={setEmpEmail}
                                placeholder="e.g. emp.01@feathrtech.com"
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />

                            <Text className="text-[10px] font-bold text-[#52525b] mb-[3px] mt-[6px] uppercase">DESIGNATION</Text>
                            <TextInput className="border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]" value={empDesig} onChangeText={setEmpDesig} />

                            <Text className="text-[10px] font-bold text-[#52525b] mb-[3px] mt-[6px] uppercase">DEPARTMENT</Text>
                            <TextInput className="border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]" value={empDept} onChangeText={setEmpDept} />

                            <Text className="text-[10px] font-bold text-[#52525b] mb-[3px] mt-[6px] uppercase">LOCATION / WORK SITE</Text>
                            <TextInput className="border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]" value={empLoc} onChangeText={setEmpLoc} />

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

                            <View className="flex-row items-center justify-between">
                                <Text className="text-[13px] font-semibold text-[#09090b]">Active Employment Status</Text>
                                <Switch value={empActive} onValueChange={setEmpActive} />
                            </View>

                            {/* REPORTING MANAGERS APPROVAL HIERARCHY (1 TO 3 RMs) */}
                            {empRoles.some(r => r.toLowerCase().includes('super admin')) || selectedEmployee?.role === 'Super Admin' ? (
                                <View className="bg-[#f0fdf4] border border-[#bbf7d0] rounded-[8px] p-[12px] my-[10px]">
                                    <Text className="text-[13px] font-bold text-[#166534]">⚡ Super Admin Account</Text>
                                    <Text className="text-[11px] text-[#15803d] mt-[2px]">
                                        Super Admin is exempt from approval workflows. All leave requests auto-approve immediately.
                                    </Text>
                                </View>
                            ) : (
                                <View className="bg-[#f8fafc] border border-[#e2e8f0] rounded-[10px] p-[12px] my-[10px]">
                                    <View className="flex-row justify-between items-center mb-[6px]">
                                        <Text className="text-[11px] font-extrabold text-[#0f172a] tracking-[0.5px]">
                                            REPORTING MANAGERS WORKFLOW ({empReportingManagerIds.length} OF 3) *
                                        </Text>
                                        <View className="bg-[#eff6ff] px-[6px] py-[2px] rounded-[4px]">
                                            <Text className="text-[10px] font-bold text-[#1d4ed8]">SEQUENTIAL ORDER</Text>
                                        </View>
                                    </View>
                                    <Text className="text-[11px] text-[#64748b] mb-[10px] leading-[15px]">
                                        Sequential approval order: Level 1 allows → advances to Level 2 → Level 3 finalizes.
                                    </Text>

                                    {empReportingManagerIds.map((rmId, idx) => {
                                        const approver = availableApprovers.find(a => a.id === rmId) || employees.find(e => e.id === rmId);
                                        const isLevel1 = idx === 0;
                                        const levelLabel = `LEVEL ${idx + 1} APPROVER${isLevel1 ? ' (PRIMARY)' : idx === empReportingManagerIds.length - 1 ? ' (FINAL)' : ''}`;

                                        return (
                                            <View key={idx} className="mb-[8px] bg-[#ffffff] rounded-[8px] border border-[#e2e8f0] p-[10px]">
                                                <View className="flex-row justify-between items-center mb-[4px]">
                                                    <Text className="text-[11px] font-bold text-[#0284c7]">{levelLabel}</Text>
                                                    {!isLevel1 && (
                                                        <TouchableOpacity onPress={() => handleRemoveEmpRmLevel(idx)}>
                                                            <Text className="text-[11px] text-[#ef4444] font-semibold">✕ Remove Level</Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                                <TouchableOpacity
                                                    className="flex-row items-center justify-between py-[4px]"
                                                    onPress={() => openEmpRmPicker(idx)}
                                                    activeOpacity={0.7}
                                                >
                                                    <View className="flex-1">
                                                        {approver ? (
                                                            <>
                                                                <Text className="text-[13px] font-bold text-[#0f172a]">{approver.fullName || approver.name}</Text>
                                                                <Text className="text-[11px] text-[#64748b]">
                                                                    Code: {approver.employeeCode} · {approver.role || approver.designation} ({approver.department})
                                                                </Text>
                                                                <Text className="text-[11px] text-[#2563eb] font-medium">
                                                                    Email: {approver.email}
                                                                </Text>
                                                            </>
                                                        ) : (
                                                            <Text className="text-[12px] text-[#94a3b8]">Tap to select approver...</Text>
                                                        )}
                                                    </View>
                                                    <Text className="text-[12px] text-[#2563eb] font-bold">Change ›</Text>
                                                </TouchableOpacity>
                                            </View>
                                        );
                                    })}

                                    {empReportingManagerIds.length < 3 && (
                                        <TouchableOpacity
                                            className="flex-row items-center justify-center bg-[#ffffff] border border-[#93c5fd] rounded-[8px] py-[9px] mt-[2px]"
                                            onPress={handleAddEmpRmLevel}
                                            activeOpacity={0.7}
                                        >
                                            <Text className="text-[#2563eb] text-[12px] font-bold">
                                                + Add Level {empReportingManagerIds.length + 1} Reporting Manager
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            )}

                            {/* INDIVIDUAL DIRECT PERMISSIONS (CUSTOM OVERRIDES) */}
                            {canEditPermissions && (
                                <View className="mt-[14px]">
                                    <TouchableOpacity
                                        className="flex-row justify-between items-center bg-[#f8fafc] p-[12px] rounded-[8px] border border-[#e2e8f0]"
                                        onPress={() => setEmpDirectPermsOpen(prev => !prev)}
                                        activeOpacity={0.8}
                                    >
                                        <View className="flex-1">
                                            <Text className="text-[13px] font-bold text-[#0f172a]">
                                                Direct Individual Permissions
                                            </Text>
                                            <Text className="text-[11px] text-[#64748b] mt-[2px]">
                                                {rolePermissionsMap.size} available in role • {empDirectPerms.length} direct override(s)
                                            </Text>
                                        </View>
                                        <Text className="text-[13px] text-[#0284c7] font-semibold">
                                            {empDirectPermsOpen ? '▲ Collapse' : '▼ Expand'}
                                        </Text>
                                    </TouchableOpacity>

                                    {empDirectPermsOpen && (
                                        <View className="mt-[8px] bg-[#ffffff] border border-[#e2e8f0] rounded-[8px] p-[10px]">
                                            {/* Status & Counts Header Banner */}
                                            <View className="flex-row flex-wrap gap-[8px] mb-[8px] p-[8px] bg-[#f8fafc] rounded-[6px] border border-[#e2e8f0]">
                                                <View className="flex-row items-center gap-[5px]">
                                                    <View className="w-[8px] h-[8px] rounded-[4px] bg-[#16a34a]" />
                                                    <Text className="text-[11px] font-bold text-[#166534]">
                                                        {rolePermissionsMap.size} in Assigned Role ({empRoles.join(', ') || 'Employee'})
                                                    </Text>
                                                </View>
                                                <View className="flex-row items-center gap-[5px] ml-[6px]">
                                                    <View className="w-[8px] h-[8px] rounded-[4px] bg-[#2563eb]" />
                                                    <Text className="text-[11px] font-bold text-[#1d4ed8]">
                                                        {empDirectPerms.length} Direct Custom Override(s)
                                                    </Text>
                                                </View>
                                            </View>

                                            <TextInput
                                                className={["border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]", "mb-[8px] h-[36px] text-[12px]"].filter(Boolean).join(' ')}
                                                placeholder="Search permission (e.g. project.create)..."
                                                placeholderTextColor="#94a3b8"
                                                value={empDirectPermSearch}
                                                onChangeText={setEmpDirectPermSearch}
                                            />

                                            <ScrollView className="max-h-[240px]" nestedScrollEnabled={true}>
                                                {Object.entries(groupedPermissions).map(([mod, perms]) => {
                                                    const filtered = (perms || []).filter((p: any) =>
                                                        !empDirectPermSearch.trim() ||
                                                        (p.key && p.key.toLowerCase().includes(empDirectPermSearch.toLowerCase())) ||
                                                        (p.description && p.description.toLowerCase().includes(empDirectPermSearch.toLowerCase()))
                                                    );
                                                    if (filtered.length === 0) return null;

                                                    return (
                                                        <View key={mod} className="mb-[12px]">
                                                            <Text className="text-[11px] font-extrabold text-[#475569] uppercase mb-[4px]">
                                                                {mod}
                                                            </Text>
                                                            {filtered.map((p: any) => {
                                                                const isDirectlyChecked = empDirectPerms.includes(p.key) || empDirectPerms.includes(p.id);
                                                                const inheritedRole = rolePermissionsMap.get(p.key) || rolePermissionsMap.get(p.id);
                                                                const isAlreadyAvailable = !!inheritedRole;

                                                                return (
                                                                    <TouchableOpacity
                                                                        key={p.id || p.key}
                                                                        className={["flex-row items-center py-[8px] px-[10px] rounded-[6px] mb-[4px]", ((isDirectlyChecked || isAlreadyAvailable) ? "bg-[#f0f7ff]" : ''), "py-[7px] px-[8px] my-[2px] rounded-[6px]"].filter(Boolean).join(' ')}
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
                                                                        <View className={["w-[20px] h-[20px] rounded-[4px] border-[1.5px] border-[#94a3b8] items-center justify-center bg-[#ffffff]", (isDirectlyChecked ? "bg-[#2563eb] border-[#2563eb]" : (isAlreadyAvailable ? "bg-[#dcfce7] border-[#16a34a]" : '')), "w-[20px] h-[20px] rounded-[4px] items-center justify-center"].filter(Boolean).join(' ')}>
                                                                            {isDirectlyChecked ? (
                                                                                <Text className={["text-[#ffffff] text-[12px] font-black", "text-[11px]"].filter(Boolean).join(' ')}>✓</Text>
                                                                            ) : isAlreadyAvailable ? (
                                                                                <Text className="text-[11px] text-[#16a34a] font-bold">✓</Text>
                                                                            ) : null}
                                                                        </View>
                                                                        <View className="flex-1 ml-[8px]">
                                                                            <View className="flex-row items-center flex-wrap gap-[6px]">
                                                                                <Text className={["text-[13px] font-semibold text-[#1e293b]", ((isDirectlyChecked || isAlreadyAvailable) ? "text-[#1d4ed8] font-bold" : ''), "text-[12px] font-bold"].filter(Boolean).join(' ')} style={[undefined, undefined, { color: isDirectlyChecked ? '#1d4ed8' : (isAlreadyAvailable ? '#166534' : '#0f172a') }].filter(Boolean)}>
                                                                                    {p.key}
                                                                                </Text>

                                                                                {isAlreadyAvailable && (
                                                                                    <View className="bg-[#dcfce7] px-[5px] py-[1px] rounded-[4px]">
                                                                                        <Text className="text-[9.5px] font-bold text-[#166534]">
                                                                                            🛡️ In {inheritedRole}
                                                                                        </Text>
                                                                                    </View>
                                                                                )}

                                                                                {isDirectlyChecked && (
                                                                                    <View className="bg-[#dbeafe] px-[5px] py-[1px] rounded-[4px]">
                                                                                        <Text className="text-[9.5px] font-bold text-[#1d4ed8]">
                                                                                            ⚡ Direct Override
                                                                                        </Text>
                                                                                    </View>
                                                                                )}
                                                                            </View>

                                                                            {p.description && (
                                                                                <Text className="text-[10px] text-[#64748b] mt-[1px]" numberOfLines={2}>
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
                                <View className="mt-[16px] p-[12px] bg-[#f8fafc] rounded-[8px] border border-[#e2e8f0]">
                                    <View className="flex-row items-center justify-between mb-[6px]">
                                        <Text className={["text-[10px] font-bold text-[#52525b] mb-[3px] mt-[6px] uppercase", "mb-[0px]"].filter(Boolean).join(' ')}>RESET EMPLOYEE PASSWORD</Text>
                                        <View className="bg-[#eff6ff] px-[6px] py-[2px] rounded-[4px]">
                                            <Text className="text-[9px] font-bold text-[#2563eb]">SUPER ADMIN ONLY</Text>
                                        </View>
                                    </View>
                                    <View className="flex-row items-center bg-[#ffffff] rounded-[6px] border border-[#d1d5db] px-[10px]">
                                        <TextInput
                                            className="flex-1 h-[40px] text-[13px] text-[#09090b]"
                                            placeholder="Enter new password (min 6 chars)"
                                            placeholderTextColor="#9ca3af"
                                            value={empNewPassword}
                                            onChangeText={setEmpNewPassword}
                                            secureTextEntry={!showEmpPassword}
                                            autoCapitalize="none"
                                        />
                                        <TouchableOpacity onPress={() => setShowEmpPassword(!showEmpPassword)} className="p-[6px]">
                                            <Text className="text-[12px] text-[#2563eb] font-semibold">
                                                {showEmpPassword ? 'Hide' : 'Show'}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                    <Text className="text-[11px] text-[#64748b] mt-[4px]">
                                        Leave blank to keep existing password. Super Admin permission granted.
                                    </Text>
                                </View>
                            )}
                        </ScrollView>

                        <View className="flex-row justify-end gap-[10px] mt-[16px]">
                            <TouchableOpacity className="px-[14px] py-[8px] rounded-[8px] bg-[#f4f4f5]" onPress={() => setEmpModalVisible(false)}>
                                <Text className="text-[12px] font-semibold text-[#52525b]">Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity className="px-[16px] py-[8px] rounded-[8px] bg-[#2563eb]" onPress={handleSaveEmployee}>
                                <Text className="text-[12px] font-bold text-[#ffffff]">Save Changes</Text>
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
                <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center items-center p-[16px]">
                    <View className="w-[100%] max-w-[440px] rounded-[16px] p-[18px] max-h-[90%]" style={inlineStyles.modalBox}>
                        <Text className="text-[17px] font-bold text-[#09090b]">
                            Select Level {empRmPickerLevel !== null ? empRmPickerLevel + 1 : 1} Reporting Manager
                        </Text>
                        <Text className="text-[12px] text-[#71717a] mt-[2px] mb-[12px]">
                            Choose an authorized manager for {selectedEmployee?.fullName}
                        </Text>

                        <ScrollView className="max-h-[320px]" showsVerticalScrollIndicator={false}>
                            {(availableApprovers.length > 0 ? availableApprovers : employees)
                                .filter(a => a.id !== selectedEmployee?.id)
                                .map(a => {
                                    const isSelectedAtThisLevel = empRmPickerLevel !== null && empReportingManagerIds[empRmPickerLevel] === a.id;
                                    const isSelectedAtOtherLevel = empReportingManagerIds.includes(a.id) && !isSelectedAtThisLevel;
                                    const existingLevelIndex = empReportingManagerIds.indexOf(a.id);

                                    return (
                                        <TouchableOpacity
                                            key={a.id}
                                            className="p-[10px] rounded-[8px] border mb-[6px] flex-row items-center" style={{ borderColor: isSelectedAtThisLevel ? '#2563eb' : '#e2e8f0', backgroundColor: isSelectedAtThisLevel ? '#eff6ff' : '#ffffff', opacity: isSelectedAtOtherLevel ? 0.45 : 1 }}
                                            disabled={isSelectedAtOtherLevel}
                                            onPress={() => handleSelectEmpRm(a.id)}
                                            activeOpacity={0.7}
                                        >
                                            <View className="flex-1">
                                                <Text className="text-[13px] font-bold" style={{ color: isSelectedAtThisLevel ? '#1d4ed8' : '#0f172a' }}>
                                                    {a.fullName || a.name}
                                                </Text>
                                                <Text className="text-[11px] text-[#64748b]">
                                                    Code: {a.employeeCode} · {a.role || a.designation} ({a.department})
                                                </Text>
                                                <Text className="text-[11px] text-[#2563eb] font-medium">
                                                    Email: {a.email}
                                                </Text>
                                                {isSelectedAtOtherLevel && (
                                                    <Text className="text-[10px] text-[#f59e0b] font-bold mt-[2px]">
                                                        Already selected for Level {existingLevelIndex + 1}
                                                    </Text>
                                                )}
                                            </View>
                                            {isSelectedAtThisLevel && (
                                                <Text className="text-[16px] text-[#2563eb] font-extrabold">✓</Text>
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                        </ScrollView>

                        <TouchableOpacity
                            className={["px-[14px] py-[8px] rounded-[8px] bg-[#f4f4f5]", "mt-[12px] w-[100%] items-center"].filter(Boolean).join(' ')}
                            onPress={() => setEmpRmModalVisible(false)}
                        >
                            <Text className="text-[12px] font-semibold text-[#52525b]">Close</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* MODAL: DATA IMPORT ASSISTANT */}
            <Modal visible={importModalVisible} transparent animationType="fade" onRequestClose={() => setImportModalVisible(false)}>
                <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center items-center p-[16px]">
                    <View className="w-[100%] max-w-[440px] rounded-[16px] p-[18px] max-h-[90%]" style={inlineStyles.modalBox}>
                        <Text className="text-[17px] font-bold text-[#09090b]">Bulk Data Import Assistant</Text>
                        <Text className="text-[12px] text-[#71717a] mt-[2px] mb-[12px]">Select category and paste spreadsheet records (JSON array)</Text>

                        <View className="flex-row flex-wrap gap-[6px] mt-[8px]">
                            {(['employees', 'balances', 'holidays', 'tasks'] as const).map(t => {
                                const isSelected = importType === t;
                                return (
                                    <TouchableOpacity
                                        key={t}
                                        className={`px-[10px] py-[5px] rounded-[6px] border ${isSelected ? 'bg-[#09090b] border-[#09090b]' : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                            }`}
                                        onPress={() => setImportType(t)}
                                    >
                                        <Text className={`text-[11px] font-semibold ${isSelected ? 'text-[#ffffff]' : 'text-[#52525b]'}`}>
                                            {t.toUpperCase()}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <Text className="text-[10px] font-bold text-[#52525b] mb-[3px] mt-[6px] uppercase">RECORDS PAYLOAD (JSON ARRAY)</Text>
                        <TextInput
                            className={["border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]", "h-[100px]"].filter(Boolean).join(' ')}
                            multiline
                            placeholder='[{"fullName": "New Staff", "email": "staff@feathrtech.internal"}]'
                            value={importText}
                            onChangeText={setImportText}
                        />

                        <View className="flex-row justify-end gap-[10px] mt-[16px]">
                            <TouchableOpacity className="px-[14px] py-[8px] rounded-[8px] bg-[#f4f4f5]" onPress={() => setImportModalVisible(false)}>
                                <Text className="text-[12px] font-semibold text-[#52525b]">Close</Text>
                            </TouchableOpacity>
                            <TouchableOpacity className="px-[16px] py-[8px] rounded-[8px] bg-[#2563eb]" onPress={handleRunImport}>
                                <Text className="text-[12px] font-bold text-[#ffffff]">Run Import</Text>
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
                <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center items-center p-[16px]">
                    <View className={["w-[100%] max-w-[440px] rounded-[16px] p-[18px] max-h-[90%]", "max-h-[90%] pb-[16px]"].filter(Boolean).join(' ')} style={[inlineStyles.modalBox, undefined].filter(Boolean)}>
                        <Text className="text-[17px] font-bold text-[#09090b]">
                            {isEditingRole ? `Configure Permissions: ${roleFormName}` : 'Create Custom Role'}
                        </Text>
                        <Text className="text-[12px] text-[#71717a] mt-[2px] mb-[12px]">
                            {isEditingRole
                                ? 'Toggle permissions or use module buttons to batch select.'
                                : 'Define a new organization role with granular capabilities.'}
                        </Text>

                        <ScrollView showsVerticalScrollIndicator={false} className="max-h-[420px]">
                            {!selectedRoleForEdit?.isSystem && (
                                <>
                                    <Text className="text-[10px] font-bold text-[#52525b] mb-[3px] mt-[6px] uppercase">ROLE NAME *</Text>
                                    <TextInput
                                        className="border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]"
                                        placeholder="e.g. QA Lead, Project Coordinator, Payroll Specialist"
                                        placeholderTextColor="#9ca3af"
                                        value={roleFormName}
                                        onChangeText={setRoleFormName}
                                    />

                                    <Text className="text-[10px] font-bold text-[#52525b] mb-[3px] mt-[6px] uppercase">DESCRIPTION</Text>
                                    <TextInput
                                        className="border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]"
                                        placeholder="e.g. Manages test cycles, defect triage and quality sign-off"
                                        placeholderTextColor="#9ca3af"
                                        value={roleFormDesc}
                                        onChangeText={setRoleFormDesc}
                                    />
                                </>
                            )}

                            <View className="flex-row items-center justify-between mt-[10px] mb-[8px]">
                                <Text className={["text-[11px] font-bold text-[#71717a] tracking-[0.8px] mt-[12px] mb-[8px]", "mb-[0px]"].filter(Boolean).join(' ')}>
                                    PERMISSIONS MATRIX ({selectedPermIds.length} SELECTED)
                                </Text>
                            </View>

                            {Object.entries(groupedPermissions).map(([moduleKey, perms]) => {
                                const allInModuleSelected = perms.every((p: any) => selectedPermIds.includes(p.id));
                                return (
                                    <View key={moduleKey} className="bg-[#f8fafc] rounded-[10px] border border-[#e2e8f0] p-[10px] mb-[10px]">
                                        <View className="flex-row justify-between items-center mb-[8px]">
                                            <Text className="text-[12px] font-bold text-[#1e293b]">
                                                📁 {moduleKey.toUpperCase()} ({perms.length})
                                            </Text>
                                            <TouchableOpacity
                                                className="py-[3px] px-[8px] bg-[#e2e8f0] rounded-[6px]"
                                                onPress={() => toggleModuleAll(perms)}
                                                activeOpacity={0.7}
                                            >
                                                <Text className="text-[11px] font-semibold text-[#334155]">
                                                    {allInModuleSelected ? 'Deselect All' : 'Select All'}
                                                </Text>
                                            </TouchableOpacity>
                                        </View>

                                        <View className="gap-[6px]">
                                            {perms.map((p: any) => {
                                                const isChecked = selectedPermIds.includes(p.id);
                                                return (
                                                    <TouchableOpacity
                                                        key={p.id}
                                                        className={["flex-row items-center bg-[#ffffff] rounded-[6px] border border-[#e2e8f0] p-[8px]", (isChecked ? "border-[#2563eb] bg-[#eff6ff]" : '')].filter(Boolean).join(' ')}
                                                        onPress={() => togglePermission(p.id)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text className={["text-[16px] mr-[8px] text-[#94a3b8]", (isChecked ? "text-[#2563eb] font-bold" : '')].filter(Boolean).join(' ')}>
                                                            {isChecked ? '☑' : '☐'}
                                                        </Text>
                                                        <View className="flex-1">
                                                            <Text className={["text-[12px] font-semibold text-[#1e293b]", (isChecked ? "text-[#1d4ed8]" : '')].filter(Boolean).join(' ')}>
                                                                {p.key}
                                                            </Text>
                                                            {p.description ? (
                                                                <Text className="text-[10px] text-[#64748b] mt-[1px]" numberOfLines={1}>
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

                        <View className={["flex-row justify-end gap-[10px] mt-[16px]", "mt-[14px]"].filter(Boolean).join(' ')}>
                            <TouchableOpacity
                                className="px-[14px] py-[8px] rounded-[8px] bg-[#f4f4f5]"
                                onPress={() => setRoleModalVisible(false)}
                                disabled={savingRole}
                            >
                                <Text className="text-[12px] font-semibold text-[#52525b]">Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                className={["px-[16px] py-[8px] rounded-[8px] bg-[#2563eb]", (savingRole ? "opacity-[0.7px]" : '')].filter(Boolean).join(' ')}
                                onPress={handleSaveRole}
                                disabled={savingRole}
                            >
                                {savingRole ? (
                                    <ActivityIndicator size="small" color="#ffffff" />
                                ) : (
                                    <Text className="text-[12px] font-bold text-[#ffffff]">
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
                <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center items-center p-[16px]">
                    <View className="rounded-[20px] p-[20px] w-[92%] max-w-[500px] max-h-[85%] border" style={inlineStyles.adjustModalContent}>
                        {/* Header */}
                        <View className="flex-row justify-between items-start mb-[12px]">
                            <View className="flex-1">
                                <Text className="text-[17px] font-extrabold tracking-[-0.2px]" style={inlineStyles.adjustModalTitle}>Balance Adjustments</Text>
                                <Text className="text-[11.5px] mt-[2px]" style={inlineStyles.adjustModalSub}>
                                    Credit or debit leave for one employee or many (from a file)
                                </Text>
                            </View>
                            <TouchableOpacity
                                className="p-[6px] rounded-[8px]" style={inlineStyles.adjustCloseBtn}
                                onPress={() => setAdjustModalVisible(false)}
                            >
                                <Text className="text-[14px] font-bold" style={inlineStyles.adjustCloseBtnText}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Top Mode Switcher */}
                        <View className="flex-row gap-[8px] p-[4px] rounded-[10px] mb-[12px]" style={inlineStyles.adjustTabRow}>
                            <TouchableOpacity
                                className={["flex-1 py-[8px] items-center rounded-[8px]", ''].filter(Boolean).join(' ')} style={[undefined, (adjustTab === 'single' ? inlineStyles.adjustTabBtnActive : undefined)].filter(Boolean)}
                                onPress={() => setAdjustTab('single')}
                            >
                                <Text className={["text-[12px] font-semibold", (adjustTab === 'single' ? "font-bold" : '')].filter(Boolean).join(' ')} style={[inlineStyles.adjustTabText, (adjustTab === 'single' ? inlineStyles.adjustTabTextActive : undefined)].filter(Boolean)}>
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

                        <ScrollView className="max-h-[460px]" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                            {adjustTab === 'single' ? (
                                <View className="pt-[6px]">
                                    {/* 1. SELECT EMPLOYEE */}
                                    <Text className="text-[11px] font-extrabold mb-[6px] tracking-[0.4px]" style={inlineStyles.fieldLabel}>TARGET EMPLOYEE *</Text>
                                    {selectedAdjustEmployeeObj ? (
                                        <View className="flex-row items-center border rounded-[10px] p-[10px]" style={inlineStyles.selectedEmpCard}>
                                            <View className="w-[34px] h-[34px] rounded-[17px] bg-[#0284c7] items-center justify-center">
                                                <Text className="text-[#ffffff] font-extrabold text-[14px]">
                                                    {(selectedAdjustEmployeeObj.fullName || 'U').charAt(0).toUpperCase()}
                                                </Text>
                                            </View>
                                            <View className="flex-1 ml-[10px]">
                                                <Text className="text-[13px] font-bold" style={inlineStyles.selectedEmpName}>{selectedAdjustEmployeeObj.fullName}</Text>
                                                <Text className="text-[11px]" style={inlineStyles.selectedEmpSub}>
                                                    {selectedAdjustEmployeeObj.email || selectedAdjustEmployeeObj.employeeCode || selectedAdjustEmployeeObj.department}
                                                </Text>
                                            </View>
                                            <TouchableOpacity
                                                className="px-[8px] py-[4px] rounded-[6px] bg-[#e0f2fe]"
                                                onPress={() => {
                                                    setTargetUserId('');
                                                    setShowAdjustEmployeePicker(true);
                                                }}
                                            >
                                                <Text className="text-[#0369a1] text-[11px] font-bold">Change</Text>
                                            </TouchableOpacity>
                                        </View>
                                    ) : (
                                        <View>
                                            <TextInput
                                                className="border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]"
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
                                                <View className="border rounded-[8px] mt-[4px]" style={inlineStyles.pickerDropdown}>
                                                    <ScrollView className="max-h-[150px]" nestedScrollEnabled keyboardShouldPersistTaps="handled">
                                                        {filteredAdjustEmployees.map((emp) => (
                                                            <TouchableOpacity
                                                                key={emp.id}
                                                                className="px-[12px] py-[9px] border-b" style={inlineStyles.pickerItem}
                                                                onPress={() => {
                                                                    setTargetUserId(emp.id);
                                                                    setShowAdjustEmployeePicker(false);
                                                                    setAdjustEmployeeSearch('');
                                                                }}
                                                            >
                                                                <Text className="text-[12.5px] font-bold" style={inlineStyles.pickerItemName}>{emp.fullName}</Text>
                                                                <Text className="text-[11px]" style={inlineStyles.pickerItemSub}>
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
                                    <Text className={["text-[11px] font-extrabold mb-[6px] tracking-[0.4px]", "mt-[12px]"].filter(Boolean).join(' ')} style={[inlineStyles.fieldLabel, undefined].filter(Boolean)}>LEAVE TYPE *</Text>
                                    <TouchableOpacity
                                        className="flex-row items-center justify-between border rounded-[10px] px-[12px] py-[11px] mb-[4px]" style={inlineStyles.dropdownSelectorBtn}
                                        onPress={() => setShowLeaveTypeDropdown(!showLeaveTypeDropdown)}
                                        activeOpacity={0.8}
                                    >
                                        <View className="flex-1 flex-row items-center gap-[8px]">
                                            {selectedAdjustLeaveTypeObj ? (
                                                <>
                                                    <View className="bg-[#e0f2fe] rounded-[6px] px-[6px] py-[2px]">
                                                        <Text className="text-[11px] font-extrabold text-[#0369a1]">{selectedAdjustLeaveTypeObj.code}</Text>
                                                    </View>
                                                    <Text className="text-[13px] font-semibold text-[#09090b] flex-1" numberOfLines={1}>
                                                        {selectedAdjustLeaveTypeObj.name}
                                                    </Text>
                                                </>
                                            ) : (
                                                <Text className="text-[13px] text-[#a1a1aa] flex-1">
                                                    Select leave type available in company...
                                                </Text>
                                            )}
                                        </View>
                                        <Text className="text-[11px] text-[#64748b] ml-[6px]">{showLeaveTypeDropdown ? '▲' : '▼'}</Text>
                                    </TouchableOpacity>

                                    {showLeaveTypeDropdown && (
                                        <View className="bg-[#ffffff] border border-[#cbd5e1] rounded-[10px] mt-[2px] mb-[8px] overflow-hidden">
                                            <ScrollView className="max-h-[180px]" nestedScrollEnabled keyboardShouldPersistTaps="handled">
                                                {leaveTypesList.length === 0 ? (
                                                    <View className="flex-row items-center justify-between px-[12px] py-[10px] border-b border-b-[#f1f5f9]">
                                                        <Text className="text-[12px] text-[#94a3b8]">No leave types configured for this company</Text>
                                                    </View>
                                                ) : (
                                                    leaveTypesList.map((lt) => {
                                                        const isSelected = targetLeaveTypeId === lt.id;
                                                        return (
                                                            <TouchableOpacity
                                                                key={lt.id}
                                                                className={["flex-row items-center justify-between px-[12px] py-[10px] border-b border-b-[#f1f5f9]", (isSelected ? "bg-[#f8fafc]" : '')].filter(Boolean).join(' ')}
                                                                onPress={() => {
                                                                    setTargetLeaveTypeId(lt.id);
                                                                    setShowLeaveTypeDropdown(false);
                                                                }}
                                                            >
                                                                <View className="flex-row items-center gap-[8px] flex-1">
                                                                    <View className={["bg-[#e0f2fe] rounded-[6px] px-[6px] py-[2px]", (isSelected ? "bg-[#09090b]" : '')].filter(Boolean).join(' ')}>
                                                                        <Text className={["text-[11px] font-extrabold text-[#0369a1]", (isSelected ? "text-[#ffffff]" : '')].filter(Boolean).join(' ')}>
                                                                            {lt.code}
                                                                        </Text>
                                                                    </View>
                                                                    <Text className={["text-[13px] text-[#334155] font-medium flex-1", (isSelected ? "font-bold text-[#09090b]" : '')].filter(Boolean).join(' ')}>
                                                                        {lt.name}
                                                                    </Text>
                                                                </View>
                                                                {isSelected && <Text className="text-[#09090b] font-extrabold">✓</Text>}
                                                            </TouchableOpacity>
                                                        );
                                                    })
                                                )}
                                            </ScrollView>
                                        </View>
                                    )}

                                    {/* 3. ACTION (CREDIT VS DEBIT) */}
                                    <Text className={["text-[11px] font-extrabold mb-[6px] tracking-[0.4px]", "mt-[12px]"].filter(Boolean).join(' ')} style={[inlineStyles.fieldLabel, undefined].filter(Boolean)}>ADJUSTMENT ACTION *</Text>
                                    <View className="flex-row gap-[10px] mb-[8px]">
                                        <TouchableOpacity
                                            className={`flex-1 py-[12px] px-[8px] rounded-[10px] items-center justify-center border-[1.5px] ${adjustAction === 'CREDIT'
                                                    ? 'bg-[#09090b] border-[#09090b]'
                                                    : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                                }`}
                                            onPress={() => setAdjustAction('CREDIT')}
                                            activeOpacity={0.8}
                                        >
                                                <Text
                                                    className={`text-[12px] ${adjustAction === 'CREDIT' ? 'text-[#ffffff] font-bold' : 'text-[#52525b] font-semibold'
                                                        }`}
                                                    numberOfLines={1}
                                                >
                                                    ➕ Credit (Add)
                                                </Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            className={`flex-1 py-[12px] px-[8px] rounded-[10px] items-center justify-center border-[1.5px] ${adjustAction === 'DEBIT'
                                                    ? 'bg-[#09090b] border-[#09090b]'
                                                    : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                                }`}
                                            onPress={() => setAdjustAction('DEBIT')}
                                            activeOpacity={0.8}
                                        >
                                                <Text
                                                    className={`text-[12px] ${adjustAction === 'DEBIT' ? 'text-[#ffffff] font-bold' : 'text-[#52525b] font-semibold'
                                                        }`}
                                                    numberOfLines={1}
                                                >
                                                    ➖ Debit (Deduct)
                                                </Text>
                                        </TouchableOpacity>
                                    </View>

                                    {/* 4. NUMBER OF DAYS */}
                                    <Text className={["text-[11px] font-extrabold mb-[6px] tracking-[0.4px]", "mt-[12px]"].filter(Boolean).join(' ')} style={[inlineStyles.fieldLabel, undefined].filter(Boolean)}>NUMBER OF DAYS (COMPLETE DAYS ONLY) *</Text>
                                    <View className="flex-row gap-[10px] items-center">
                                        <TextInput
                                            className={["border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]", "flex-1 mb-[0px]"].filter(Boolean).join(' ')}
                                            placeholder="e.g. 1, 2, 5"
                                            placeholderTextColor="#a1a1aa"
                                            keyboardType="number-pad"
                                            value={adjustmentDays}
                                            onChangeText={(txt) => setAdjustmentDays(txt.replace(/[^0-9]/g, ''))}
                                        />
                                        <View className="flex-row gap-[6px]">
                                            {['1', '2', '3', '5'].map((d) => {
                                                const isSel = adjustmentDays === d;
                                                return (
                                                    <TouchableOpacity
                                                        key={d}
                                                        className={`px-[10px] py-[9px] rounded-[8px] border items-center justify-center min-w-[38px] ${isSel ? 'bg-[#09090b] border-[#09090b]' : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                                            }`}
                                                        onPress={() => setAdjustmentDays(d)}
                                                    >
                                                        <Text className={`text-[12px] font-bold ${isSel ? 'text-[#ffffff]' : 'text-[#09090b]'}`}>+{d}</Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>

                                    {/* 5. LIVE BALANCE CALCULATION PREVIEW */}
                                    {targetUserId && targetLeaveTypeId && (
                                        <View className="bg-[#f8fafc] p-[12px] rounded-[10px] border border-[#e2e8f0] mt-[10px] mb-[6px]">
                                            <View className="flex-row justify-between mb-[4px]">
                                                <Text className="text-[12px] text-[#64748b]">Current Balance:</Text>
                                                <Text className="text-[12px] font-bold text-[#0f172a]">{currentAllocatedBalance} days</Text>
                                            </View>
                                            <View className="flex-row justify-between mb-[4px]">
                                                <Text className="text-[12px] text-[#64748b]">Adjustment:</Text>
                                                <Text className={["text-[12px] font-bold text-[#0f172a]", ''].filter(Boolean).join(' ')} style={[undefined, { color: adjustAction === 'CREDIT' ? '#16a34a' : '#e11d48' }].filter(Boolean)}>
                                                    {adjustAction === 'CREDIT' ? '+' : '-'}{parseInt(adjustmentDays, 10) || 0} days
                                                </Text>
                                            </View>
                                            <View className="h-[1px] bg-[#e2e8f0] my-[6px]" />
                                            <View className="flex-row justify-between">
                                                <Text className={["text-[12px] text-[#64748b]", "font-bold text-[#09090b]"].filter(Boolean).join(' ')}>New Total Quota:</Text>
                                                <Text className={["text-[12px] font-bold text-[#0f172a]", "font-extrabold text-[#09090b]"].filter(Boolean).join(' ')}>
                                                    {projectedAllocatedBalance} days
                                                </Text>
                                            </View>
                                        </View>
                                    )}

                                    {/* 6. REASON / AUDIT TRAIL */}
                                    <Text className={["text-[11px] font-extrabold mb-[6px] tracking-[0.4px]", "mt-[12px]"].filter(Boolean).join(' ')} style={[inlineStyles.fieldLabel, undefined].filter(Boolean)}>REASON FOR ADJUSTMENT *</Text>
                                    <TextInput
                                        className="border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]"
                                        placeholder="e.g. Compensatory off for weekend deployment, correction..."
                                        placeholderTextColor="#a1a1aa"
                                        value={adjustReason}
                                        onChangeText={setAdjustReason}
                                    />
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-[6px] mb-[12px]">
                                        {['Compensatory Off Grant', 'Policy Adjustment', 'Lapse Correction', 'Disciplinary Debit'].map((tag) => {
                                            const isSel = adjustReason === tag;
                                            return (
                                                <TouchableOpacity
                                                    key={tag}
                                                    className={`px-[10px] py-[5px] rounded-[6px] border ${isSel ? 'bg-[#09090b] border-[#09090b]' : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                                        }`}
                                                    onPress={() => setAdjustReason(tag)}
                                                >
                                                    <Text className={`text-[11px] font-semibold ${isSel ? 'text-[#ffffff]' : 'text-[#52525b]'}`}>{tag}</Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>

                                    {/* SUBMIT BUTTON */}
                                    <TouchableOpacity
                                        className={["bg-[#09090b] py-[14px] px-[16px] rounded-[10px] items-center justify-center mt-[10px] mb-[12px]", (adjusting ? "opacity-[0.7px]" : '')].filter(Boolean).join(' ')}
                                        onPress={handleAdjustBalance}
                                        disabled={adjusting}
                                        activeOpacity={0.8}
                                    >
                                        {adjusting ? (
                                            <ActivityIndicator size="small" color="#ffffff" />
                                        ) : (
                                            <Text className="text-[#ffffff] text-[14px] font-bold">
                                                {adjustAction === 'CREDIT' ? '➕ Apply Credit Adjustment' : '➖ Apply Debit Adjustment'}
                                            </Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            )
                                :
                                (
                                    <View className="pt-[6px]">
                                        {/* FILE PICKER ACTIONS */}
                                        <View className="flex-row gap-[8px] mb-[10px]">
                                            <TouchableOpacity
                                                className="flex-1 bg-[#0284c7] py-[9px] rounded-[8px] items-center"
                                                onPress={handlePickCsvFile}
                                                activeOpacity={0.8}
                                            >
                                                <Text className="text-[#ffffff] text-[12px] font-bold">📂 Pick CSV File</Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                className="flex-1 bg-[#f4f4f5] border border-[#d4d4d8] py-[9px] rounded-[8px] items-center"
                                                onPress={handleLoadSampleTemplate}
                                                activeOpacity={0.8}
                                            >
                                                <Text className="text-[#27272a] text-[12px] font-bold">📋 Load Sample CSV</Text>
                                            </TouchableOpacity>

                                            {bulkCsvText.length > 0 && (
                                                <TouchableOpacity
                                                    className="px-[10px] py-[9px] rounded-[8px] bg-[#fee2e2] items-center"
                                                    onPress={() => {
                                                        setBulkCsvText('');
                                                        setBulkFile(null);
                                                        setBulkResult(null);
                                                    }}
                                                >
                                                    <Text className="text-[#b91c1c] text-[12px] font-bold">✕ Clear</Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>

                                        {bulkFile && (
                                            <View className="flex-row items-center bg-[#f0fdf4] border border-[#bbf7d0] p-[10px] rounded-[8px] mb-[10px]">
                                                <Text className="text-[18px]">📄</Text>
                                                <View className="flex-1 ml-[8px]">
                                                    <Text className="text-[12px] font-bold text-[#166534]" numberOfLines={1}>{bulkFile.name}</Text>
                                                    <Text className="text-[10px] text-[#15803d]">{bulkFile.size ? `${Math.round(bulkFile.size / 1024)} KB` : 'CSV File'}</Text>
                                                </View>
                                                <TouchableOpacity onPress={() => setBulkFile(null)}>
                                                    <Text className="text-[#ef4444] font-bold">Remove</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}

                                        {/* CSV CONTENT TEXT AREA */}
                                        <Text className={["text-[11px] font-extrabold mb-[6px] tracking-[0.4px]", "mt-[12px]"].filter(Boolean).join(' ')} style={[inlineStyles.fieldLabel, undefined].filter(Boolean)}>
                                            CSV ROWS (employee, leave_type, action, days, reason)
                                        </Text>
                                        <TextInput
                                            className="border rounded-[10px] p-[10px] text-[12px] min-h-[85px] mb-[8px]" style={inlineStyles.csvTextArea}
                                            placeholder={`employee,leave_type,action,days,reason\nemp.01@feathrtech.com,CL,CREDIT,2.0,Weekend deployment\nemp.02@feathrtech.com,SL,DEBIT,1.0,Policy correction`}
                                            placeholderTextColor="#a1a1aa"
                                            multiline
                                            numberOfLines={6}
                                            value={bulkCsvText}
                                            onChangeText={setBulkCsvText}
                                        />

                                        {/* LIVE PREVIEW OF PARSED ROWS */}
                                        {parsedCsvPreview.length > 0 && (
                                            <View className="bg-[#fafafa] border border-[#e4e4e7] rounded-[10px] p-[10px] mb-[10px]">
                                                <Text className="text-[11px] font-bold text-[#71717a] mb-[6px]">
                                                    📋 Parsed Rows Preview ({parsedCsvPreview.length} items):
                                                </Text>
                                                {parsedCsvPreview.map((item) => (
                                                    <View key={item.id} className="flex-row items-center py-[4px] border-b border-[#f4f4f5]">
                                                        <View className="flex-1">
                                                            <Text className="text-[11px] font-bold text-[#18181b]">{item.employee}</Text>
                                                            <Text className="text-[10px] text-[#71717a]" numberOfLines={1}>
                                                                {item.reason}
                                                            </Text>
                                                        </View>
                                                        <View className={["px-[6px] py-[2px] rounded-[4px]", (item.action === 'DEBIT' ? "bg-[#fee2e2]" : "bg-[#dcfce7]")].filter(Boolean).join(' ')}>
                                                            <Text className={["text-[10px] font-extrabold", (item.action === 'DEBIT' ? "text-[#b91c1c]" : "text-[#15803d]")].filter(Boolean).join(' ')}>
                                                                {item.action === 'DEBIT' ? '-' : '+'}{item.days}d {item.leaveType}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                ))}
                                            </View>
                                        )}

                                        {/* DEFAULT REASON FALLBACK */}
                                        <Text className={["text-[11px] font-extrabold mb-[6px] tracking-[0.4px]", "mt-[12px]"].filter(Boolean).join(' ')} style={[inlineStyles.fieldLabel, undefined].filter(Boolean)}>FALLBACK REASON (OPTIONAL)</Text>
                                        <TextInput
                                            className="border border-[#e4e4e7] rounded-[8px] px-[10px] py-[7px] text-[13px] text-[#09090b] bg-[#fafafa]"
                                            placeholder="e.g. Q4 Company-wide leave balance reconciliation"
                                            placeholderTextColor="#a1a1aa"
                                            value={bulkDefaultReason}
                                            onChangeText={setBulkDefaultReason}
                                        />

                                        {/* EXECUTION RESULTS */}
                                        {bulkResult && (
                                            <View className="bg-[#f8fafc] border border-[#cbd5e1] rounded-[10px] p-[12px] mb-[12px]">
                                                <Text className="text-[12px] font-bold text-[#1e293b] mb-[6px]">{bulkResult.message}</Text>
                                                <View className="flex-row gap-[8px]">
                                                    <View className="bg-[#dcfce7] px-[8px] py-[3px] rounded-[6px]">
                                                        <Text className="text-[#166534] text-[11px] font-bold">✅ {bulkResult.successCount} Succeeded</Text>
                                                    </View>
                                                    {bulkResult.errorCount > 0 && (
                                                        <View className="bg-[#fee2e2] px-[8px] py-[3px] rounded-[6px]">
                                                            <Text className="text-[#b91c1c] text-[11px] font-bold">❌ {bulkResult.errorCount} Failed</Text>
                                                        </View>
                                                    )}
                                                </View>
                                                {Array.isArray(bulkResult.errors) && bulkResult.errors.length > 0 && (
                                                    <View className="mt-[8px]">
                                                        {bulkResult.errors.map((e: any, idx: number) => (
                                                            <Text key={idx} className="text-[11px] text-[#dc2626] mt-[2px]">
                                                                • Row {e.row}: {e.employee} - {e.error}
                                                            </Text>
                                                        ))}
                                                    </View>
                                                )}
                                            </View>
                                        )}

                                        {/* EXECUTE BULK ADJUSTMENT BUTTON */}
                                        <TouchableOpacity
                                            className={["bg-[#09090b] py-[14px] px-[16px] rounded-[10px] items-center justify-center mt-[10px] mb-[12px]", (bulkProcessing ? "opacity-[0.7px]" : '')].filter(Boolean).join(' ')}
                                            onPress={handleBulkAdjust}
                                            disabled={bulkProcessing}
                                            activeOpacity={0.8}
                                        >
                                            {bulkProcessing ? (
                                                <ActivityIndicator size="small" color="#ffffff" />
                                            ) : (
                                                <Text className="text-[#ffffff] text-[14px] font-bold">🚀 Execute Bulk Balance Adjustments</Text>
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

const inlineStyles: Record<string, any> = {
    "safeArea": { backgroundColor: colors.background },
    "header": { backgroundColor: colors.surface, borderColor: colors.border },
    "topTabBtnActive": { shadowColor: '#000', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 1 }, shadowRadius: 2, elevation: 1 },
    "card": { backgroundColor: colors.surface, borderColor: colors.border },
    "modalBox": { backgroundColor: colors.surface },
    "empEmailPillValue": { fontFamily: 'monospace' },
    "modalIdPillValue": { fontFamily: 'monospace' },
    "adjustModalContent": { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 8 },
    "adjustModalTitle": { color: colors.textPrimary },
    "adjustModalSub": { color: colors.textMuted },
    "adjustCloseBtn": { backgroundColor: colors.surfaceSubtle },
    "adjustCloseBtnText": { color: colors.textSecondary },
    "adjustTabRow": { backgroundColor: colors.surfaceSubtle },
    "adjustTabBtnActive": { backgroundColor: colors.primary, shadowColor: '#000', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 1 }, shadowRadius: 2, elevation: 1 },
    "adjustTabText": { color: colors.textSecondary },
    "adjustTabTextActive": { color: colors.primaryText },
    "fieldLabel": { color: colors.textSecondary },
    "selectedEmpCard": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "selectedEmpName": { color: colors.textPrimary },
    "selectedEmpSub": { color: colors.textMuted },
    "pickerDropdown": { backgroundColor: colors.surface, borderColor: colors.border, elevation: 3 },
    "pickerItem": { borderColor: colors.borderSubtle },
    "pickerItemName": { color: colors.textPrimary },
    "pickerItemSub": { color: colors.textMuted },
    "leaveTypeChip": { borderColor: colors.border, backgroundColor: colors.surfaceSubtle },
    "leaveTypeChipText": { color: colors.textSecondary },
    "dropdownSelectorBtn": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "actionToggleBtn": { borderColor: colors.border, backgroundColor: colors.surfaceSubtle },
    "actionToggleText": { color: colors.textSecondary },
    "csvTextArea": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary, textAlignVertical: 'top' }
};

