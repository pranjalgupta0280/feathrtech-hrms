import React, { useState, useEffect, useMemo } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

type AdminTab = 'records' | 'approvals' | 'escalations' | 'calendar';

export default function AdminDashboard({ route, navigation }: { route?: any; navigation: any }) {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<AdminTab>(route?.params?.tab || 'records');

    // Data states
    const [allRecords, setAllRecords] = useState<any[]>([]);
    const [hrInbox, setHrInbox] = useState<any[]>([]);
    const [escalatedList, setEscalatedList] = useState<any[]>([]);
    const [calendarLeaves, setCalendarLeaves] = useState<any[]>([]);

    // Bulk Multi-Select State
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [bulkApproving, setBulkApproving] = useState(false);

    // Leave Records Filter & Search
    const [statusFilter, setStatusFilter] = useState<string>('All');
    const [searchQuery, setSearchQuery] = useState<string>('');

    useEffect(() => {
        loadUser();
        fetchData();
    }, []);

    useEffect(() => {
        if (route?.params?.openAdjustModal) {
            navigation.navigate('AdminHub', { initialTab: 'operations', openAdjustModal: true });
        }
    }, [route?.params?.openAdjustModal, navigation]);

    const loadUser = async () => {
        const u = await AsyncStorage.getItem('user');
        if (u) setUser(JSON.parse(u));
    };

    const fetchData = async () => {
        setLoading(true);
        try {
            const [recordsRes, hrRes, escRes, calRes] = await Promise.all([
                apiClient.get('/leaves/all-records').catch(() => ({ data: [] })),
                apiClient.get('/leaves/admin/inbox').catch(() => ({ data: [] })),
                apiClient.get('/leaves/admin/escalations').catch(() => ({ data: [] })),
                apiClient.get('/calendar/team-leave-calendar?startDate=2026-11-01&endDate=2026-11-30').catch(() => ({ data: [] })),
            ]);

            setAllRecords(Array.isArray(recordsRes.data) ? recordsRes.data : []);
            setHrInbox(Array.isArray(hrRes.data) ? hrRes.data : []);
            setEscalatedList(Array.isArray(escRes.data) ? escRes.data : []);
            setCalendarLeaves(Array.isArray(calRes.data) ? calRes.data : []);
        } catch (err: any) {
            Alert.alert('Data Error', err.response?.data?.message || 'Failed to load HR data');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    const handleHrReview = async (id: string, action: 'Approved' | 'Rejected') => {
        try {
            setLoading(true);
            const res = await apiClient.post(`/leaves/${id}/hr-review`, { action });
            Alert.alert('HR Action Complete', res.data?.message || `Request ${action}`);
            fetchData();
        } catch (err: any) {
            Alert.alert('Action Failed', err.response?.data?.message || 'Server error');
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        await AsyncStorage.multiRemove(['token', 'user']);
        navigation.replace('Login');
    };

    // Filtered Leave Records
    const filteredRecords = useMemo(() => {
        return allRecords.filter((rec) => {
            // Status match
            const matchesStatus =
                statusFilter === 'All' ? true : rec.status === statusFilter;

            // Search query match
            const q = searchQuery.toLowerCase().trim();
            const matchesSearch =
                !q ||
                (rec.user?.fullName && rec.user.fullName.toLowerCase().includes(q)) ||
                (rec.user?.department && rec.user.department.toLowerCase().includes(q)) ||
                (rec.user?.employeeCode && rec.user.employeeCode.toLowerCase().includes(q)) ||
                (rec.leaveType?.name && rec.leaveType.name.toLowerCase().includes(q));

            return matchesStatus && matchesSearch;
        });
    }, [allRecords, statusFilter, searchQuery]);

    const portalTitle = useMemo(() => {
        if (user?.role === 'Management') return 'MANAGEMENT PORTAL';
        if (user?.role === 'Super Admin') return 'SUPER ADMIN PORTAL';
        return 'HR & ADMIN PORTAL';
    }, [user]);

    // Bulk Multi-Select Logic for Pending Leaves
    const isPendingStatus = (status: string) => ['Pending', 'Pending HR'].includes(status);
    const isSelectionMode = selectedIds.length > 0;

    const selectableLeaves = useMemo(() => {
        if (activeTab === 'approvals') {
            return hrInbox.filter((r) => isPendingStatus(r.status));
        }
        return filteredRecords.filter((r) => isPendingStatus(r.status));
    }, [activeTab, hrInbox, filteredRecords]);

    const isAllSelected = selectableLeaves.length > 0 && selectedIds.length === selectableLeaves.length;

    const handleLongPressCard = (id: string, status?: string) => {
        if (status && !isPendingStatus(status)) return;
        setSelectedIds((prev) => {
            if (prev.includes(id)) {
                return prev.filter((item) => item !== id);
            } else {
                return [...prev, id];
            }
        });
    };

    const handleToggleSelectCard = (id: string, status?: string) => {
        if (status && !isPendingStatus(status)) return;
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
            setSelectedIds(selectableLeaves.map((req) => req.id));
        }
    };

    const handleCancelSelection = () => {
        setSelectedIds([]);
    };

    const handleTabChange = (tab: AdminTab) => {
        if (selectedIds.length > 0) {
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
                                const res = await apiClient.post('/leaves/hr-bulk-review', {
                                    requestIds: selectedIds,
                                    action: 'Approved',
                                });
                                Alert.alert('Success', res.data?.message || `${selectedIds.length} leave requests approved`);
                            } catch {
                                // Fallback to parallel requests
                                const promises = selectedIds.map((id) =>
                                    apiClient.post(`/leaves/${id}/hr-review`, { action: 'Approved' })
                                );
                                await Promise.all(promises);
                                Alert.alert('Success', `${selectedIds.length} leave request(s) approved successfully`);
                            }
                            setSelectedIds([]);
                            fetchData();
                        } catch (err: any) {
                            Alert.alert('Action Failed', err.response?.data?.message || 'Error approving requests');
                            fetchData();
                        } finally {
                            setBulkApproving(false);
                        }
                    },
                },
            ]
        );
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* CLEAN UNCLUTTERED HEADER */}
            <View style={styles.header}>
                <View>
                    <Text style={[styles.roleTag, isSelectionMode && { color: '#0284c7' }]}>
                        {isSelectionMode ? 'MULTI-SELECT MODE' : portalTitle}
                    </Text>
                    <Text style={styles.adminName}>
                        {isSelectionMode ? `${selectedIds.length} Selected` : user?.fullName || 'Administrator'}
                    </Text>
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
                                    {isAllSelected ? 'Deselect All' : 'Select All'} ({selectedIds.length}/{selectableLeaves.length})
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
                            <Text style={styles.navTitle}>Team Leaves</Text>
                            <Text style={styles.navSub}>Leave Schedule</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.navCard}
                            onPress={() => navigation.navigate('CompanyCalendar')}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.navIcon}>🏛️</Text>
                            <Text style={styles.navTitle}>Offs</Text>
                            <Text style={styles.navSub}>Company Calendar</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            {/* Segmented Top Bar */}
            <View style={styles.tabBar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabContent}>
                    <TouchableOpacity
                        style={[styles.tabItem, activeTab === 'records' && styles.tabItemActive]}
                        onPress={() => handleTabChange('records')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.tabText, activeTab === 'records' && styles.tabTextActive]}>
                            Leave Records ({allRecords.length})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.tabItem, activeTab === 'approvals' && styles.tabItemActive]}
                        onPress={() => handleTabChange('approvals')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.tabText, activeTab === 'approvals' && styles.tabTextActive]}>
                            HR Inbox ({hrInbox.length})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.tabItem, activeTab === 'escalations' && styles.tabItemActive]}
                        onPress={() => handleTabChange('escalations')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.tabText, activeTab === 'escalations' && styles.tabTextActive]}>
                            Escalated ({escalatedList.length})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.tabItem, activeTab === 'calendar' && styles.tabItemActive]}
                        onPress={() => handleTabChange('calendar')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.tabText, activeTab === 'calendar' && styles.tabTextActive]}>
                            Calendar
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#09090b" />}
                showsVerticalScrollIndicator={false}
            >
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#09090b" style={{ marginVertical: 30 }} />
                ) : null}

                {/* TAB 1: ALL LEAVE RECORDS (Management & HR View) */}
                {activeTab === 'records' && (
                    <View>
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionTitle}>Company Leave Records</Text>
                            {selectableLeaves.length > 0 && (
                                <TouchableOpacity
                                    style={styles.multiSelectToggleBtn}
                                    onPress={() => {
                                        if (isSelectionMode) {
                                            handleCancelSelection();
                                        } else {
                                            handleLongPressCard(selectableLeaves[0].id);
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

                        {/* Search Input */}
                        <TextInput
                            style={styles.searchInput}
                            placeholder="🔍 Search by employee name, code or department..."
                            placeholderTextColor="#a1a1aa"
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />

                        {/* Status Filter Chips */}
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipRow}>
                            {['All', 'Approved', 'Pending', 'Pending HR', 'Returned', 'Rejected', 'Cancelled'].map((st) => {
                                const isSel = statusFilter === st;
                                return (
                                    <TouchableOpacity
                                        key={st}
                                        style={[styles.chip, isSel && styles.chipActive]}
                                        onPress={() => setStatusFilter(st)}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={[styles.chipText, isSel && styles.chipTextActive]}>
                                            {st}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>

                        {/* Records List */}
                        {filteredRecords.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyIcon}>📋</Text>
                                <Text style={styles.emptyTitle}>No leave records found</Text>
                                <Text style={styles.emptyText}>
                                    No records match the current search query or status filter.
                                </Text>
                            </View>
                        ) : (
                            filteredRecords.map((rec) => {
                                const badge = getRecordBadgeStyle(rec.status);
                                const isPending = isPendingStatus(rec.status);
                                const isSelected = selectedIds.includes(rec.id);

                                return (
                                    <TouchableOpacity
                                        key={rec.id}
                                        style={[
                                            styles.card,
                                            isPending && isSelectionMode && styles.cardSelectable,
                                            isSelected && styles.cardSelected,
                                        ]}
                                        activeOpacity={0.8}
                                        onPress={() => {
                                            if (isSelectionMode) {
                                                if (isPending) {
                                                    handleToggleSelectCard(rec.id, rec.status);
                                                } else {
                                                    navigation.navigate('LeaveDetail', { leave: rec, user });
                                                }
                                            } else {
                                                navigation.navigate('LeaveDetail', { leave: rec, user });
                                            }
                                        }}
                                        onLongPress={() => {
                                            if (isPending) {
                                                handleLongPressCard(rec.id, rec.status);
                                            }
                                        }}
                                        delayLongPress={220}
                                    >
                                        <View style={styles.cardHeader}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                                {isSelectionMode && isPending && (
                                                    <View style={[styles.cardCheckbox, isSelected && styles.cardCheckboxChecked]}>
                                                        {isSelected && <Text style={styles.cardCheckboxCheck}>✓</Text>}
                                                    </View>
                                                )}
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.userName}>{rec.user?.fullName || 'Employee'}</Text>
                                                    <Text style={styles.userMeta}>
                                                        {rec.user?.employeeCode ? `${rec.user.employeeCode} • ` : ''}
                                                        {rec.user?.department || 'General'} • {rec.user?.designation || 'Staff'}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={[
                                                styles.statusBadge,
                                                isSelected
                                                    ? styles.statusBadgeSelected
                                                    : { backgroundColor: badge.bg, borderColor: badge.border, borderWidth: 1 },
                                            ]}>
                                                <Text style={[styles.statusBadgeText, isSelected ? styles.statusBadgeTextSelected : { color: badge.text }]}>
                                                    {isSelected ? 'SELECTED' : rec.status}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={[styles.recordDetailsRow, isSelected && styles.detailBoxSelected]}>
                                            <Text style={styles.detailLabel}>
                                                Type: <Text style={styles.detailValue}>{rec.leaveType?.name || rec.leaveTypeName || 'Leave'}</Text>
                                            </Text>
                                            <Text style={styles.detailLabel}>
                                                Days: <Text style={styles.detailValue}>{rec.totalDays} day{rec.totalDays > 1 ? 's' : ''}</Text>
                                            </Text>
                                        </View>

                                        <Text style={styles.detailDates}>
                                            {rec.startDate} → {rec.endDate} ({rec.sessionType || 'Full Day'})
                                        </Text>

                                        {rec.reason ? (
                                            <Text style={styles.reasonText}>"{rec.reason}"</Text>
                                        ) : null}

                                        {isSelectionMode && isPending ? (
                                            <View style={styles.selectionFooterRow}>
                                                <Text style={[styles.selectionFooterText, isSelected && styles.selectionFooterTextSelected]}>
                                                    {isSelected ? '✓ Marked for bulk approval' : '○ Tap to select for bulk approval'}
                                                </Text>
                                            </View>
                                        ) : (
                                            <View style={styles.cardFooterLink}>
                                                <Text style={styles.cardFooterLinkText}>
                                                    View journey & approval trail →
                                                </Text>
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </View>
                )}

                {/* TAB 2: HR APPROVALS INBOX (L2) */}
                {activeTab === 'approvals' && (
                    <View>
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionTitle}>Pending Final HR Sign-Off</Text>
                            {hrInbox.length > 0 && (
                                <TouchableOpacity
                                    style={styles.multiSelectToggleBtn}
                                    onPress={() => {
                                        if (isSelectionMode) {
                                            handleCancelSelection();
                                        } else {
                                            handleLongPressCard(hrInbox[0].id);
                                        }
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <Text style={styles.multiSelectToggleBtnText}>
                                        {isSelectionMode ? 'Cancel Select' : '🔘 Select All'}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>
                        {hrInbox.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyIcon}>✓</Text>
                                <Text style={styles.emptyTitle}>HR Inbox Clear</Text>
                                <Text style={styles.emptyText}>No requests awaiting second-layer HR approval.</Text>
                            </View>
                        ) : (
                            hrInbox.map((req) => {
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
                                                handleToggleSelectCard(req.id, req.status);
                                            } else {
                                                navigation.navigate('LeaveDetail', { leave: req, user });
                                            }
                                        }}
                                        onLongPress={() => handleLongPressCard(req.id, req.status)}
                                        delayLongPress={220}
                                    >
                                        <View style={styles.cardHeader}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                                {isSelectionMode && (
                                                    <View style={[styles.cardCheckbox, isSelected && styles.cardCheckboxChecked]}>
                                                        {isSelected && <Text style={styles.cardCheckboxCheck}>✓</Text>}
                                                    </View>
                                                )}
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.userName}>{req.user?.fullName || 'Employee'}</Text>
                                                    <Text style={styles.userMeta}>
                                                        {req.user?.department || 'Tech'} • {req.user?.designation || req.user?.role || 'Staff'}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={{ alignItems: 'flex-end', gap: 4 }}>
                                                <View style={[styles.badgePending, isSelected && styles.statusBadgeSelected]}>
                                                    <Text style={[styles.badgeTextPending, isSelected && styles.statusBadgeTextSelected]}>
                                                        {isSelected ? 'SELECTED' : req.status}
                                                    </Text>
                                                </View>
                                                {!isSelected && (!req.user?.reportingManagerId || ['Project Manager', 'Reporting Manager', 'Management'].includes(req.user?.role)) && (
                                                    <View style={{ backgroundColor: '#dbeafe', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                                                        <Text style={{ color: '#1e40af', fontSize: 10, fontWeight: '700' }}>⚡ Direct HR Approval</Text>
                                                    </View>
                                                )}
                                            </View>
                                        </View>

                                        <View style={[styles.detailsRow, isSelected && styles.detailBoxSelected]}>
                                            <Text style={styles.detailLabel}>
                                                Type: <Text style={styles.detailValue}>{req.leaveType?.name || 'Leave'}</Text>
                                            </Text>
                                            <Text style={styles.detailLabel}>
                                                Days: <Text style={styles.detailValue}>{req.totalDays}</Text>
                                            </Text>
                                        </View>
                                        <Text style={styles.detailDates}>
                                            {req.startDate} → {req.endDate} ({req.sessionType})
                                        </Text>
                                        <Text style={styles.reasonText}>"{req.reason}"</Text>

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
                                                    onPress={() => handleHrReview(req.id, 'Rejected')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={styles.rejectBtnText}>Reject</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.actionBtn, styles.approveBtn]}
                                                    onPress={() => handleHrReview(req.id, 'Approved')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={styles.approveBtnText}>Final Approve</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </View>
                )}

                {/* TAB 3: 48H ESCALATIONS */}
                {activeTab === 'escalations' && (
                    <View>
                        <Text style={styles.sectionTitle}>48-Hour Escalated Requests</Text>
                        {escalatedList.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyIcon}>✓</Text>
                                <Text style={styles.emptyTitle}>No Escalations</Text>
                                <Text style={styles.emptyText}>Zero overdue requests. Approvers are on schedule!</Text>
                            </View>
                        ) : (
                            escalatedList.map((req) => (
                                <View key={req.id} style={[styles.card, { borderColor: '#fca5a5' }]}>
                                    <View style={styles.cardHeader}>
                                        <View>
                                            <Text style={styles.userName}>{req.user?.fullName || 'Employee'}</Text>
                                            <Text style={styles.userMeta}>Pending &gt; 48h without manager action</Text>
                                        </View>
                                        <View style={[styles.badgePending, { backgroundColor: '#fef2f2', borderColor: '#fca5a5' }]}>
                                            <Text style={{ color: '#991b1b', fontSize: 10, fontWeight: '800' }}>ESCALATED</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.detailDates}>
                                        {req.startDate} to {req.endDate} ({req.totalDays} days)
                                    </Text>
                                    <Text style={styles.reasonText}>"{req.reason}"</Text>

                                    <View style={styles.actionRow}>
                                        <TouchableOpacity
                                            style={[styles.actionBtn, styles.approveBtn]}
                                            onPress={() => handleHrReview(req.id, 'Approved')}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={styles.approveBtnText}>HR Override & Approve</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 4: ALL LEAVE CALENDAR */}
                {activeTab === 'calendar' && (
                    <View>
                        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
                            <TouchableOpacity
                                style={styles.calLinkCard}
                                onPress={() => navigation.navigate('TeamLeaveCalendar')}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.calLinkIcon}>📅</Text>
                                <Text style={styles.calLinkTitle}>Team Leaves Calendar</Text>
                                <Text style={styles.calLinkSub}>View employee absences →</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.calLinkCard}
                                onPress={() => navigation.navigate('CompanyCalendar')}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.calLinkIcon}>🏛️</Text>
                                <Text style={styles.calLinkTitle}>Company Offs & Holidays</Text>
                                <Text style={styles.calLinkSub}>Manage official holidays →</Text>
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.sectionTitle}>Company Schedule (November 2026)</Text>
                        {calendarLeaves.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyText}>No scheduled leaves found for this period.</Text>
                            </View>
                        ) : (
                            calendarLeaves.map((item, idx) => (
                                <View key={item.id || idx} style={styles.calCard}>
                                    <View style={styles.calDateCol}>
                                        <Text style={styles.calDateText}>{item.startDate?.slice(8, 10) || '01'}</Text>
                                        <Text style={styles.calMonthText}>DAY</Text>
                                    </View>
                                    <View style={styles.calInfoCol}>
                                        <Text style={styles.calName}>{item.employeeName}</Text>
                                        <Text style={styles.calMeta}>
                                            {item.department} • {item.leaveTypeName} ({item.sessionType || 'Full Day'})
                                        </Text>
                                        <Text style={styles.calDuration}>
                                            {item.startDate} to {item.endDate}
                                        </Text>
                                    </View>
                                    <View style={styles.statusBadge}>
                                        <Text style={styles.statusBadgeText}>{item.status}</Text>
                                    </View>
                                </View>
                            ))
                        )}
                    </View>
                )}

            </ScrollView>
        </SafeAreaView>
    );
}

const getRecordBadgeStyle = (status: string) => {
    switch (status) {
        case 'Approved':
            return { bg: '#18181b', text: '#ffffff', border: '#18181b' };
        case 'Pending HR':
            return { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' };
        case 'Pending':
            return { bg: '#f4f4f5', text: '#18181b', border: '#e4e4e7' };
        case 'Returned':
            return { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
        case 'Rejected':
        case 'Cancelled':
            return { bg: '#fef2f2', text: '#991b1b', border: '#fca5a5' };
        default:
            return { bg: '#f4f4f5', text: '#18181b', border: '#e4e4e7' };
    }
};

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
    adminName: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
        marginTop: 2,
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
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    tabContent: {
        paddingHorizontal: 16,
        gap: 8,
    },
    tabItem: {
        paddingVertical: 14,
        paddingHorizontal: 8,
        alignItems: 'center',
    },
    tabItemActive: {
        borderBottomWidth: 2,
        borderColor: colors.primary,
    },
    tabText: {
        fontSize: 12.5,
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
    searchInput: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        color: colors.textPrimary,
        fontSize: 13,
        marginBottom: 12,
    },
    filterChipRow: {
        gap: 6,
        marginBottom: 16,
    },
    chip: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    chipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    chipText: {
        fontSize: 11,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    chipTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    emptyCard: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 14,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        marginTop: 10,
    },
    emptyIcon: {
        fontSize: 26,
        marginBottom: 8,
    },
    emptyTitle: {
        color: colors.textPrimary,
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 4,
    },
    emptyText: {
        color: colors.textMuted,
        fontSize: 12,
        textAlign: 'center',
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    userName: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    userMeta: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 2,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    statusBadgeText: {
        fontSize: 10.5,
        fontWeight: '700',
    },
    badgePending: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    badgeTextPending: {
        color: colors.textPrimary,
        fontSize: 11,
        fontWeight: '700',
    },
    recordDetailsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 10,
    },
    detailsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 10,
    },
    detailLabel: {
        fontSize: 13,
        color: colors.textMuted,
    },
    detailValue: {
        color: colors.textPrimary,
        fontWeight: '700',
    },
    detailDates: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 4,
    },
    reasonText: {
        fontSize: 13,
        color: colors.textSecondary,
        fontStyle: 'italic',
        marginVertical: 8,
    },
    cardFooterLink: {
        borderTopWidth: 1,
        borderColor: colors.borderSubtle,
        paddingTop: 10,
        marginTop: 4,
        flexDirection: 'row',
        justifyContent: 'flex-end',
    },
    cardFooterLinkText: {
        fontSize: 11.5,
        color: colors.textPrimary,
        fontWeight: '600',
    },
    actionRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 10,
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
    approveBtn: {
        backgroundColor: colors.primary,
    },
    approveBtnText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
    calLinkCard: {
        flex: 1,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
    },
    calLinkIcon: {
        fontSize: 20,
        marginBottom: 6,
    },
    calLinkTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    calLinkSub: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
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
    toolsGrid: {
        flexDirection: 'row',
        gap: 12,
    },
    toolTile: {
        flex: 1,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    toolIcon: {
        fontSize: 24,
        marginBottom: 8,
    },
    toolTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    toolSub: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 4,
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
        marginBottom: 16,
    },
    fieldLabel: {
        fontSize: 11,
        color: colors.textSecondary,
        marginBottom: 6,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    modalInput: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: colors.textPrimary,
        marginBottom: 14,
        fontSize: 13,
    },
    modalBtnRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 10,
    },
    modalBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
    },
    // Balance Adjustments Modal Styles
    adjustModalContent: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
        maxHeight: '90%',
    },
    adjustModalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    adjustModalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    adjustModalSub: {
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: 2,
    },
    adjustCloseBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: colors.surfaceSubtle,
        alignItems: 'center',
        justifyContent: 'center',
    },
    adjustCloseBtnText: {
        fontSize: 14,
        color: colors.textPrimary,
        fontWeight: '700',
    },
    adjustTabRow: {
        flexDirection: 'row',
        backgroundColor: '#f4f4f5',
        borderRadius: 10,
        padding: 3,
        marginBottom: 12,
    },
    adjustTabBtn: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        borderRadius: 8,
    },
    adjustTabBtnActive: {
        backgroundColor: '#ffffff',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 1,
    },
    adjustTabText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#71717a',
    },
    adjustTabTextActive: {
        color: '#09090b',
        fontWeight: '700',
    },
    selectedEmpCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8fafc',
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 8,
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
        color: '#0f172a',
    },
    selectedEmpSub: {
        fontSize: 11,
        color: '#64748b',
    },
    changeEmpBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: '#e2e8f0',
    },
    changeEmpBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#334155',
    },
    pickerDropdown: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        marginTop: -8,
        marginBottom: 12,
        overflow: 'hidden',
    },
    pickerItem: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderColor: '#f1f5f9',
    },
    pickerItemName: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    pickerItemSub: {
        fontSize: 11,
        color: colors.textMuted,
    },
    leaveTypeChip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    leaveTypeChipActive: {
        backgroundColor: '#09090b',
        borderColor: '#09090b',
    },
    leaveTypeChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    leaveTypeChipTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    actionToggleRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 8,
    },
    actionToggleBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceSubtle,
    },
    actionCreditActive: {
        backgroundColor: '#f0fdf4',
        borderColor: '#86efac',
    },
    actionDebitActive: {
        backgroundColor: '#fff1f2',
        borderColor: '#fecdd3',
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
        paddingHorizontal: 8,
        paddingVertical: 8,
        borderRadius: 6,
        backgroundColor: '#f4f4f5',
    },
    quickDayPillText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#3f3f46',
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
        paddingVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 6,
        marginBottom: 12,
    },
    saveAdjustBtnText: {
        color: '#ffffff',
        fontSize: 13,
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
    previewHeading: {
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
        borderColor: '#0284c7',
    },
    statusBadgeTextSelected: {
        color: '#ffffff',
    },
    detailBoxSelected: {
        backgroundColor: '#e0f2fe',
        borderRadius: 8,
        padding: 4,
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
});
