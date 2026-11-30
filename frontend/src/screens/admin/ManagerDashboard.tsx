import React, { useState, useEffect } from 'react';
import {
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
    TextInput,
    Modal,
    Switch
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import DatePickerField from '../../components/DatePickerField';
import { unregisterPushNotificationsAsync } from '../../utils/notifications';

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
        await unregisterPushNotificationsAsync();
        await AsyncStorage.multiRemove(['token', 'user']);
        navigation.replace('Login');
    };

    const selectedType = leaveTypes.find((t) => t.id === selectedTypeId) || leaveTypes[0];

    return (
        <SafeAreaView className="flex-1" style={inlineStyles.safeArea}>
            {/* CLEAN UNCLUTTERED HEADER */}
            <View className="flex-row justify-between items-center px-[20px] py-[16px] border-b" style={inlineStyles.header}>
                <View className="flex-row items-center gap-[10px]">
                    {navigation?.canGoBack() && (
                        <TouchableOpacity
                            className="w-[36px] h-[36px] rounded-[18px] bg-[#f1f5f9] items-center justify-center"
                            onPress={() => navigation.goBack()}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[22px] font-semibold text-[#0f172a] mt-[-2px]">‹</Text>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text className={["text-[11px] font-bold tracking-[0.8px]", (isSelectionMode ? "text-[#0284c7]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.roleTag, undefined].filter(Boolean)}>
                            {isSelectionMode ? 'MULTI-SELECT MODE' : 'REPORTING MANAGER'}
                        </Text>
                        <Text className="text-[18px] font-extrabold mt-[2px]" style={inlineStyles.userName}>
                            {isSelectionMode ? `${selectedIds.length} Selected` : user?.fullName || 'Manager'}
                        </Text>
                        <Text className="text-[12px] mt-[1px]" style={inlineStyles.deptText}>
                            {isSelectionMode ? 'Tap cards to toggle • Approve all with one click' : `${user?.department || 'Operations'} • Team Approver`}
                        </Text>
                    </View>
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
                                    {isAllSelected ? 'Deselect All' : 'Select All'} ({selectedIds.length}/{inbox.length})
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
                            <Text className="text-[13px] font-bold" style={inlineStyles.navTitle}>Team</Text>
                            <Text className="text-[10px] mt-[2px]" style={inlineStyles.navSub}>Leave Calendar</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            className="flex-1 rounded-[14px] p-[14px] border items-center" style={inlineStyles.navCard}
                            onPress={() => navigation.navigate('CompanyCalendar')}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[22px] mb-[6px]">🏛️</Text>
                            <Text className="text-[13px] font-bold" style={inlineStyles.navTitle}>Offs</Text>
                            <Text className="text-[10px] mt-[2px]" style={inlineStyles.navSub}>Holidays</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            {/* Segmented Tab Bar */}
            <View className="flex-row border-b px-[12px]" style={inlineStyles.tabBar}>
                <TouchableOpacity
                    className={["flex-1 py-[14px] items-center", (activeTab === 'inbox' ? "border-b-2" : '')].filter(Boolean).join(' ')} style={[undefined, (activeTab === 'inbox' ? inlineStyles.tabItemActive : undefined)].filter(Boolean)}
                    onPress={() => handleTabChange('inbox')}
                    activeOpacity={0.7}
                >
                    <Text className={["text-[13px] font-semibold", (activeTab === 'inbox' ? "font-extrabold" : '')].filter(Boolean).join(' ')} style={[inlineStyles.tabText, (activeTab === 'inbox' ? inlineStyles.tabTextActive : undefined)].filter(Boolean)}>
                        Approvals ({inbox.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    className={["flex-1 py-[14px] items-center", (activeTab === 'approved' ? "border-b-2" : '')].filter(Boolean).join(' ')} style={[undefined, (activeTab === 'approved' ? inlineStyles.tabItemActive : undefined)].filter(Boolean)}
                    onPress={() => handleTabChange('approved')}
                    activeOpacity={0.7}
                >
                    <Text className={["text-[13px] font-semibold", (activeTab === 'approved' ? "font-extrabold" : '')].filter(Boolean).join(' ')} style={[inlineStyles.tabText, (activeTab === 'approved' ? inlineStyles.tabTextActive : undefined)].filter(Boolean)}>
                        Approved ({approvedLeaves.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    className={["flex-1 py-[14px] items-center", (activeTab === 'calendar' ? "border-b-2" : '')].filter(Boolean).join(' ')} style={[undefined, (activeTab === 'calendar' ? inlineStyles.tabItemActive : undefined)].filter(Boolean)}
                    onPress={() => handleTabChange('calendar')}
                    activeOpacity={0.7}
                >
                    <Text className={["text-[13px] font-semibold", (activeTab === 'calendar' ? "font-extrabold" : '')].filter(Boolean).join(' ')} style={[inlineStyles.tabText, (activeTab === 'calendar' ? inlineStyles.tabTextActive : undefined)].filter(Boolean)}>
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
                className="flex-1" style={inlineStyles.container}
                contentContainerClassName="p-[20px] pb-[40px]"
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
                    <ActivityIndicator size="large" color="#09090b" className="my-[20px]" />
                ) : null}

                {/* TAB 1: PENDING INBOX */}
                {activeTab === 'inbox' && (
                    <View>
                        <View className="flex-row justify-between items-baseline mb-[12px]">
                            <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>Direct Report Leave Requests</Text>
                            {inbox.length > 0 && (
                                <TouchableOpacity
                                    className="bg-[#e0f2fe] px-[10px] py-[5px] rounded-[6px] border border-[#bae6fd]"
                                    onPress={() => {
                                        if (isSelectionMode) {
                                            handleCancelSelection();
                                        } else {
                                            handleLongPressCard(inbox[0].id);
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
                        {inbox.length === 0 ? (
                            <View className="rounded-[14px] p-[28px] items-center border" style={inlineStyles.emptyCard}>
                                <Text className="text-[13px]" style={inlineStyles.emptyText}>All caught up! No pending leave requests.</Text>
                            </View>
                        ) : (
                            inbox.map((req) => {
                                const isSelected = selectedIds.includes(req.id);
                                return (
                                    <TouchableOpacity
                                        key={req.id}
                                        className={["rounded-[16px] p-[16px] mb-[14px] border", (isSelectionMode ? "border-[1.5px]" : ''), (isSelected ? "border-[#0284c7] bg-[#f0f9ff]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.card, undefined, undefined].filter(Boolean)}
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
                                        <View className="flex-row justify-between items-start">
                                            <View className="flex-row items-center gap-[10px] flex-1">
                                                {isSelectionMode && (
                                                    <View className={["w-[22px] h-[22px] rounded-[6px] border-[1.5px] border-[#94a3b8] items-center justify-center bg-[#ffffff]", (isSelected ? "bg-[#0284c7] border-[#0284c7]" : '')].filter(Boolean).join(' ')}>
                                                        {isSelected && <Text className="text-[#ffffff] text-[14px] font-extrabold leading-[16px]">✓</Text>}
                                                    </View>
                                                )}
                                                <View className="flex-1">
                                                    <Text className="text-[15px] font-bold" style={inlineStyles.empName}>{req.user?.fullName || 'Employee'}</Text>
                                                    <Text className="text-[12px] mt-[2px]" style={inlineStyles.empMeta}>
                                                        {req.user?.designation} • {req.user?.department}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View className={["px-[8px] py-[4px] rounded-[8px] border", (isSelected ? "bg-[#0284c7]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.statusBadge, undefined].filter(Boolean)}>
                                                <Text className={["text-[11px] font-bold", (isSelected ? "text-[#ffffff]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.statusBadgeText, undefined].filter(Boolean)}>
                                                    {isSelected ? 'SELECTED' : req.status}
                                                </Text>
                                            </View>
                                        </View>

                                        <View className={["rounded-[10px] p-[12px] my-[12px] border", (isSelected ? "bg-[#e0f2fe]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.detailBox, undefined].filter(Boolean)}>
                                            <Text className="text-[13px] font-bold" style={inlineStyles.detailType}>
                                                {req.leaveType?.name || req.leaveTypeName} ({req.sessionType})
                                            </Text>
                                            <Text className="text-[12px] mt-[2px]" style={inlineStyles.detailDates}>
                                                {req.startDate} to {req.endDate} • {req.totalDays} day(s)
                                            </Text>
                                            <Text className="text-[12px] italic mt-[6px]" style={inlineStyles.detailReason}>"{req.reason}"</Text>
                                        </View>

                                        {isSelectionMode ? (
                                            <View className="pt-[10px] border-t border-[#e2e8f0] items-center">
                                                <Text className={["text-[12px] font-semibold text-[#64748b]", (isSelected ? "text-[#0369a1] font-bold" : '')].filter(Boolean).join(' ')}>
                                                    {isSelected ? '✓ Marked for bulk approval' : '○ Tap to select for bulk approval'}
                                                </Text>
                                            </View>
                                        ) : (
                                            <View className="flex-row gap-[10px]">
                                                <TouchableOpacity
                                                    className={["flex-1 py-[10px] rounded-[10px] items-center", "bg-[#fef2f2] border border-[#fca5a5]"].filter(Boolean).join(' ')}
                                                    onPress={() => handleManagerReview(req.id, 'Rejected')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text className="text-[#991b1b] text-[12px] font-bold">Reject</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    className={["flex-1 py-[10px] rounded-[10px] items-center", "bg-[#fffbeb] border border-[#fcd34d]"].filter(Boolean).join(' ')}
                                                    onPress={() => {
                                                        setSelectedReqId(req.id);
                                                        setReturnModalVisible(true);
                                                    }}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text className="text-[#92400e] text-[12px] font-bold">Return</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    className={["flex-1 py-[10px] rounded-[10px] items-center", ''].filter(Boolean).join(' ')} style={[undefined, inlineStyles.approveBtn].filter(Boolean)}
                                                    onPress={() => handleManagerReview(req.id, 'Approved')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text className="text-[#ffffff] text-[12px] font-bold">Approve</Text>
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
                        <View className="flex-row justify-between items-baseline mb-[12px]">
                            <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>Approved Team Leaves ({approvedLeaves.length})</Text>
                        </View>
                        {approvedLeaves.length === 0 ? (
                            <View className="rounded-[14px] p-[28px] items-center border" style={inlineStyles.emptyCard}>
                                <Text className="text-[13px]" style={inlineStyles.emptyText}>No approved leaves found for your direct reports.</Text>
                            </View>
                        ) : (
                            approvedLeaves.map((req) => (
                                <TouchableOpacity
                                    key={req.id}
                                    className="rounded-[16px] p-[16px] mb-[14px] border" style={inlineStyles.card}
                                    activeOpacity={0.8}
                                    onPress={() => navigation.navigate('LeaveDetail', { leave: req, user })}
                                >
                                    <View className="flex-row justify-between items-start">
                                        <View className="flex-1">
                                            <Text className="text-[15px] font-bold" style={inlineStyles.empName}>{req.user?.fullName || 'Employee'}</Text>
                                            <Text className="text-[12px] mt-[2px]" style={inlineStyles.empMeta}>
                                                {req.user?.designation || 'Staff'} • {req.user?.department || 'General'}
                                            </Text>
                                        </View>
                                        <View className={["px-[8px] py-[4px] rounded-[8px] border", "bg-[#dcfce7] border-[#86efac]"].filter(Boolean).join(' ')} style={[inlineStyles.statusBadge, undefined].filter(Boolean)}>
                                            <Text className={["text-[11px] font-bold", "text-[#166534]"].filter(Boolean).join(' ')} style={[inlineStyles.statusBadgeText, undefined].filter(Boolean)}>
                                                ✓ Approved
                                            </Text>
                                        </View>
                                    </View>

                                    <View className="rounded-[10px] p-[12px] my-[12px] border" style={inlineStyles.detailBox}>
                                        <Text className="text-[13px] font-bold" style={inlineStyles.detailType}>
                                            {req.leaveType?.name || req.leaveTypeName || 'Leave Request'} ({req.sessionType || 'Full Day'})
                                        </Text>
                                        <Text className="text-[12px] mt-[2px]" style={inlineStyles.detailDates}>
                                            {req.startDate} to {req.endDate} • {req.totalDays} day(s)
                                        </Text>
                                        {req.reason ? <Text className="text-[12px] italic mt-[6px]" style={inlineStyles.detailReason}>"{req.reason}"</Text> : null}
                                    </View>

                                    <View className="pt-[8px] mt-[4px] border-t border-[#f1f5f9]">
                                        <Text className="text-[11px] text-[#64748b]">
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
                        <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>Team Leave Schedule</Text>
                        {teamCalendar.length === 0 ? (
                            <View className="rounded-[14px] p-[28px] items-center border" style={inlineStyles.emptyCard}>
                                <Text className="text-[13px]" style={inlineStyles.emptyText}>No upcoming approved team leaves.</Text>
                            </View>
                        ) : (
                            teamCalendar.map((item) => (
                                <View key={item.id} className="rounded-[14px] p-[12px] mb-[10px] flex-row items-center border" style={inlineStyles.calCard}>
                                    <View className="rounded-[10px] w-[44px] h-[44px] items-center justify-center mr-[12px] border" style={inlineStyles.calDateCol}>
                                        <Text className="text-[16px] font-extrabold" style={inlineStyles.calDateText}>{item.startDate.split('-')[2] || '01'}</Text>
                                        <Text className="text-[9px] font-bold" style={inlineStyles.calMonthText}>DAY</Text>
                                    </View>
                                    <View className="flex-1">
                                        <Text className="text-[14px] font-bold" style={inlineStyles.calName}>{item.employeeName}</Text>
                                        <Text className="text-[12px]" style={inlineStyles.calMeta}>
                                            {item.department} • {item.leaveTypeName}
                                        </Text>
                                        <Text className="text-[11px] mt-[2px]" style={inlineStyles.calDuration}>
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
                    <View className="rounded-[16px] p-[18px] border" style={inlineStyles.formCard}>
                        <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>Apply for Personal Leave</Text>

                        {/* Type selector Dropdown */}
                        <Text className="text-[11px] font-bold mb-[6px] mt-[10px] tracking-[0.5px]" style={inlineStyles.fieldLabel}>LEAVE TYPE *</Text>
                        <View className="mb-[12px]">
                            <TouchableOpacity
                                className={["flex-row items-center justify-between border rounded-[10px] px-[12px] py-[10px]", (isLeaveTypeDropdownOpen ? "rounded-bl-[0px] rounded-br-[0px]" : '')].filter(Boolean).join(' ')} style={[inlineStyles.dropdownTrigger, (isLeaveTypeDropdownOpen ? inlineStyles.dropdownTriggerActive : undefined)].filter(Boolean)}
                                onPress={() => setIsLeaveTypeDropdownOpen(!isLeaveTypeDropdownOpen)}
                                activeOpacity={0.8}
                            >
                                <View className="flex-1 mr-[8px]">
                                    <Text className="text-[13px] font-bold" style={inlineStyles.dropdownSelectedText}>
                                        {selectedType ? `${selectedType.name} (${selectedType.code})` : 'Select Leave Type...'}
                                    </Text>
                                    {selectedType && (
                                        <Text className="text-[10.5px] mt-[2px]" style={inlineStyles.dropdownSubtext}>
                                            {selectedType.isPaid !== false ? 'Paid Leave' : 'Unpaid'} · Quota: {selectedType.daysPerYear || selectedType.annualQuota || 12} days/yr
                                        </Text>
                                    )}
                                </View>
                                <Text className="text-[12px] font-bold" style={inlineStyles.dropdownChevron}>{isLeaveTypeDropdownOpen ? '▲' : '▼'}</Text>
                            </TouchableOpacity>

                            {isLeaveTypeDropdownOpen && (
                                <View className="border border-t-0 rounded-bl-[10px] rounded-br-[10px] max-h-[200px] overflow-hidden" style={inlineStyles.dropdownMenu}>
                                    {leaveTypes.map((lt, idx) => {
                                        const isSelected = selectedTypeId === lt.id;
                                        return (
                                            <TouchableOpacity
                                                key={lt.id || idx}
                                                className={["flex-row items-center justify-between px-[12px] py-[10px]", '', (idx > 0 ? "border-t-[0.5px]" : '')].filter(Boolean).join(' ')} style={[undefined, (isSelected ? inlineStyles.dropdownItemActive : undefined), (idx > 0 ? inlineStyles.dropdownItemBorder : undefined)].filter(Boolean)}
                                                onPress={() => {
                                                    setSelectedTypeId(lt.id);
                                                    setIsLeaveTypeDropdownOpen(false);
                                                }}
                                                activeOpacity={0.7}
                                            >
                                                <View className="flex-1">
                                                    <Text className={["text-[12.5px] font-semibold", (isSelected ? "font-extrabold" : '')].filter(Boolean).join(' ')} style={[inlineStyles.dropdownItemTitle, undefined].filter(Boolean)}>
                                                        {lt.name} ({lt.code})
                                                    </Text>
                                                    <Text className="text-[10.5px] mt-[2px]" style={inlineStyles.dropdownItemDescription}>
                                                        {lt.isPaid !== false ? 'Paid' : 'Unpaid'} · {lt.description || `Annual quota: ${lt.daysPerYear || lt.annualQuota || 12} days`}
                                                    </Text>
                                                </View>
                                                {isSelected && (
                                                    <Text className="text-[14px] font-extrabold ml-[8px]" style={inlineStyles.dropdownItemCheck}>✓</Text>
                                                )}
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            )}
                        </View>

                        <View className="flex-row gap-[10px]">
                            <View className="flex-1">
                                <DatePickerField
                                    label="FROM DATE"
                                    value={startDate}
                                    onChange={setStartDate}
                                    required={true}
                                />
                            </View>
                            <View className="flex-1">
                                <DatePickerField
                                    label="TO DATE"
                                    value={endDate}
                                    onChange={setEndDate}
                                    minDate={startDate}
                                    required={true}
                                />
                            </View>
                            <View className="w-[75px]">
                                <Text className="text-[11px] font-bold mb-[6px] mt-[10px] tracking-[0.5px]" style={inlineStyles.fieldLabel}>DAYS</Text>
                                <TextInput
                                    className="border rounded-[10px] px-[12px] py-[10px] text-[13px]" style={inlineStyles.input}
                                    value={totalDays}
                                    onChangeText={setTotalDays}
                                    keyboardType="numeric"
                                    placeholderTextColor="#a1a1aa"
                                />
                            </View>
                        </View>

                        <Text className="text-[11px] font-bold mb-[6px] mt-[10px] tracking-[0.5px]" style={inlineStyles.fieldLabel}>REASON / NOTES</Text>
                        <TextInput
                            className={["border rounded-[10px] px-[12px] py-[10px] text-[13px]", "h-[60px]"].filter(Boolean).join(' ')} style={[inlineStyles.input, undefined].filter(Boolean)}
                            value={reason}
                            onChangeText={setReason}
                            placeholder="Reason for taking leave..."
                            placeholderTextColor="#a1a1aa"
                            multiline
                        />

                        <View className="flex-row justify-between items-center my-[14px]">
                            <Text className="text-[13px] font-medium" style={inlineStyles.switchLabel}>Mark as Unpaid Leave</Text>
                            <Switch
                                value={isUnpaid}
                                onValueChange={setIsUnpaid}
                                trackColor={{ false: '#e4e4e7', true: '#09090b' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        <TouchableOpacity
                            className="py-[14px] rounded-[12px] items-center mt-[14px]" style={inlineStyles.submitBtn}
                            onPress={handleApply}
                            disabled={loading}
                            activeOpacity={0.8}
                        >
                            {loading ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : (
                                <Text className="font-bold text-[14px]" style={inlineStyles.submitBtnText}>Submit Manager Application</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>

            {/* RETURN WITH COMMENTS MODAL */}
            <Modal visible={returnModalVisible} animationType="fade" transparent>
                <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center p-[24px]">
                    <View className="rounded-[18px] p-[22px] border" style={inlineStyles.modalContent}>
                        <Text className="text-[17px] font-extrabold mb-[14px]" style={inlineStyles.modalTitle}>Return Request for Clarification</Text>
                        <Text className="text-[11px] font-bold mb-[6px] mt-[10px] tracking-[0.5px]" style={inlineStyles.fieldLabel}>Manager Comments / Queries *</Text>
                        <TextInput
                            className={["border rounded-[10px] p-[12px] text-[13px] mb-[16px]", "h-[80px]"].filter(Boolean).join(' ')} style={[inlineStyles.modalInput, undefined].filter(Boolean)}
                            placeholder="Explain why this request is returned or what documents/clarification are needed..."
                            placeholderTextColor="#a1a1aa"
                            value={returnComments}
                            onChangeText={setReturnComments}
                            multiline
                        />
                        <View className="flex-row gap-[10px]">
                            <TouchableOpacity
                                className={["flex-1 py-[12px] rounded-[10px] items-center", "border"].filter(Boolean).join(' ')} style={[undefined, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }].filter(Boolean)}
                                onPress={() => {
                                    setReturnModalVisible(false);
                                    setReturnComments('');
                                }}
                            >
                                <Text className="font-bold text-[13px]" style={{ color: colors.textPrimary }}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                className={["flex-1 py-[12px] rounded-[10px] items-center", ''].filter(Boolean).join(' ')} style={[undefined, { backgroundColor: colors.primary }].filter(Boolean)}
                                onPress={handleReturnSubmit}
                            >
                                <Text className="text-[#ffffff] font-bold text-[13px]">Send Back</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const inlineStyles: Record<string, any> = {
    "safeArea": { backgroundColor: colors.background },
    "header": { backgroundColor: colors.surface, borderColor: colors.border },
    "roleTag": { color: colors.textSecondary },
    "userName": { color: colors.textPrimary },
    "deptText": { color: colors.textMuted },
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
    "emptyCard": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "emptyText": { color: colors.textMuted },
    "card": { backgroundColor: colors.surface, borderColor: colors.border },
    "empName": { color: colors.textPrimary },
    "empMeta": { color: colors.textMuted },
    "statusBadge": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "statusBadgeText": { color: colors.textPrimary },
    "detailBox": { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
    "detailType": { color: colors.textPrimary },
    "detailDates": { color: colors.textSecondary },
    "detailReason": { color: colors.textMuted },
    "approveBtn": { backgroundColor: colors.primary },
    "calCard": { backgroundColor: colors.surface, borderColor: colors.border },
    "calDateCol": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "calDateText": { color: colors.textPrimary },
    "calMonthText": { color: colors.textMuted },
    "calName": { color: colors.textPrimary },
    "calMeta": { color: colors.textSecondary },
    "calDuration": { color: colors.textMuted },
    "modalContent": { backgroundColor: colors.surface, borderColor: colors.border },
    "modalTitle": { color: colors.textPrimary },
    "modalInput": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary },
    "formCard": { backgroundColor: colors.surface, borderColor: colors.border },
    "fieldLabel": { color: colors.textSecondary },
    "chip": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "chipActive": { backgroundColor: colors.primary, borderColor: colors.primary },
    "chipText": { color: colors.textSecondary },
    "input": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary },
    "switchLabel": { color: colors.textSecondary },
    "submitBtn": { backgroundColor: colors.primary },
    "submitBtnText": { color: colors.primaryText },
    "dropdownTrigger": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "dropdownTriggerActive": { borderColor: colors.textPrimary },
    "dropdownSelectedText": { color: colors.textPrimary },
    "dropdownSubtext": { color: colors.textMuted },
    "dropdownChevron": { color: colors.textSecondary },
    "dropdownMenu": { backgroundColor: colors.surface, borderColor: colors.border },
    "dropdownItemBorder": { borderTopColor: colors.borderSubtle },
    "dropdownItemActive": { backgroundColor: colors.surfaceSubtle },
    "dropdownItemTitle": { color: colors.textPrimary },
    "dropdownItemDescription": { color: colors.textMuted },
    "dropdownItemCheck": { color: colors.textPrimary }
};
