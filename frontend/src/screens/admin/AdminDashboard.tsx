import React, { useState, useEffect, useMemo } from 'react';
import {
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
    TextInput
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import { unregisterPushNotificationsAsync } from '../../utils/notifications';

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
        await unregisterPushNotificationsAsync();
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
        <SafeAreaView className="flex-1" style={inlineStyles.safeArea}>
            {/* CLEAN UNCLUTTERED HEADER */}
            <View className="flex-row justify-between items-center px-[20px] py-[16px] border-b" style={inlineStyles.header}>
                <View>
                    <Text className={["text-[11px] font-bold tracking-[0.8px]", (isSelectionMode ? "text-[#0284c7]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.roleTag, undefined].filter(Boolean)}>
                        {isSelectionMode ? 'MULTI-SELECT MODE' : portalTitle}
                    </Text>
                    <Text className="text-[18px] font-extrabold mt-[2px]" style={inlineStyles.adminName}>
                        {isSelectionMode ? `${selectedIds.length} Selected` : user?.fullName || 'Administrator'}
                    </Text>
                </View>
                {isSelectionMode ? (
                    <TouchableOpacity className="bg-[#e0f2fe] px-[12px] py-[8px] rounded-[8px] border border-[#bae6fd]" onPress={handleCancelSelection} activeOpacity={0.7}>
                        <Text className="text-[#0369a1] text-[12px] font-bold">Clear</Text>
                    </TouchableOpacity>
                ) : (
                    <TouchableOpacity className="px-[12px] py-[8px] rounded-[8px] border" style={inlineStyles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
                        <Text className="text-[12px] font-semibold" style={inlineStyles.logoutText}>Sign Out</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* DISTINCT WORKSPACE NAVIGATION HUB / BULK APPROVE NAVBAR */}
            <View className="px-[20px] pt-[16px] pb-[8px]" style={inlineStyles.hubContainer}>
                {isSelectionMode ? (
                    <View className="bg-[#09090b] rounded-[14px] p-[12px] border border-[#27272a]">
                        <View className="flex-row justify-between items-center mb-[10px]">
                            <TouchableOpacity
                                className="flex-row items-center gap-[8px]"
                                onPress={handleToggleSelectAll}
                                activeOpacity={0.7}
                            >
                                <View className={["w-[18px] h-[18px] rounded-[5px] border-[1.5px] border-[#71717a] items-center justify-center bg-transparent", (isAllSelected ? "bg-[#0284c7] border-[#0284c7]" : '')].filter(Boolean).join(' ')}>
                                    {isAllSelected && <Text className="text-[#ffffff] text-[12px] font-extrabold leading-[14px]">✓</Text>}
                                </View>
                                <Text className="text-[#f4f4f5] text-[12px] font-bold">
                                    {isAllSelected ? 'Deselect All' : 'Select All'} ({selectedIds.length}/{selectableLeaves.length})
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="px-[10px] py-[5px] rounded-[6px] bg-[#27272a]"
                                onPress={handleCancelSelection}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[#a1a1aa] text-[11px] font-bold">✕ Cancel</Text>
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            className={["bg-[#16a34a] py-[12px] rounded-[10px] items-center justify-center", ((selectedIds.length === 0 || bulkApproving) ? "bg-[#3f3f46] opacity-[0.6px]" : '')].filter(Boolean).join(' ')}
                            onPress={handleBulkApprove}
                            disabled={selectedIds.length === 0 || bulkApproving}
                            activeOpacity={0.8}
                        >
                            {bulkApproving ? (
                                <ActivityIndicator size="small" color="#ffffff" />
                            ) : (
                                <View className="flex-row items-center gap-[8px]">
                                    <Text className="text-[#ffffff] text-[16px] font-black">✓</Text>
                                    <Text className="text-[#ffffff] text-[14px] font-extrabold tracking-[0.3px]">
                                        Approve All ({selectedIds.length})
                                    </Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View className="flex-row gap-[12px]">
                        <TouchableOpacity
                            className="flex-1 rounded-[14px] p-[14px] border items-center" style={inlineStyles.navCard}
                            onPress={() => navigation.navigate('KanbanBoard')}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[22px] mb-[6px]">📋</Text>
                            <Text className="text-[13px] font-bold" style={inlineStyles.navTitle}>Kanban</Text>
                            <Text className="text-[10px] mt-[2px]" style={inlineStyles.navSub}>Task Engine</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            className="flex-1 rounded-[14px] p-[14px] border items-center" style={inlineStyles.navCard}
                            onPress={() => navigation.navigate('TeamLeaveCalendar')}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[22px] mb-[6px]">👥</Text>
                            <Text className="text-[13px] font-bold" style={inlineStyles.navTitle}>Team Leaves</Text>
                            <Text className="text-[10px] mt-[2px]" style={inlineStyles.navSub}>Leave Schedule</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            className="flex-1 rounded-[14px] p-[14px] border items-center" style={inlineStyles.navCard}
                            onPress={() => navigation.navigate('CompanyCalendar')}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[22px] mb-[6px]">🏛️</Text>
                            <Text className="text-[13px] font-bold" style={inlineStyles.navTitle}>Offs</Text>
                            <Text className="text-[10px] mt-[2px]" style={inlineStyles.navSub}>Company Calendar</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            {/* Segmented Top Bar */}
            <View className="border-b" style={inlineStyles.tabBar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="px-[16px] gap-[8px]">
                    <TouchableOpacity
                        className={["py-[14px] px-[8px] items-center", (activeTab === 'records' ? "border-b-2" : '')].filter(Boolean).join(' ')} style={[undefined, (activeTab === 'records' ? inlineStyles.tabItemActive : undefined)].filter(Boolean)}
                        onPress={() => handleTabChange('records')}
                        activeOpacity={0.7}
                    >
                        <Text className={["text-[12.5px] font-semibold", (activeTab === 'records' ? "font-extrabold" : '')].filter(Boolean).join(' ')} style={[inlineStyles.tabText, (activeTab === 'records' ? inlineStyles.tabTextActive : undefined)].filter(Boolean)}>
                            Leave Records ({allRecords.length})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className={["py-[14px] px-[8px] items-center", (activeTab === 'approvals' ? "border-b-2" : '')].filter(Boolean).join(' ')} style={[undefined, (activeTab === 'approvals' ? inlineStyles.tabItemActive : undefined)].filter(Boolean)}
                        onPress={() => handleTabChange('approvals')}
                        activeOpacity={0.7}
                    >
                        <Text className={["text-[12.5px] font-semibold", (activeTab === 'approvals' ? "font-extrabold" : '')].filter(Boolean).join(' ')} style={[inlineStyles.tabText, (activeTab === 'approvals' ? inlineStyles.tabTextActive : undefined)].filter(Boolean)}>
                            HR Inbox ({hrInbox.length})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className={["py-[14px] px-[8px] items-center", (activeTab === 'escalations' ? "border-b-2" : '')].filter(Boolean).join(' ')} style={[undefined, (activeTab === 'escalations' ? inlineStyles.tabItemActive : undefined)].filter(Boolean)}
                        onPress={() => handleTabChange('escalations')}
                        activeOpacity={0.7}
                    >
                        <Text className={["text-[12.5px] font-semibold", (activeTab === 'escalations' ? "font-extrabold" : '')].filter(Boolean).join(' ')} style={[inlineStyles.tabText, (activeTab === 'escalations' ? inlineStyles.tabTextActive : undefined)].filter(Boolean)}>
                            Escalated ({escalatedList.length})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className={["py-[14px] px-[8px] items-center", (activeTab === 'calendar' ? "border-b-2" : '')].filter(Boolean).join(' ')} style={[undefined, (activeTab === 'calendar' ? inlineStyles.tabItemActive : undefined)].filter(Boolean)}
                        onPress={() => handleTabChange('calendar')}
                        activeOpacity={0.7}
                    >
                        <Text className={["text-[12.5px] font-semibold", (activeTab === 'calendar' ? "font-extrabold" : '')].filter(Boolean).join(' ')} style={[inlineStyles.tabText, (activeTab === 'calendar' ? inlineStyles.tabTextActive : undefined)].filter(Boolean)}>
                            Calendar
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>

            <ScrollView
                className="flex-1" style={inlineStyles.container}
                contentContainerClassName="p-[20px] pb-[40px]"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#09090b" />}
                showsVerticalScrollIndicator={false}
            >
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#09090b" className="my-[30px]" />
                ) : null}

                {/* TAB 1: ALL LEAVE RECORDS (Management & HR View) */}
                {activeTab === 'records' && (
                    <View>
                        <View className="flex-row justify-between items-baseline mb-[12px]">
                            <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>Company Leave Records</Text>
                            {selectableLeaves.length > 0 && (
                                <TouchableOpacity
                                    className="bg-[#e0f2fe] px-[10px] py-[5px] rounded-[6px] border border-[#bae6fd]"
                                    onPress={() => {
                                        if (isSelectionMode) {
                                            handleCancelSelection();
                                        } else {
                                            handleLongPressCard(selectableLeaves[0].id);
                                        }
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <Text className="text-[11px] font-bold text-[#0369a1]">
                                        {isSelectionMode ? 'Cancel Select' : '🔘 Select Pending'}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        {/* Search Input */}
                        <TextInput
                            className="border rounded-[12px] px-[14px] py-[10px] text-[13px] mb-[12px]" style={inlineStyles.searchInput}
                            placeholder="🔍 Search by employee name, code or department..."
                            placeholderTextColor="#a1a1aa"
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />

                        {/* Status Filter Chips */}
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-[6px] mb-[16px]">
                            {['All', 'Approved', 'Pending', 'Pending HR', 'Returned', 'Rejected', 'Cancelled'].map((st) => {
                                const isSel = statusFilter === st;
                                return (
                                    <TouchableOpacity
                                        key={st}
                                        className="px-[10px] py-[6px] rounded-[8px] border"
                                        style={[inlineStyles.chip, isSel ? inlineStyles.chipActive : undefined]}
                                        onPress={() => setStatusFilter(st)}
                                        activeOpacity={0.7}
                                    >
                                            <Text
                                                className={`text-[11px] ${isSel ? 'font-bold' : 'font-semibold'}`}
                                                style={[inlineStyles.chipText, isSel ? inlineStyles.chipTextActive : undefined]}
                                            >
                                                {st}
                                            </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>

                        {/* Records List */}
                        {filteredRecords.length === 0 ? (
                            <View className="rounded-[14px] p-[28px] items-center border mt-[10px]" style={inlineStyles.emptyCard}>
                                <Text className="text-[26px] mb-[8px]">📋</Text>
                                <Text className="text-[15px] font-bold mb-[4px]" style={inlineStyles.emptyTitle}>No leave records found</Text>
                                <Text className="text-[12px] text-center" style={inlineStyles.emptyText}>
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
                                        className={["rounded-[16px] p-[16px] mb-[14px] border", (isPending && isSelectionMode ? "border-[1.5px]" : ''), (isSelected ? "border-[#0284c7] bg-[#f0f9ff]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.card, undefined, undefined].filter(Boolean)}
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
                                        <View className="flex-row justify-between items-start">
                                            <View className="flex-row items-center gap-[10px] flex-1">
                                                {isSelectionMode && isPending && (
                                                    <View className={["w-[22px] h-[22px] rounded-[6px] border-[1.5px] border-[#94a3b8] items-center justify-center bg-[#ffffff]", (isSelected ? "bg-[#0284c7] border-[#0284c7]" : '')].filter(Boolean).join(' ')}>
                                                        {isSelected && <Text className="text-[#ffffff] text-[14px] font-extrabold leading-[16px]">✓</Text>}
                                                    </View>
                                                )}
                                                <View className="flex-1">
                                                    <Text className="text-[15px] font-bold" style={inlineStyles.userName}>{rec.user?.fullName || 'Employee'}</Text>
                                                    <Text className="text-[12px] mt-[2px]" style={inlineStyles.userMeta}>
                                                        {rec.user?.employeeCode ? `${rec.user.employeeCode} • ` : ''}
                                                        {rec.user?.department || 'General'} • {rec.user?.designation || 'Staff'}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View className={["px-[8px] py-[4px] rounded-[8px]", (isSelected ? "bg-[#0284c7] border-[#0284c7]" : "border")].filter(Boolean).join(' ')} style={[undefined, (isSelected ? undefined : { backgroundColor: badge.bg, borderColor: badge.border })].filter(Boolean)}>
                                                <Text className={["text-[10.5px] font-bold", (isSelected ? "text-[#ffffff]" : '')].filter(Boolean).join(' ')} style={[undefined, (isSelected ? undefined : { color: badge.text })].filter(Boolean)}>
                                                    {isSelected ? 'SELECTED' : rec.status}
                                                </Text>
                                            </View>
                                        </View>

                                        <View className={["flex-row justify-between mt-[10px]", (isSelected ? "bg-[#e0f2fe] rounded-[8px] p-[4px]" : '')].filter(Boolean).join(' ')}>
                                            <Text className="text-[13px]" style={inlineStyles.detailLabel}>
                                                Type: <Text className="font-bold" style={inlineStyles.detailValue}>{rec.leaveType?.name || rec.leaveTypeName || 'Leave'}</Text>
                                            </Text>
                                            <Text className="text-[13px]" style={inlineStyles.detailLabel}>
                                                Days: <Text className="font-bold" style={inlineStyles.detailValue}>{rec.totalDays} day{rec.totalDays > 1 ? 's' : ''}</Text>
                                            </Text>
                                        </View>

                                        <Text className="text-[12px] mt-[4px]" style={inlineStyles.detailDates}>
                                            {rec.startDate} → {rec.endDate} ({rec.sessionType || 'Full Day'})
                                        </Text>

                                        {rec.reason ? (
                                            <Text className="text-[13px] italic my-[8px]" style={inlineStyles.reasonText}>"{rec.reason}"</Text>
                                        ) : null}

                                        {isSelectionMode && isPending ? (
                                            <View className="pt-[10px] border-t border-[#e2e8f0] items-center">
                                                <Text className={["text-[12px] font-semibold text-[#64748b]", (isSelected ? "text-[#0369a1] font-bold" : '')].filter(Boolean).join(' ')}>
                                                    {isSelected ? '✓ Marked for bulk approval' : '○ Tap to select for bulk approval'}
                                                </Text>
                                            </View>
                                        ) : (
                                            <View className="border-t pt-[10px] mt-[4px] flex-row justify-end" style={inlineStyles.cardFooterLink}>
                                                <Text className="text-[11.5px] font-semibold" style={inlineStyles.cardFooterLinkText}>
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
                        <View className="flex-row justify-between items-baseline mb-[12px]">
                            <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>Pending Final HR Sign-Off</Text>
                            {hrInbox.length > 0 && (
                                <TouchableOpacity
                                    className="bg-[#e0f2fe] px-[10px] py-[5px] rounded-[6px] border border-[#bae6fd]"
                                    onPress={() => {
                                        if (isSelectionMode) {
                                            handleCancelSelection();
                                        } else {
                                            handleLongPressCard(hrInbox[0].id);
                                        }
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <Text className="text-[11px] font-bold text-[#0369a1]">
                                        {isSelectionMode ? 'Cancel Select' : '🔘 Select All'}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>
                        {hrInbox.length === 0 ? (
                            <View className="rounded-[14px] p-[28px] items-center border mt-[10px]" style={inlineStyles.emptyCard}>
                                <Text className="text-[26px] mb-[8px]">✓</Text>
                                <Text className="text-[15px] font-bold mb-[4px]" style={inlineStyles.emptyTitle}>HR Inbox Clear</Text>
                                <Text className="text-[12px] text-center" style={inlineStyles.emptyText}>No requests awaiting second-layer HR approval.</Text>
                            </View>
                        ) : (
                            hrInbox.map((req) => {
                                const isSelected = selectedIds.includes(req.id);
                                return (
                                    <TouchableOpacity
                                        key={req.id}
                                        className={["rounded-[16px] p-[16px] mb-[14px] border", (isSelectionMode ? "border-[1.5px]" : ''), (isSelected ? "border-[#0284c7] bg-[#f0f9ff]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.card, undefined, undefined].filter(Boolean)}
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
                                        <View className="flex-row justify-between items-start">
                                            <View className="flex-row items-center gap-[10px] flex-1">
                                                {isSelectionMode && (
                                                    <View className={["w-[22px] h-[22px] rounded-[6px] border-[1.5px] border-[#94a3b8] items-center justify-center bg-[#ffffff]", (isSelected ? "bg-[#0284c7] border-[#0284c7]" : '')].filter(Boolean).join(' ')}>
                                                        {isSelected && <Text className="text-[#ffffff] text-[14px] font-extrabold leading-[16px]">✓</Text>}
                                                    </View>
                                                )}
                                                <View className="flex-1">
                                                    <Text className="text-[15px] font-bold" style={inlineStyles.userName}>{req.user?.fullName || 'Employee'}</Text>
                                                    <Text className="text-[12px] mt-[2px]" style={inlineStyles.userMeta}>
                                                        {req.user?.department || 'Tech'} • {req.user?.designation || req.user?.role || 'Staff'}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View className="items-end gap-[4px]">
                                                <View className={["px-[8px] py-[4px] rounded-[8px] border", (isSelected ? "bg-[#0284c7] border-[#0284c7]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.badgePending, undefined].filter(Boolean)}>
                                                    <Text className={["text-[11px] font-bold", (isSelected ? "text-[#ffffff]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.badgeTextPending, undefined].filter(Boolean)}>
                                                        {isSelected ? 'SELECTED' : req.status}
                                                    </Text>
                                                </View>
                                                {!isSelected && (!req.user?.reportingManagerId || ['Project Manager', 'Reporting Manager', 'Management'].includes(req.user?.role)) && (
                                                    <View className="bg-[#dbeafe] px-[6px] py-[2px] rounded-[4px]">
                                                        <Text className="text-[#1e40af] text-[10px] font-bold">⚡ Direct HR Approval</Text>
                                                    </View>
                                                )}
                                            </View>
                                        </View>

                                        <View className={["flex-row justify-between mt-[10px]", (isSelected ? "bg-[#e0f2fe] rounded-[8px] p-[4px]" : '')].filter(Boolean).join(' ')}>
                                            <Text className="text-[13px]" style={inlineStyles.detailLabel}>
                                                Type: <Text className="font-bold" style={inlineStyles.detailValue}>{req.leaveType?.name || 'Leave'}</Text>
                                            </Text>
                                            <Text className="text-[13px]" style={inlineStyles.detailLabel}>
                                                Days: <Text className="font-bold" style={inlineStyles.detailValue}>{req.totalDays}</Text>
                                            </Text>
                                        </View>
                                        <Text className="text-[12px] mt-[4px]" style={inlineStyles.detailDates}>
                                            {req.startDate} → {req.endDate} ({req.sessionType})
                                        </Text>
                                        <Text className="text-[13px] italic my-[8px]" style={inlineStyles.reasonText}>"{req.reason}"</Text>

                                        {isSelectionMode ? (
                                            <View className="pt-[10px] border-t border-[#e2e8f0] items-center">
                                                <Text className={["text-[12px] font-semibold text-[#64748b]", (isSelected ? "text-[#0369a1] font-bold" : '')].filter(Boolean).join(' ')}>
                                                    {isSelected ? '✓ Marked for bulk approval' : '○ Tap to select for bulk approval'}
                                                </Text>
                                            </View>
                                        ) : (
                                            <View className="flex-row gap-[10px] mt-[10px]">
                                                <TouchableOpacity
                                                    className={["flex-1 py-[10px] rounded-[10px] items-center", "bg-[#fef2f2] border border-[#fca5a5]"].filter(Boolean).join(' ')}
                                                    onPress={() => handleHrReview(req.id, 'Rejected')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text className="text-[#991b1b] text-[12px] font-bold">Reject</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    className={["flex-1 py-[10px] rounded-[10px] items-center", ''].filter(Boolean).join(' ')} style={[undefined, inlineStyles.approveBtn].filter(Boolean)}
                                                    onPress={() => handleHrReview(req.id, 'Approved')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text className="text-[#ffffff] text-[12px] font-bold">Final Approve</Text>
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
                        <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>48-Hour Escalated Requests</Text>
                        {escalatedList.length === 0 ? (
                            <View className="rounded-[14px] p-[28px] items-center border mt-[10px]" style={inlineStyles.emptyCard}>
                                <Text className="text-[26px] mb-[8px]">✓</Text>
                                <Text className="text-[15px] font-bold mb-[4px]" style={inlineStyles.emptyTitle}>No Escalations</Text>
                                <Text className="text-[12px] text-center" style={inlineStyles.emptyText}>Zero overdue requests. Approvers are on schedule!</Text>
                            </View>
                        ) : (
                            escalatedList.map((req) => (
                                <View key={req.id} className={["rounded-[16px] p-[16px] mb-[14px] border", "border-[#fca5a5]"].filter(Boolean).join(' ')} style={[inlineStyles.card, undefined].filter(Boolean)}>
                                    <View className="flex-row justify-between items-start">
                                        <View>
                                            <Text className="text-[15px] font-bold" style={inlineStyles.userName}>{req.user?.fullName || 'Employee'}</Text>
                                            <Text className="text-[12px] mt-[2px]" style={inlineStyles.userMeta}>Pending &gt; 48h without manager action</Text>
                                        </View>
                                        <View className={["px-[8px] py-[4px] rounded-[8px] border", "bg-[#fef2f2] border-[#fca5a5]"].filter(Boolean).join(' ')} style={[inlineStyles.badgePending, undefined].filter(Boolean)}>
                                            <Text className="text-[#991b1b] text-[10px] font-extrabold">ESCALATED</Text>
                                        </View>
                                    </View>
                                    <Text className="text-[12px] mt-[4px]" style={inlineStyles.detailDates}>
                                        {req.startDate} to {req.endDate} ({req.totalDays} days)
                                    </Text>
                                    <Text className="text-[13px] italic my-[8px]" style={inlineStyles.reasonText}>"{req.reason}"</Text>

                                    <View className="flex-row gap-[10px] mt-[10px]">
                                        <TouchableOpacity
                                            className={["flex-1 py-[10px] rounded-[10px] items-center", ''].filter(Boolean).join(' ')} style={[undefined, inlineStyles.approveBtn].filter(Boolean)}
                                            onPress={() => handleHrReview(req.id, 'Approved')}
                                            activeOpacity={0.7}
                                        >
                                            <Text className="text-[#ffffff] text-[12px] font-bold">HR Override & Approve</Text>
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
                        <View className="flex-row gap-[10px] mb-[16px]">
                            <TouchableOpacity
                                className="flex-1 rounded-[14px] p-[14px] border" style={inlineStyles.calLinkCard}
                                onPress={() => navigation.navigate('TeamLeaveCalendar')}
                                activeOpacity={0.8}
                            >
                                <Text className="text-[20px] mb-[6px]">📅</Text>
                                <Text className="text-[13px] font-bold" style={inlineStyles.calLinkTitle}>Team Leaves Calendar</Text>
                                <Text className="text-[11px] mt-[2px]" style={inlineStyles.calLinkSub}>View employee absences →</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                className="flex-1 rounded-[14px] p-[14px] border" style={inlineStyles.calLinkCard}
                                onPress={() => navigation.navigate('CompanyCalendar')}
                                activeOpacity={0.8}
                            >
                                <Text className="text-[20px] mb-[6px]">🏛️</Text>
                                <Text className="text-[13px] font-bold" style={inlineStyles.calLinkTitle}>Company Offs & Holidays</Text>
                                <Text className="text-[11px] mt-[2px]" style={inlineStyles.calLinkSub}>Manage official holidays →</Text>
                            </TouchableOpacity>
                        </View>

                        <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>Company Schedule (November 2026)</Text>
                        {calendarLeaves.length === 0 ? (
                            <View className="rounded-[14px] p-[28px] items-center border mt-[10px]" style={inlineStyles.emptyCard}>
                                <Text className="text-[12px] text-center" style={inlineStyles.emptyText}>No scheduled leaves found for this period.</Text>
                            </View>
                        ) : (
                            calendarLeaves.map((item, idx) => (
                                <View key={item.id || idx} className="rounded-[14px] p-[12px] mb-[10px] flex-row items-center border" style={inlineStyles.calCard}>
                                    <View className="rounded-[10px] w-[44px] h-[44px] items-center justify-center mr-[12px] border" style={inlineStyles.calDateCol}>
                                        <Text className="text-[16px] font-extrabold" style={inlineStyles.calDateText}>{item.startDate?.slice(8, 10) || '01'}</Text>
                                        <Text className="text-[9px] font-bold" style={inlineStyles.calMonthText}>DAY</Text>
                                    </View>
                                    <View className="flex-1">
                                        <Text className="text-[14px] font-bold" style={inlineStyles.calName}>{item.employeeName}</Text>
                                        <Text className="text-[12px]" style={inlineStyles.calMeta}>
                                            {item.department} • {item.leaveTypeName} ({item.sessionType || 'Full Day'})
                                        </Text>
                                        <Text className="text-[11px] mt-[2px]" style={inlineStyles.calDuration}>
                                            {item.startDate} to {item.endDate}
                                        </Text>
                                    </View>
                                    <View className="px-[8px] py-[4px] rounded-[8px]">
                                        <Text className="text-[10.5px] font-bold">{item.status}</Text>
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

const inlineStyles: Record<string, any> = {
    "safeArea": { backgroundColor: colors.background },
    "header": { backgroundColor: colors.surface, borderColor: colors.border },
    "roleTag": { color: colors.textSecondary },
    "adminName": { color: colors.textPrimary },
    "logoutBtn": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "logoutText": { color: colors.textPrimary },
    "hubContainer": { backgroundColor: colors.surface },
    "navCard": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "navTitle": { color: colors.textPrimary },
    "navSub": { color: colors.textMuted },
    "tabBar": { backgroundColor: colors.surface, borderColor: colors.border },
    "tabItemActive": { borderColor: colors.primary },
    "tabText": { color: colors.textMuted },
    "tabTextActive": { color: colors.textPrimary },
    "container": { backgroundColor: colors.background },
    "sectionTitle": { color: colors.textPrimary },
    "searchInput": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary },
    "chip": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "chipActive": { backgroundColor: colors.primary, borderColor: colors.primary },
    "chipText": { color: colors.textSecondary },
    "chipTextActive": { color: colors.primaryText },
    "emptyCard": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "emptyTitle": { color: colors.textPrimary },
    "emptyText": { color: colors.textMuted },
    "card": { backgroundColor: colors.surface, borderColor: colors.border },
    "userName": { color: colors.textPrimary },
    "userMeta": { color: colors.textMuted },
    "badgePending": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "badgeTextPending": { color: colors.textPrimary },
    "detailLabel": { color: colors.textMuted },
    "detailValue": { color: colors.textPrimary },
    "detailDates": { color: colors.textSecondary },
    "reasonText": { color: colors.textSecondary },
    "cardFooterLink": { borderColor: colors.borderSubtle },
    "cardFooterLinkText": { color: colors.textPrimary },
    "approveBtn": { backgroundColor: colors.primary },
    "calLinkCard": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "calLinkTitle": { color: colors.textPrimary },
    "calLinkSub": { color: colors.textMuted },
    "calCard": { backgroundColor: colors.surface, borderColor: colors.border },
    "calDateCol": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "calDateText": { color: colors.textPrimary },
    "calMonthText": { color: colors.textMuted },
    "calName": { color: colors.textPrimary },
    "calMeta": { color: colors.textSecondary },
    "calDuration": { color: colors.textMuted },
    "toolTile": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "toolTitle": { color: colors.textPrimary },
    "toolSub": { color: colors.textMuted },
    "modalContent": { backgroundColor: colors.surface, borderColor: colors.border },
    "modalTitle": { color: colors.textPrimary },
    "fieldLabel": { color: colors.textSecondary },
    "modalInput": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary },
    "adjustModalContent": { backgroundColor: colors.surface, borderColor: colors.border },
    "adjustModalTitle": { color: colors.textPrimary },
    "adjustModalSub": { color: colors.textSecondary },
    "adjustCloseBtn": { backgroundColor: colors.surfaceSubtle },
    "adjustCloseBtnText": { color: colors.textPrimary },
    "adjustTabBtnActive": { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 1 },
    "pickerDropdown": { backgroundColor: colors.surface, borderColor: colors.border },
    "pickerItemName": { color: colors.textPrimary },
    "pickerItemSub": { color: colors.textMuted },
    "leaveTypeChip": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "leaveTypeChipText": { color: colors.textPrimary },
    "actionToggleBtn": { borderColor: colors.border, backgroundColor: colors.surfaceSubtle },
    "actionToggleText": { color: colors.textSecondary },
    "csvTextArea": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary, textAlignVertical: 'top' }
};
