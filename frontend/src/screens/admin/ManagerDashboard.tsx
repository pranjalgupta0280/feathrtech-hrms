import React, { useState, useEffect } from 'react';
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
    Modal,
    Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import DatePickerField from '../../components/DatePickerField';

export default function ManagerDashboard({ navigation }: { navigation: any }) {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<'inbox' | 'approved' | 'calendar' | 'apply'>('inbox');

    // Data
    const [inbox, setInbox] = useState<any[]>([]);
    const [teamRequests, setTeamRequests] = useState<any[]>([]);
    const [teamCalendar, setTeamCalendar] = useState<any[]>([]);
    const [leaveTypes, setLeaveTypes] = useState<any[]>([]);

    // Bulk Selection State
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [bulkApproving, setBulkApproving] = useState(false);

    // Return Modal
    const [returnModalVisible, setReturnModalVisible] = useState(false);
    const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
    const [returnComments, setReturnComments] = useState('');

    // Apply Form State (Manager's own leaves)
    const [selectedTypeId, setSelectedTypeId] = useState('');
    const [isLeaveTypeDropdownOpen, setIsLeaveTypeDropdownOpen] = useState(false);
    const [startDate, setStartDate] = useState('2026-11-05');
    const [endDate, setEndDate] = useState('2026-11-06');
    const [totalDays, setTotalDays] = useState('2');
    const [reason, setReason] = useState('');
    const [isUnpaid, setIsUnpaid] = useState(false);

    useEffect(() => {
        loadUser();
        fetchData();
    }, []);

    const loadUser = async () => {
        const u = await AsyncStorage.getItem('user');
        if (u) setUser(JSON.parse(u));
    };

    const fetchData = async () => {
        setLoading(true);
        try {
            const [inboxRes, calRes, typesRes, teamRes] = await Promise.all([
                apiClient.get('/leaves/manager/inbox').catch(() => ({ data: [] })),
                apiClient.get('/calendar/team-leave-calendar?startDate=2026-11-01&endDate=2026-11-30').catch(() => ({ data: [] })),
                apiClient.get('/leaves/types').catch(() => ({ data: [] })),
                apiClient.get('/leaves/team-requests').catch(() => ({ data: [] })),
            ]);
            setInbox(Array.isArray(inboxRes.data) ? inboxRes.data : []);
            setTeamCalendar(Array.isArray(calRes.data) ? calRes.data : []);
            setTeamRequests(Array.isArray(teamRes.data) ? teamRes.data : []);
            const types = Array.isArray(typesRes.data) ? typesRes.data : [];
            setLeaveTypes(types);
            if (types.length > 0 && !selectedTypeId) setSelectedTypeId(types[0].id);
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to fetch manager data');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const approvedLeaves = React.useMemo(() => {
        return teamRequests.filter((r) => r.status === 'Approved');
    }, [teamRequests]);

    const handleManagerReview = async (id: string, action: 'Approved' | 'Rejected') => {
        try {
            setLoading(true);
            const res = await apiClient.post(`/leaves/${id}/manager-review`, { action });
            Alert.alert('Success', res.data?.message || `Request ${action.toLowerCase()}`);
            fetchData();
        } catch (err: any) {
            Alert.alert('Action Failed', err.response?.data?.message || 'Error updating request');
            setLoading(false);
        }
    };

    // Bulk Multi-Select Handlers
    const isSelectionMode = selectedIds.length > 0;
    const isAllSelected = inbox.length > 0 && selectedIds.length === inbox.length;

    const handleLongPressCard = (id: string) => {
        setSelectedIds((prev) => {
            if (prev.includes(id)) {
                return prev.filter((item) => item !== id);
            } else {
                return [...prev, id];
            }
        });
    };

    const handleToggleSelectCard = (id: string) => {
        setSelectedIds((prev) => {
            if (prev.includes(id)) {
                return prev.filter((item) => item !== id);
            } else {
                return [...prev, id];
            }
        });
    };

    const handleToggleSelectAll = () => {
        if (isAllSelected) {
            setSelectedIds([]);
        } else {
            setSelectedIds(inbox.map((req) => req.id));
        }
    };

    const handleCancelSelection = () => {
        setSelectedIds([]);
    };

    const handleTabChange = (tab: 'inbox' | 'approved' | 'calendar' | 'apply') => {
        if (tab !== 'inbox' && selectedIds.length > 0) {
            setSelectedIds([]);
        }
        setActiveTab(tab);
    };

    const handleBulkApprove = async () => {
        if (selectedIds.length === 0) return;

        Alert.alert(
            'Approve All Selected',
            `Are you sure you want to approve all ${selectedIds.length} selected leave request(s)?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: `Approve (${selectedIds.length})`,
                    onPress: async () => {
                        try {
                            setBulkApproving(true);
                            try {
                                const res = await apiClient.post('/leaves/manager-bulk-review', {
                                    requestIds: selectedIds,
                                    action: 'Approved',
                                });
                                Alert.alert('Success', res.data?.message || `${selectedIds.length} leave requests approved`);
                            } catch {
                                // Fallback to parallel requests
                                const promises = selectedIds.map((id) =>
                                    apiClient.post(`/leaves/${id}/manager-review`, { action: 'Approved' })
                                );
                                await Promise.all(promises);
                                Alert.alert('Success', `${selectedIds.length} leave request(s) approved successfully`);
                            }
                            setSelectedIds([]);
                            fetchData();
                        } catch (err: any) {
                            Alert.alert('Action Failed', err.response?.data?.message || 'Error approving some requests');
                            fetchData();
                        } finally {
                            setBulkApproving(false);
                        }
                    },
                },
            ]
        );
    };

    const handleReturnSubmit = async () => {
        if (!returnComments.trim() || !selectedReqId) {
            Alert.alert('Comment Required', 'Please provide a comment explaining why the request is returned');
            return;
        }

        try {
            setLoading(true);
            const res = await apiClient.post(`/leaves/${selectedReqId}/return`, {
                comments: returnComments,
            });
            Alert.alert('Returned', res.data?.message || 'Request returned to employee');
            setReturnModalVisible(false);
            setReturnComments('');
            fetchData();
        } catch (err: any) {
            Alert.alert('Failed', err.response?.data?.message || 'Server error');
            setLoading(false);
        }
    };

    const handleApply = async () => {
        if (!selectedTypeId || !reason.trim()) {
            Alert.alert('Missing Field', 'Please select a leave type and provide a reason');
            return;
        }

        try {
            setLoading(true);
            const res = await apiClient.post('/leaves/apply', {
                leaveTypeId: selectedTypeId,
                startDate,
                endDate,
                totalDays: parseFloat(totalDays) || 1,
                sessionType: 'Full Day',
                reason,
                isUnpaid,
            });
            Alert.alert('Success', res.data?.message || 'Leave applied successfully');
            setReason('');
            fetchData();
        } catch (err: any) {
            Alert.alert('Apply Failed', err.response?.data?.message || 'Server error');
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        await AsyncStorage.multiRemove(['token', 'user']);
        navigation.replace('Login');
    };

    const selectedType = leaveTypes.find((t) => t.id === selectedTypeId) || leaveTypes[0];

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* CLEAN UNCLUTTERED HEADER */}
            <View style={styles.header}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {navigation?.canGoBack() && (
                        <TouchableOpacity
                            style={styles.backBtn}
                            onPress={() => navigation.goBack()}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.backBtnText}>‹</Text>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text style={[styles.roleTag, isSelectionMode && { color: '#0284c7' }]}>
                            {isSelectionMode ? 'MULTI-SELECT MODE' : 'REPORTING MANAGER'}
                        </Text>
                        <Text style={styles.userName}>
                            {isSelectionMode ? `${selectedIds.length} Selected` : user?.fullName || 'Manager'}
                        </Text>
                        <Text style={styles.deptText}>
                            {isSelectionMode ? 'Tap cards to toggle • Approve all with one click' : `${user?.department || 'Operations'} • Team Approver`}
                        </Text>
                    </View>
                </View>
                {isSelectionMode ? (
                    <TouchableOpacity style={styles.exitSelectBtn} onPress={handleCancelSelection} activeOpacity={0.7}>
                        <Text style={styles.exitSelectText}>Clear</Text>
                    </TouchableOpacity>
                ) : (
                    <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
                        <Text style={styles.logoutText}>Sign Out</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* DISTINCT WORKSPACE NAVIGATION HUB / BULK APPROVE NAVBAR */}
            <View style={styles.hubContainer}>
                {isSelectionMode ? (
                    <View style={styles.bulkNavbarCard}>
                        <View style={styles.bulkNavbarHeader}>
                            <TouchableOpacity
                                style={styles.bulkSelectAllBtn}
                                onPress={handleToggleSelectAll}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.bulkCheckbox, isAllSelected && styles.bulkCheckboxActive]}>
                                    {isAllSelected && <Text style={styles.bulkCheckboxCheck}>✓</Text>}
                                </View>
                                <Text style={styles.bulkSelectAllText}>
                                    {isAllSelected ? 'Deselect All' : 'Select All'} ({selectedIds.length}/{inbox.length})
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.bulkCancelBtn}
                                onPress={handleCancelSelection}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.bulkCancelText}>✕ Cancel</Text>
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            style={[
                                styles.bulkApproveMainBtn,
                                (selectedIds.length === 0 || bulkApproving) && styles.bulkApproveMainBtnDisabled,
                            ]}
                            onPress={handleBulkApprove}
                            disabled={selectedIds.length === 0 || bulkApproving}
                            activeOpacity={0.8}
                        >
                            {bulkApproving ? (
                                <ActivityIndicator size="small" color="#ffffff" />
                            ) : (
                                <View style={styles.bulkApproveBtnContent}>
                                    <Text style={styles.bulkApproveBtnCheckIcon}>✓</Text>
                                    <Text style={styles.bulkApproveMainBtnText}>
                                        Approve All ({selectedIds.length})
                                    </Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.navRow}>
                        <TouchableOpacity
                            style={styles.navCard}
                            onPress={() => navigation.navigate('KanbanBoard')}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.navIcon}>📋</Text>
                            <Text style={styles.navTitle}>Kanban</Text>
                            <Text style={styles.navSub}>Task Engine</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.navCard}
                            onPress={() => navigation.navigate('TeamLeaveCalendar')}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.navIcon}>👥</Text>
                            <Text style={styles.navTitle}>Team</Text>
                            <Text style={styles.navSub}>Leave Calendar</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.navCard}
                            onPress={() => navigation.navigate('CompanyCalendar')}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.navIcon}>🏛️</Text>
                            <Text style={styles.navTitle}>Offs</Text>
                            <Text style={styles.navSub}>Holidays</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            {/* Segmented Tab Bar */}
            <View style={styles.tabBar}>
                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'inbox' && styles.tabItemActive]}
                    onPress={() => handleTabChange('inbox')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'inbox' && styles.tabTextActive]}>
                        Approvals ({inbox.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'approved' && styles.tabItemActive]}
                    onPress={() => handleTabChange('approved')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'approved' && styles.tabTextActive]}>
                        Approved ({approvedLeaves.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'calendar' && styles.tabItemActive]}
                    onPress={() => handleTabChange('calendar')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'calendar' && styles.tabTextActive]}>
                        Schedule ({teamCalendar.length})
                    </Text>
                </TouchableOpacity>
                {/* <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'apply' && styles.tabItemActive]}
                    onPress={() => handleTabChange('apply')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'apply' && styles.tabTextActive]}>
                        Apply Leave
                    </Text>
                </TouchableOpacity> */}
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => { setRefreshing(true); fetchData(); }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#09090b" style={{ marginVertical: 20 }} />
                ) : null}

                {/* TAB 1: PENDING INBOX */}
                {activeTab === 'inbox' && (
                    <View>
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionTitle}>Direct Report Leave Requests</Text>
                            {inbox.length > 0 && (
                                <TouchableOpacity
                                    style={styles.multiSelectToggleBtn}
                                    onPress={() => {
                                        if (isSelectionMode) {
                                            handleCancelSelection();
                                        } else {
                                            handleLongPressCard(inbox[0].id);
                                        }
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <Text style={styles.multiSelectToggleBtnText}>
                                        {isSelectionMode ? 'Cancel Select' : '🔘 Select Pending'}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>
                        {inbox.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyText}>All caught up! No pending leave requests.</Text>
                            </View>
                        ) : (
                            inbox.map((req) => {
                                const isSelected = selectedIds.includes(req.id);
                                return (
                                    <TouchableOpacity
                                        key={req.id}
                                        style={[
                                            styles.card,
                                            isSelectionMode && styles.cardSelectable,
                                            isSelected && styles.cardSelected,
                                        ]}
                                        activeOpacity={0.8}
                                        onPress={() => {
                                            if (isSelectionMode) {
                                                handleToggleSelectCard(req.id);
                                            } else {
                                                navigation.navigate('LeaveDetail', { leave: req, user });
                                            }
                                        }}
                                        onLongPress={() => handleLongPressCard(req.id)}
                                        delayLongPress={220}
                                    >
                                        <View style={styles.cardTop}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                                {isSelectionMode && (
                                                    <View style={[styles.cardCheckbox, isSelected && styles.cardCheckboxChecked]}>
                                                        {isSelected && <Text style={styles.cardCheckboxCheck}>✓</Text>}
                                                    </View>
                                                )}
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.empName}>{req.user?.fullName || 'Employee'}</Text>
                                                    <Text style={styles.empMeta}>
                                                        {req.user?.designation} • {req.user?.department}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={[styles.statusBadge, isSelected && styles.statusBadgeSelected]}>
                                                <Text style={[styles.statusBadgeText, isSelected && styles.statusBadgeTextSelected]}>
                                                    {isSelected ? 'SELECTED' : req.status}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={[styles.detailBox, isSelected && styles.detailBoxSelected]}>
                                            <Text style={styles.detailType}>
                                                {req.leaveType?.name || req.leaveTypeName} ({req.sessionType})
                                            </Text>
                                            <Text style={styles.detailDates}>
                                                {req.startDate} to {req.endDate} • {req.totalDays} day(s)
                                            </Text>
                                            <Text style={styles.detailReason}>"{req.reason}"</Text>
                                        </View>

                                        {isSelectionMode ? (
                                            <View style={styles.selectionFooterRow}>
                                                <Text style={[styles.selectionFooterText, isSelected && styles.selectionFooterTextSelected]}>
                                                    {isSelected ? '✓ Marked for bulk approval' : '○ Tap to select for bulk approval'}
                                                </Text>
                                            </View>
                                        ) : (
                                            <View style={styles.actionRow}>
                                                <TouchableOpacity
                                                    style={[styles.actionBtn, styles.rejectBtn]}
                                                    onPress={() => handleManagerReview(req.id, 'Rejected')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={styles.rejectBtnText}>Reject</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.actionBtn, styles.returnBtn]}
                                                    onPress={() => {
                                                        setSelectedReqId(req.id);
                                                        setReturnModalVisible(true);
                                                    }}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={styles.returnBtnText}>Return</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.actionBtn, styles.approveBtn]}
                                                    onPress={() => handleManagerReview(req.id, 'Approved')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={styles.approveBtnText}>Approve</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </View>
                )}

                {/* TAB: APPROVED TEAM LEAVES */}
                {activeTab === 'approved' && (
                    <View>
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionTitle}>Approved Team Leaves ({approvedLeaves.length})</Text>
                        </View>
                        {approvedLeaves.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyText}>No approved leaves found for your direct reports.</Text>
                            </View>
                        ) : (
                            approvedLeaves.map((req) => (
                                <TouchableOpacity
                                    key={req.id}
                                    style={styles.card}
                                    activeOpacity={0.8}
                                    onPress={() => navigation.navigate('LeaveDetail', { leave: req, user })}
                                >
                                    <View style={styles.cardTop}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.empName}>{req.user?.fullName || 'Employee'}</Text>
                                            <Text style={styles.empMeta}>
                                                {req.user?.designation || 'Staff'} • {req.user?.department || 'General'}
                                            </Text>
                                        </View>
                                        <View style={[styles.statusBadge, { backgroundColor: '#dcfce7', borderColor: '#86efac' }]}>
                                            <Text style={[styles.statusBadgeText, { color: '#166534' }]}>
                                                ✓ Approved
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.detailBox}>
                                        <Text style={styles.detailType}>
                                            {req.leaveType?.name || req.leaveTypeName || 'Leave Request'} ({req.sessionType || 'Full Day'})
                                        </Text>
                                        <Text style={styles.detailDates}>
                                            {req.startDate} to {req.endDate} • {req.totalDays} day(s)
                                        </Text>
                                        {req.reason ? <Text style={styles.detailReason}>"{req.reason}"</Text> : null}
                                    </View>

                                    <View style={{ paddingTop: 8, marginTop: 4, borderTopWidth: 1, borderColor: '#f1f5f9' }}>
                                        <Text style={{ fontSize: 11, color: '#64748b' }}>
                                            Level {req.currentApprovalLevel || 1} of {req.totalApprovalLevels || 1} • Tap to view approval trail →
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 2: TEAM CALENDAR */}
                {activeTab === 'calendar' && (
                    <View>
                        <Text style={styles.sectionTitle}>Team Leave Schedule</Text>
                        {teamCalendar.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyText}>No upcoming approved team leaves.</Text>
                            </View>
                        ) : (
                            teamCalendar.map((item) => (
                                <View key={item.id} style={styles.calCard}>
                                    <View style={styles.calDateCol}>
                                        <Text style={styles.calDateText}>{item.startDate.split('-')[2] || '01'}</Text>
                                        <Text style={styles.calMonthText}>DAY</Text>
                                    </View>
                                    <View style={styles.calInfoCol}>
                                        <Text style={styles.calName}>{item.employeeName}</Text>
                                        <Text style={styles.calMeta}>
                                            {item.department} • {item.leaveTypeName}
                                        </Text>
                                        <Text style={styles.calDuration}>
                                            {item.startDate} to {item.endDate}
                                        </Text>
                                    </View>
                                </View>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 3: APPLY LEAVE FOR SELF */}
                {activeTab === 'apply' && (
                    <View style={styles.formCard}>
                        <Text style={styles.sectionTitle}>Apply for Personal Leave</Text>

                        {/* Type selector Dropdown */}
                        <Text style={styles.fieldLabel}>LEAVE TYPE *</Text>
                        <View style={styles.dropdownContainer}>
                            <TouchableOpacity
                                style={[styles.dropdownTrigger, isLeaveTypeDropdownOpen && styles.dropdownTriggerActive]}
                                onPress={() => setIsLeaveTypeDropdownOpen(!isLeaveTypeDropdownOpen)}
                                activeOpacity={0.8}
                            >
                                <View style={styles.dropdownLeft}>
                                    <Text style={styles.dropdownSelectedText}>
                                        {selectedType ? `${selectedType.name} (${selectedType.code})` : 'Select Leave Type...'}
                                    </Text>
                                    {selectedType && (
                                        <Text style={styles.dropdownSubtext}>
                                            {selectedType.isPaid !== false ? 'Paid Leave' : 'Unpaid'} · Quota: {selectedType.daysPerYear || selectedType.annualQuota || 12} days/yr
                                        </Text>
                                    )}
                                </View>
                                <Text style={styles.dropdownChevron}>{isLeaveTypeDropdownOpen ? '▲' : '▼'}</Text>
                            </TouchableOpacity>

                            {isLeaveTypeDropdownOpen && (
                                <View style={styles.dropdownMenu}>
                                    {leaveTypes.map((lt, idx) => {
                                        const isSelected = selectedTypeId === lt.id;
                                        return (
                                            <TouchableOpacity
                                                key={lt.id || idx}
                                                style={[
                                                    styles.dropdownItem,
                                                    isSelected && styles.dropdownItemActive,
                                                    idx > 0 && styles.dropdownItemBorder,
                                                ]}
                                                onPress={() => {
                                                    setSelectedTypeId(lt.id);
                                                    setIsLeaveTypeDropdownOpen(false);
                                                }}
                                                activeOpacity={0.7}
                                            >
                                                <View style={{ flex: 1 }}>
                                                    <Text style={[styles.dropdownItemTitle, isSelected && styles.dropdownItemTitleActive]}>
                                                        {lt.name} ({lt.code})
                                                    </Text>
                                                    <Text style={styles.dropdownItemDescription}>
                                                        {lt.isPaid !== false ? 'Paid' : 'Unpaid'} · {lt.description || `Annual quota: ${lt.daysPerYear || lt.annualQuota || 12} days`}
                                                    </Text>
                                                </View>
                                                {isSelected && (
                                                    <Text style={styles.dropdownItemCheck}>✓</Text>
                                                )}
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            )}
                        </View>

                        <View style={styles.row}>
                            <View style={styles.flex1}>
                                <DatePickerField
                                    label="FROM DATE"
                                    value={startDate}
                                    onChange={setStartDate}
                                    required={true}
                                />
                            </View>
                            <View style={styles.flex1}>
                                <DatePickerField
                                    label="TO DATE"
                                    value={endDate}
                                    onChange={setEndDate}
                                    minDate={startDate}
                                    required={true}
                                />
                            </View>
                            <View style={{ width: 75 }}>
                                <Text style={styles.fieldLabel}>DAYS</Text>
                                <TextInput
                                    style={styles.input}
                                    value={totalDays}
                                    onChangeText={setTotalDays}
                                    keyboardType="numeric"
                                    placeholderTextColor="#a1a1aa"
                                />
                            </View>
                        </View>

                        <Text style={styles.fieldLabel}>REASON / NOTES</Text>
                        <TextInput
                            style={[styles.input, { height: 60 }]}
                            value={reason}
                            onChangeText={setReason}
                            placeholder="Reason for taking leave..."
                            placeholderTextColor="#a1a1aa"
                            multiline
                        />

                        <View style={styles.switchRow}>
                            <Text style={styles.switchLabel}>Mark as Unpaid Leave</Text>
                            <Switch
                                value={isUnpaid}
                                onValueChange={setIsUnpaid}
                                trackColor={{ false: '#e4e4e7', true: '#09090b' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        <TouchableOpacity
                            style={styles.submitBtn}
                            onPress={handleApply}
                            disabled={loading}
                            activeOpacity={0.8}
                        >
                            {loading ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : (
                                <Text style={styles.submitBtnText}>Submit Manager Application</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>

            {/* RETURN WITH COMMENTS MODAL */}
            <Modal visible={returnModalVisible} animationType="fade" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Return Request for Clarification</Text>
                        <Text style={styles.fieldLabel}>Manager Comments / Queries *</Text>
                        <TextInput
                            style={[styles.modalInput, { height: 80 }]}
                            placeholder="Explain why this request is returned or what documents/clarification are needed..."
                            placeholderTextColor="#a1a1aa"
                            value={returnComments}
                            onChangeText={setReturnComments}
                            multiline
                        />
                        <View style={styles.modalBtnRow}>
                            <TouchableOpacity
                                style={[styles.modalBtn, { backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.border }]}
                                onPress={() => {
                                    setReturnModalVisible(false);
                                    setReturnComments('');
                                }}
                            >
                                <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 13 }}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                                onPress={handleReturnSubmit}
                            >
                                <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13 }}>Send Back</Text>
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
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 16,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    roleTag: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textSecondary,
        letterSpacing: 0.8,
    },
    userName: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
        marginTop: 2,
    },
    deptText: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 1,
    },
    logoutBtn: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    logoutText: {
        color: colors.textPrimary,
        fontSize: 12,
        fontWeight: '600',
    },
    hubContainer: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 8,
        backgroundColor: colors.surface,
    },
    navRow: {
        flexDirection: 'row',
        gap: 12,
    },
    navCard: {
        flex: 1,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
    },
    navIcon: {
        fontSize: 22,
        marginBottom: 6,
    },
    navTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    navSub: {
        fontSize: 10,
        color: colors.textMuted,
        marginTop: 2,
    },
    tabBar: {
        flexDirection: 'row',
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 12,
    },
    tabItem: {
        flex: 1,
        paddingVertical: 14,
        alignItems: 'center',
    },
    tabItemActive: {
        borderBottomWidth: 2,
        borderColor: colors.primary,
    },
    tabText: {
        fontSize: 13,
        color: colors.textMuted,
        fontWeight: '600',
    },
    tabTextActive: {
        color: colors.textPrimary,
        fontWeight: '800',
    },
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: colors.textPrimary,
        marginBottom: 12,
        letterSpacing: -0.2,
    },
    emptyCard: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 14,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    emptyText: {
        color: colors.textMuted,
        fontSize: 13,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    empName: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    empMeta: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 2,
    },
    statusBadge: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    statusBadgeText: {
        color: colors.textPrimary,
        fontSize: 11,
        fontWeight: '700',
    },
    detailBox: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 10,
        padding: 12,
        marginVertical: 12,
        borderWidth: 1,
        borderColor: colors.borderSubtle,
    },
    detailType: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    detailDates: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
    },
    detailReason: {
        fontSize: 12,
        color: colors.textMuted,
        fontStyle: 'italic',
        marginTop: 6,
    },
    actionRow: {
        flexDirection: 'row',
        gap: 10,
    },
    actionBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
    },
    rejectBtn: {
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fca5a5',
    },
    rejectBtnText: {
        color: '#991b1b',
        fontSize: 12,
        fontWeight: '700',
    },
    returnBtn: {
        backgroundColor: '#fffbeb',
        borderWidth: 1,
        borderColor: '#fcd34d',
    },
    returnBtnText: {
        color: '#92400e',
        fontSize: 12,
        fontWeight: '700',
    },
    approveBtn: {
        backgroundColor: colors.primary,
    },
    approveBtnText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
    calCard: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        padding: 12,
        marginBottom: 10,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    calDateCol: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 10,
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    calDateText: {
        color: colors.textPrimary,
        fontSize: 16,
        fontWeight: '800',
    },
    calMonthText: {
        color: colors.textMuted,
        fontSize: 9,
        fontWeight: '700',
    },
    calInfoCol: {
        flex: 1,
    },
    calName: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    calMeta: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    calDuration: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 24,
    },
    modalContent: {
        backgroundColor: colors.surface,
        borderRadius: 18,
        padding: 22,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: colors.textPrimary,
        marginBottom: 14,
    },
    modalInput: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 12,
        color: colors.textPrimary,
        fontSize: 13,
        marginBottom: 16,
    },
    modalBtnRow: {
        flexDirection: 'row',
        gap: 10,
    },
    modalBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
    },
    formCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: colors.border,
    },
    fieldLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textSecondary,
        marginBottom: 6,
        marginTop: 10,
        letterSpacing: 0.5,
    },
    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 6,
    },
    chip: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    chipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    chipText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '500',
    },
    chipTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    row: {
        flexDirection: 'row',
        gap: 10,
    },
    flex1: {
        flex: 1,
    },
    input: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: colors.textPrimary,
        fontSize: 13,
    },
    switchRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginVertical: 14,
    },
    switchLabel: {
        fontSize: 13,
        color: colors.textSecondary,
        fontWeight: '500',
    },
    submitBtn: {
        backgroundColor: colors.primary,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 14,
    },
    submitBtnText: {
        color: colors.primaryText,
        fontWeight: '700',
        fontSize: 14,
    },

    // Dropdown styles
    dropdownContainer: {
        marginBottom: 12,
    },
    dropdownTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    dropdownTriggerActive: {
        borderColor: colors.textPrimary,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
    },
    dropdownLeft: {
        flex: 1,
        marginRight: 8,
    },
    dropdownSelectedText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    dropdownSubtext: {
        fontSize: 10.5,
        color: colors.textMuted,
        marginTop: 2,
    },
    dropdownChevron: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '700',
    },
    dropdownMenu: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderTopWidth: 0,
        borderColor: colors.border,
        borderBottomLeftRadius: 10,
        borderBottomRightRadius: 10,
        maxHeight: 200,
        overflow: 'hidden',
    },
    dropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    dropdownItemBorder: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.borderSubtle,
    },
    dropdownItemActive: {
        backgroundColor: colors.surfaceSubtle,
    },
    dropdownItemTitle: {
        fontSize: 12.5,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    dropdownItemTitleActive: {
        fontWeight: '800',
    },
    dropdownItemDescription: {
        fontSize: 10.5,
        color: colors.textMuted,
        marginTop: 2,
    },
    dropdownItemCheck: {
        fontSize: 14,
        fontWeight: '800',
        color: colors.textPrimary,
        marginLeft: 8,
    },
    // Bulk Multi-Select & Approve Styles
    bulkNavbarCard: {
        backgroundColor: '#09090b',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: '#27272a',
    },
    bulkNavbarHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    bulkSelectAllBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    bulkCheckbox: {
        width: 18,
        height: 18,
        borderRadius: 5,
        borderWidth: 1.5,
        borderColor: '#71717a',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'transparent',
    },
    bulkCheckboxActive: {
        backgroundColor: '#0284c7',
        borderColor: '#0284c7',
    },
    bulkCheckboxCheck: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '800',
        lineHeight: 14,
    },
    bulkSelectAllText: {
        color: '#f4f4f5',
        fontSize: 12,
        fontWeight: '700',
    },
    bulkCancelBtn: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 6,
        backgroundColor: '#27272a',
    },
    bulkCancelText: {
        color: '#a1a1aa',
        fontSize: 11,
        fontWeight: '700',
    },
    bulkApproveMainBtn: {
        backgroundColor: '#16a34a',
        paddingVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    bulkApproveMainBtnDisabled: {
        backgroundColor: '#3f3f46',
        opacity: 0.6,
    },
    bulkApproveBtnContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    bulkApproveBtnCheckIcon: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '900',
    },
    bulkApproveMainBtnText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '800',
        letterSpacing: 0.3,
    },
    exitSelectBtn: {
        backgroundColor: '#e0f2fe',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#bae6fd',
    },
    exitSelectText: {
        color: '#0369a1',
        fontSize: 12,
        fontWeight: '700',
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        marginBottom: 12,
    },
    multiSelectToggleBtn: {
        backgroundColor: '#e0f2fe',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#bae6fd',
    },
    multiSelectToggleBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0369a1',
    },
    longPressHint: {
        fontSize: 11,
        color: '#71717a',
        fontWeight: '600',
    },
    cardSelectable: {
        borderWidth: 1.5,
    },
    cardSelected: {
        borderColor: '#0284c7',
        backgroundColor: '#f0f9ff',
    },
    cardCheckbox: {
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: '#94a3b8',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ffffff',
    },
    cardCheckboxChecked: {
        backgroundColor: '#0284c7',
        borderColor: '#0284c7',
    },
    cardCheckboxCheck: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '800',
        lineHeight: 16,
    },
    statusBadgeSelected: {
        backgroundColor: '#0284c7',
    },
    statusBadgeTextSelected: {
        color: '#ffffff',
    },
    detailBoxSelected: {
        backgroundColor: '#e0f2fe',
    },
    selectionFooterRow: {
        paddingTop: 10,
        borderTopWidth: 1,
        borderColor: '#e2e8f0',
        alignItems: 'center',
    },
    selectionFooterText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b',
    },
    selectionFooterTextSelected: {
        color: '#0369a1',
        fontWeight: '700',
    },
    backBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    backBtnText: {
        fontSize: 22,
        fontWeight: '600',
        color: '#0f172a',
        marginTop: -2,
    },
});
