import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Modal,
    TextInput,
    Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import apiClient, { uploadLeaveAttachment } from '../../api/client';
import { colors } from '../../constants/theme';
import DatePickerField from '../../components/DatePickerField';
import { useFocusEffect } from '@react-navigation/native';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';

type LeaveFilter = 'All' | 'Pending' | 'Approved' | 'Rejected';

export default function LeaveScreen({ navigation, onTabSelect }: { navigation?: any; onTabSelect?: (tab: string) => void }) {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Data from Backend
    const [balances, setBalances] = useState<any[]>([]);
    const [requests, setRequests] = useState<any[]>([]);
    const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
    const [teamRequests, setTeamRequests] = useState<any[]>([]);

    // View filter
    const [filter, setFilter] = useState<LeaveFilter>('All');
    const [viewMode, setViewMode] = useState<'my' | 'team'>('my');

    // Helper to calculate working days count
    const calculateWorkingDays = (s: string, e: string) => {
        if (!s || !e) return '1';
        const d1 = new Date(s + 'T00:00:00');
        const d2 = new Date(e + 'T00:00:00');
        const diff = d2.getTime() - d1.getTime();
        if (diff < 0) return '1';
        const days = Math.round(diff / (1000 * 60 * 60 * 24)) + 1;
        return String(days > 0 ? days : 1);
    };

    // Apply Leave Modal State
    const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const [applyModalVisible, setApplyModalVisible] = useState(false);
    const [selectedTypeId, setSelectedTypeId] = useState('');
    const [isLeaveTypeDropdownOpen, setIsLeaveTypeDropdownOpen] = useState(false);
    const [startDate, setStartDate] = useState(todayIST);
    const [endDate, setEndDate] = useState(todayIST);
    const [totalDays, setTotalDays] = useState('1');
    const [reason, setReason] = useState('');
    const [isUnpaid, setIsUnpaid] = useState(false);
    const [attachment, setAttachment] = useState<any>(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        loadUser();
        fetchLeaveData();
    }, []);

    useFocusEffect(
        useCallback(() => {
            fetchLeaveData();
        }, [])
    );

    const loadUser = async () => {
        try {
            const raw = await AsyncStorage.getItem('user');
            if (raw) setUser(JSON.parse(raw));
        } catch {
            // retain
        }
    };

    const isManagerOrAdmin = useMemo(() => {
        if (!user && teamRequests.length === 0) return false;
        return (
            teamRequests.length > 0 ||
            isSuperAdmin(user) ||
            hasPermission(user, ['leave.view_team', 'leave.view_all', 'leave.approve_manager', 'leave.approve_hr']) ||
            ['Reporting Manager', 'Project Manager', 'HR Admin', 'Super Admin', 'Management'].includes(user?.role)
        );
    }, [user, teamRequests.length]);

    const pendingTeamCount = useMemo(() => {
        return teamRequests.filter((r) => r.status === 'Pending' || r.status === 'Pending HR').length;
    }, [teamRequests]);

    const approvedTeamCount = useMemo(() => {
        return teamRequests.filter((r) => r.status === 'Approved').length;
    }, [teamRequests]);

    const fetchLeaveData = async () => {
        try {
            setLoading(true);
            const [balRes, reqRes, typesRes, teamRes] = await Promise.all([
                apiClient.get('/leaves/balances').catch(() => ({ data: [] })),
                apiClient.get('/leaves/requests').catch(() => ({ data: [] })),
                apiClient.get('/leaves/types').catch(() => ({ data: [] })),
                apiClient.get('/leaves/team-requests').catch(() => ({ data: [] })),
            ]);
            setBalances(Array.isArray(balRes.data) ? balRes.data : []);
            setRequests(Array.isArray(reqRes.data) ? reqRes.data : []);
            const types = Array.isArray(typesRes.data) ? typesRes.data : [];
            setLeaveTypes(types);
            if (types.length > 0 && !selectedTypeId) setSelectedTypeId(types[0].id);

            if (Array.isArray(teamRes.data)) {
                setTeamRequests(teamRes.data);
            }
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Could not load leave records');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    // Pick Attachment
    const handlePickDocument = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['application/pdf', 'image/*'],
                copyToCacheDirectory: true,
            });
            if (!result.canceled && result.assets && result.assets.length > 0) {
                setAttachment(result.assets[0]);
            }
        } catch {
            Alert.alert('Error', 'Failed to pick document');
        }
    };

    // Submit Leave Application
    const handleApplyLeave = async () => {
        if (!selectedTypeId) {
            Alert.alert('Missing Field', 'Please select a leave type.');
            return;
        }
        if (!reason.trim()) {
            Alert.alert('Missing Field', 'Please provide a reason for the leave application.');
            return;
        }

        const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

        // 1. Validate End Date >= Start Date
        if (endDate < startDate) {
            Alert.alert('Invalid Date Range', 'End date cannot be earlier than start date.');
            return;
        }

        // 2. Validate Backdate limit (if applying for a past date)
        if (startDate < todayStr) {
            const allowedBackdate = selectedType?.backdateDays != null ? Number(selectedType.backdateDays) : 0;
            const todayMs = new Date(todayStr + 'T00:00:00').getTime();
            const startMs = new Date(startDate + 'T00:00:00').getTime();
            const pastDays = Math.round((todayMs - startMs) / (1000 * 60 * 60 * 24));
            if (pastDays > allowedBackdate) {
                Alert.alert(
                    'Backdate Policy Restriction',
                    `${selectedType?.name || 'This leave'} can only be backdated by up to ${allowedBackdate} day(s). You selected ${pastDays} day(s) in the past.`,
                );
                return;
            }
        }

        // 3. Validate Notice Period (for today or future dates)
        if (startDate >= todayStr && selectedType?.noticeDays != null && Number(selectedType.noticeDays) > 0) {
            const requiredNotice = Number(selectedType.noticeDays);
            const todayMs = new Date(todayStr + 'T00:00:00').getTime();
            const startMs = new Date(startDate + 'T00:00:00').getTime();
            const noticeGiven = Math.round((startMs - todayMs) / (1000 * 60 * 60 * 24));
            if (noticeGiven < requiredNotice) {
                Alert.alert(
                    'Advance Notice Required',
                    `${selectedType?.name || 'This leave'} requires at least ${requiredNotice} day(s) advance notice. You provided ${noticeGiven} day(s) notice.`,
                );
                return;
            }
        }

        // 4. Validate Max Days Per Request
        const requestedDays = parseFloat(totalDays) || 1;
        if (selectedType?.maxDaysPerRequest != null && Number(selectedType.maxDaysPerRequest) > 0) {
            const maxReq = Number(selectedType.maxDaysPerRequest);
            if (requestedDays > maxReq) {
                Alert.alert(
                    'Maximum Duration Exceeded',
                    `Maximum allowed duration for ${selectedType?.name || 'this leave'} is ${maxReq} day(s) per request. You are applying for ${requestedDays} day(s).`,
                );
                return;
            }
        }

        try {
            setSubmitting(true);
            let attachmentUrl: string | undefined = undefined;
            if (attachment) {
                attachmentUrl = await uploadLeaveAttachment(attachment);
            }

            const payload = {
                leaveTypeId: selectedTypeId,
                startDate,
                endDate,
                totalDays: requestedDays,
                sessionType: 'Full Day',
                reason: reason.trim(),
                isUnpaid,
                attachmentUrl,
            };

            const res = await apiClient.post('/leaves/apply', payload);
            Alert.alert('Success', res.data?.message || 'Leave applied successfully');
            setApplyModalVisible(false);
            setReason('');
            setAttachment(null);
            fetchLeaveData();
        } catch (err: any) {
            Alert.alert('Application Failed', err.response?.data?.message || 'Failed to submit leave');
        } finally {
            setSubmitting(false);
        }
    };

    // Cancel Pending Leave Request
    const handleCancelRequest = (requestId: string) => {
        Alert.alert('Cancel Leave', 'Are you sure you want to cancel this leave request? Balance will be restored.', [
            { text: 'Keep Leave', style: 'cancel' },
            {
                text: 'Yes, Cancel',
                style: 'destructive',
                onPress: async () => {
                    try {
                        const res = await apiClient.post(`/leaves/${requestId}/cancel`);
                        Alert.alert('Cancelled', res.data?.message || 'Leave request cancelled.');
                        fetchLeaveData();
                    } catch (err: any) {
                        Alert.alert('Failed', err.response?.data?.message || 'Could not cancel request');
                    }
                },
            },
        ]);
    };

    // Filtered records
    const displayList = useMemo(() => {
        const pool = viewMode === 'team' ? teamRequests : requests;
        if (filter === 'All') return pool;
        if (filter === 'Pending') return pool.filter((r) => r.status === 'Pending' || r.status === 'Pending HR');
        if (filter === 'Approved') return pool.filter((r) => r.status === 'Approved');
        if (filter === 'Rejected') return pool.filter((r) => r.status === 'Rejected');
        return pool;
    }, [viewMode, teamRequests, requests, filter]);

    const getStatusStyle = (s: string) => {
        switch (s) {
            case 'Approved': return { bg: '#dcfce7', text: '#15803d' };
            case 'Pending':
            case 'Pending HR': return { bg: '#fef3c7', text: '#b45309' };
            case 'Rejected': return { bg: '#fee2e2', text: '#b91c1c' };
            case 'Cancelled': return { bg: '#f4f4f5', text: '#71717a' };
            default: return { bg: '#f4f4f5', text: '#71717a' };
        }
    };

    const selectedType = leaveTypes.find((t) => t.id === selectedTypeId) || leaveTypes[0];

    const minDateForStart = useMemo(() => {
        const today = new Date();
        const backDays = selectedType?.backdateDays != null ? Number(selectedType.backdateDays) : 0;
        const minD = new Date(today);
        minD.setDate(minD.getDate() - backDays);
        return minD.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    }, [selectedType?.backdateDays]);

    useEffect(() => {
        if (minDateForStart && startDate < minDateForStart) {
            setStartDate(minDateForStart);
            if (endDate < minDateForStart) {
                setEndDate(minDateForStart);
                setTotalDays('1');
            } else {
                setTotalDays(calculateWorkingDays(minDateForStart, endDate));
            }
        }
    }, [minDateForStart]);

    const handleOpenApplyModal = () => {
        if (navigation?.navigate) {
            navigation.navigate('ApplyLeave', {
                initialTypeId: selectedTypeId,
                onSuccess: () => fetchLeaveData(),
            });
            return;
        }
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const backDays = selectedType?.backdateDays != null ? Number(selectedType.backdateDays) : 0;
        const minD = new Date();
        minD.setDate(minD.getDate() - backDays);
        const minStr = minD.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const initialDate = startDate < minStr ? today : startDate;

        setStartDate(initialDate);
        setEndDate(endDate < initialDate ? initialDate : endDate);
        setTotalDays(calculateWorkingDays(initialDate, endDate < initialDate ? initialDate : endDate));
        setReason('');
        setIsUnpaid(false);
        setAttachment(null);
        setApplyModalVisible(true);
    };

    return (
        <SafeAreaView className="flex-1" style={{ backgroundColor: colors.background }} edges={['top', 'left', 'right']}>
            {/* Top Bar */}
            <View className="flex-row justify-between items-center px-4 py-3 border-b" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                <View style={{ flex: 1, marginRight: 12 }}>
                    <Text className="text-[18px] font-extrabold" style={{ color: colors.textPrimary }} numberOfLines={1}>Leave Management</Text>
                    <Text className="text-[12px]" style={{ color: colors.textMuted }} numberOfLines={1}>Balances, Quotas & History</Text>
                </View>

                <TouchableOpacity
                    className="px-[14px] py-2 rounded-lg" style={{ backgroundColor: colors.primary }}
                    onPress={handleOpenApplyModal}
                    activeOpacity={0.8}
                >
                    <Text className="text-[12px] font-bold" style={{ color: colors.primaryText }}>+ Apply Leave</Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                className="flex-1"
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchLeaveData();
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* 1. LEAVE BALANCES HORIZONTAL SCROLL */}
                <View>
                    <Text className="text-[11px] font-extrabold tracking-[0.5px] mb-2" style={{ color: colors.textSecondary }}>ANNUAL LEAVE BALANCES</Text>
                    {loading && balances.length === 0 ? (
                        <View className="flex-row items-center gap-2 py-[14px] px-2">
                            <ActivityIndicator size="small" color={colors.primary} />
                            <Text className="text-[12px]" style={{ color: colors.textMuted }}>Loading balances...</Text>
                        </View>
                    ) : balances.length === 0 ? (
                        <View className="flex-row items-center gap-2 py-[14px] px-2">
                            <Text className="text-[12px]" style={{ color: colors.textMuted }}>No leave balances available</Text>
                        </View>
                    ) : (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.balanceScroll}>
                            {balances.map((b) => {
                                // console.log("leaves");
                                // console.log(b);
                                // console.log("end");
                                const avail = Number(b.available ?? b.remainingDays ?? b.availableDays ?? 0);
                                const allocated = Number(b.allocated ?? b.quotaDays ?? 0);
                                const allocated2 = allocated;
                                const consumed = Number(b.consumed ?? b.usedDays ?? 0);
                                const pending = Number(b.pending ?? b.pendingDays ?? 0);
                                const typeName = b.leaveTypeName || b.leaveType?.name || b.leaveTypeCode || 'Leave';
                                const code = b.leaveTypeCode || b.leaveType?.code || '';

                                return (
                                    <View key={b.id || b.leaveTypeId || code} className="border rounded-xl p-[14px] min-w-[145px]" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                                        <View className="flex-row items-center justify-between gap-[6px]">
                                            <Text className="text-[12px] font-bold shrink" style={{ color: colors.textMuted }} numberOfLines={1}>{typeName}</Text>
                                            {code ? (
                                                <View className="rounded-md px-[6px] py-[2px]" style={{ backgroundColor: colors.surfaceSubtle }}>
                                                    <Text className="text-[10px] font-extrabold" style={{ color: colors.textSecondary }}>{code}</Text>
                                                </View>
                                            ) : null}
                                        </View>
                                        <View className="flex-row items-baseline gap-1 my-1">
                                            <Text style={[styles.balanceNumber, avail <= 0 && { color: '#64748b' }]}>
                                                {avail}
                                            </Text>
                                            <Text className="text-[12px] font-semibold" style={{ color: colors.textMuted }}>days</Text>
                                        </View>
                                        <Text className="text-[10px]" style={{ color: colors.textMuted }}>
                                            Total: {allocated}d · Used: {consumed}d{pending > 0 ? ` · Pending: ${pending}d` : ''}
                                        </Text>
                                    </View>
                                );
                            })}
                        </ScrollView>
                    )}
                </View>

                {/* 2. MANAGER/ADMIN TOGGLE (MY LEAVES VS TEAM LEAVES) */}
                {isManagerOrAdmin && (
                    <View className="flex-row rounded-lg p-1 border items-stretch" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                        <TouchableOpacity
                            style={[styles.toggleBtn, viewMode === 'my' && styles.toggleBtnActive]}
                            onPress={() => setViewMode('my')}
                        >
                            <Text style={[styles.toggleBtnText, viewMode === 'my' && styles.toggleBtnTextActive]} numberOfLines={1}>
                                My Leaves ({requests.length})
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.toggleBtn, viewMode === 'team' && styles.toggleBtnActive]}
                            onPress={() => setViewMode('team')}
                        >
                            <Text style={[styles.toggleBtnText, viewMode === 'team' && styles.toggleBtnTextActive]} numberOfLines={1}>
                                Team Approvals ({teamRequests.length})
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* Approvals Hub Shortcut for Managers */}
                {isManagerOrAdmin && viewMode === 'team' && (
                    <View className="flex-row items-center justify-between bg-[#f8fafc] border border-[#e2e8f0] rounded-xl px-[14px] py-3 mb-[14px] gap-[10px]">
                        <View style={{ flex: 1 }}>
                            <Text className="text-[13px] font-bold text-[#0f172a]">Manager Approvals Hub</Text>
                            <Text className="text-[11px] text-[#64748b] mt-[2px]">
                                {pendingTeamCount} pending review · {approvedTeamCount} approved
                            </Text>
                        </View>
                        <TouchableOpacity
                            className="bg-[#0f172a] px-3 py-[7px] rounded-lg"
                            onPress={() => navigation?.navigate('ManagerDashboard')}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[11px] font-bold text-[#ffffff]">Open Approvals Hub ›</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* 3. FILTER TABS */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                    {(['All', 'Pending', 'Approved', 'Rejected'] as LeaveFilter[]).map((f) => {
                        const isSelected = filter === f;
                        const count = viewMode === 'team'
                            ? (f === 'All' ? teamRequests.length : f === 'Pending' ? pendingTeamCount : f === 'Approved' ? approvedTeamCount : teamRequests.filter(r => r.status === 'Rejected').length)
                            : (f === 'All' ? requests.length : f === 'Pending' ? requests.filter(r => r.status === 'Pending' || r.status === 'Pending HR').length : f === 'Approved' ? requests.filter(r => r.status === 'Approved').length : requests.filter(r => r.status === 'Rejected').length);

                        return (
                            <TouchableOpacity
                                key={f}
                                style={[styles.filterChip, isSelected && styles.filterChipActive]}
                                onPress={() => setFilter(f)}
                            >
                                <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                                    {f} ({count})
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {/* 4. LEAVE RECORDS LIST */}
                <View className="gap-[10px]">
                    <Text className="text-[11px] font-extrabold tracking-[0.5px] mb-2" style={{ color: colors.textSecondary }}>
                        {viewMode === 'team' ? 'TEAM LEAVE RECORDS' : 'MY LEAVE RECORDS'} ({displayList.length})
                    </Text>

                    {loading && !refreshing ? (
                        <ActivityIndicator size="large" color="#09090b" style={{ marginVertical: 30 }} />
                    ) : displayList.length === 0 ? (
                        <View className="items-center justify-center py-10 rounded-xl border" style={{ backgroundColor: colors.surface, borderColor: colors.border, borderStyle: 'dashed' }}>
                            <Text className="text-[32px] mb-[6px]">📋</Text>
                            <Text className="text-[14px] font-bold" style={{ color: colors.textPrimary }}>No {filter.toLowerCase()} leave records</Text>
                            <Text className="text-[12px] mt-[2px]" style={{ color: colors.textMuted }}>Apply for a leave using the button above.</Text>
                        </View>
                    ) : (
                        displayList.map((rec) => {
                            const statusSt = getStatusStyle(rec.status);
                            const isPending = rec.status === 'Pending' || rec.status === 'Pending HR';
                            return (
                                <TouchableOpacity
                                    key={rec.id}
                                    className="rounded-xl p-[14px] border gap-[6px]" style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                                    onPress={() => {
                                        if (navigation) {
                                            navigation.navigate('LeaveDetail', { leave: rec, user });
                                        }
                                    }}
                                    activeOpacity={0.8}
                                >
                                    <View className="flex-row justify-between items-start">
                                        <View>
                                            <Text className="text-[15px] font-extrabold" style={{ color: colors.textPrimary }}>
                                                {rec.leaveType?.name || rec.leaveTypeName || 'Leave Request'}
                                            </Text>
                                            {rec.user && rec.user.fullName !== user?.fullName && (
                                                <Text className="text-[11px] font-semibold mt-[1px]" style={{ color: colors.textMuted }}>Applicant: {rec.user.fullName}</Text>
                                            )}
                                        </View>
                                        <View style={[styles.statusBadge, { backgroundColor: statusSt.bg }]}>
                                            <Text style={[styles.statusBadgeText, { color: statusSt.text }]}>
                                                {rec.status}
                                            </Text>
                                        </View>
                                    </View>

                                    {/* Dates & duration */}
                                    <View className="flex-row justify-between mt-[2px]">
                                        <Text className="text-[12px] font-semibold" style={{ color: colors.textSecondary }}>
                                            {rec.startDate} to {rec.endDate}
                                        </Text>
                                        <Text className="text-[12px] font-bold" style={{ color: colors.textPrimary }}>
                                            {rec.totalDays} {rec.totalDays === 1 ? 'day' : 'days'}
                                        </Text>
                                    </View>

                                    {/* Reason */}
                                    {rec.reason ? (
                                        <Text className="text-[12px] mt-[2px]" style={{ color: colors.textMuted, fontStyle: 'italic' }} numberOfLines={2}>
                                            "{rec.reason}"
                                        </Text>
                                    ) : null}

                                    {/* Footer / Cancel option */}
                                    <View className="flex-row justify-between items-center pt-[6px] border-t mt-1" style={{ borderColor: colors.borderSubtle }}>
                                        <Text className="text-[10px]" style={{ color: colors.textMuted }}>
                                            Applied on {rec.createdAt ? rec.createdAt.slice(0, 10) : 'Recently'}
                                        </Text>
                                        {isPending && viewMode === 'my' && (
                                            <TouchableOpacity
                                                className="px-2 py-[2px]"
                                                onPress={() => handleCancelRequest(rec.id)}
                                            >
                                                <Text className="text-[#b91c1c] text-[11px] font-bold">Cancel</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </TouchableOpacity>
                            );
                        })
                    )}
                </View>
            </ScrollView>

            {/* APPLY LEAVE MODAL */}
            <Modal
                visible={applyModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setApplyModalVisible(false)}
            >
                <View className="flex-1 justify-center items-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <View className="max-w-110 rounded-[18px] p-5 border" style={{ width: '100%', backgroundColor: colors.surface, borderColor: colors.border }}>
                        <View className="flex-row justify-between items-start">
                            <Text className="text-[18px] font-extrabold" style={{ color: colors.textPrimary }}>Apply For Leave</Text>
                            <TouchableOpacity onPress={() => setApplyModalVisible(false)}>
                                <Text className="text-[18px] font-bold p-1" style={{ color: colors.textMuted }}>✕</Text>
                            </TouchableOpacity>
                        </View>
                        <Text className="text-[12px] mt-[2px] mb-[10px]" style={{ color: colors.textMuted }}>Request time off with manager approval</Text>

                        <ScrollView style={{ maxHeight: 440 }} showsVerticalScrollIndicator={false}>
                            {/* Leave Type Dropdown */}
                            <Text className="text-[11px] font-bold mb-[6px] mt-[10px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>LEAVE TYPE *</Text>
                            <View className="mb-3">
                                <TouchableOpacity
                                    style={[styles.dropdownTrigger, isLeaveTypeDropdownOpen && styles.dropdownTriggerActive]}
                                    onPress={() => setIsLeaveTypeDropdownOpen(!isLeaveTypeDropdownOpen)}
                                    activeOpacity={0.8}
                                >
                                    <View className="flex-1 mr-2">
                                        <Text className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>
                                            {selectedType ? `${selectedType.name} (${selectedType.code})` : 'Select Leave Type...'}
                                        </Text>
                                        {selectedType && (
                                            <Text className="text-[10.5px] mt-[2px]" style={{ color: colors.textMuted }}>
                                                {selectedType.isPaid !== false ? 'Paid Leave' : 'Unpaid'} · Quota: {selectedType.daysPerYear || selectedType.annualQuota || 12} days/yr
                                            </Text>
                                        )}
                                    </View>
                                    <Text className="text-[12px] font-bold" style={{ color: colors.textSecondary }}>{isLeaveTypeDropdownOpen ? '▲' : '▼'}</Text>
                                </TouchableOpacity>

                                {isLeaveTypeDropdownOpen && (
                                    <View className="border border-t max-h-55 overflow-hidden" style={{ backgroundColor: colors.surface, borderColor: colors.border, borderBottomLeftRadius: 10, borderBottomRightRadius: 10 }}>
                                        <ScrollView
                                            className="border border-t max-h-55 overflow-hidden" style={{ backgroundColor: colors.surface, borderColor: colors.border, borderBottomLeftRadius: 10, borderBottomRightRadius: 10 }}
                                            nestedScrollEnabled={true}
                                            showsVerticalScrollIndicator={true}
                                            keyboardShouldPersistTaps="handled"
                                        >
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
                                                            <Text className="text-[10.5px] mt-[2px]" style={{ color: colors.textMuted }}>
                                                                {lt.isPaid !== false ? 'Paid' : 'Unpaid'} · {lt.description || `Annual quota: ${lt.entitlement || lt.quota || 12} days`}
                                                            </Text>
                                                        </View>
                                                        {isSelected && (
                                                            <Text className="text-[14px] font-extrabold ml-2" style={{ color: colors.textPrimary }}>✓</Text>
                                                        )}
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </ScrollView>
                                    </View>
                                )}
                            </View>

                            {/* Policy Limits Summary Badges */}
                            {selectedType && (
                                <View className="flex-row gap-2 mt-[6px] mb-3">
                                    <View className="flex-1 bg-[#f1f5f9] rounded-lg py-[6px] px-2 items-center border border-[#e2e8f0]">
                                        <Text className="text-[9px] font-bold text-[#64748b] uppercase tracking-[0.5px]">BACKDATE</Text>
                                        <Text className="text-[11px] font-bold text-[#0f172a] mt-[2px]">
                                            {selectedType.backdateDays != null && Number(selectedType.backdateDays) > 0
                                                ? `Max ${selectedType.backdateDays}d`
                                                : '0d (None)'}
                                        </Text>
                                    </View>
                                    <View className="flex-1 bg-[#f1f5f9] rounded-lg py-[6px] px-2 items-center border border-[#e2e8f0]">
                                        <Text className="text-[9px] font-bold text-[#64748b] uppercase tracking-[0.5px]">MAX / REQ</Text>
                                        <Text className="text-[11px] font-bold text-[#0f172a] mt-[2px]">
                                            {selectedType.maxDaysPerRequest != null && Number(selectedType.maxDaysPerRequest) > 0
                                                ? `${selectedType.maxDaysPerRequest}d`
                                                : 'No limit'}
                                        </Text>
                                    </View>
                                    <View className="flex-1 bg-[#f1f5f9] rounded-lg py-[6px] px-2 items-center border border-[#e2e8f0]">
                                        <Text className="text-[9px] font-bold text-[#64748b] uppercase tracking-[0.5px]">ADV. NOTICE</Text>
                                        <Text className="text-[11px] font-bold text-[#0f172a] mt-[2px]">
                                            {selectedType.noticeDays != null && Number(selectedType.noticeDays) > 0
                                                ? `${selectedType.noticeDays}d`
                                                : 'None'}
                                        </Text>
                                    </View>
                                </View>
                            )}

                            {/* Dates */}
                            <View className="flex-row gap-2">
                                <View className="flex-1">
                                    <DatePickerField
                                        label="START DATE"
                                        value={startDate}
                                        onChange={(d) => {
                                            setStartDate(d);
                                            if (endDate < d) {
                                                setEndDate(d);
                                                setTotalDays('1');
                                            } else {
                                                setTotalDays(calculateWorkingDays(d, endDate));
                                            }
                                        }}
                                        minDate={minDateForStart}
                                        required={true}
                                    />
                                </View>
                                <View className="flex-1">
                                    <DatePickerField
                                        label="END DATE"
                                        value={endDate}
                                        onChange={(d) => {
                                            setEndDate(d);
                                            setTotalDays(calculateWorkingDays(startDate, d));
                                        }}
                                        minDate={startDate || minDateForStart}
                                        required={true}
                                    />
                                </View>
                            </View>

                            {/* Total Days */}
                            <Text className="text-[11px] font-bold mb-[6px] mt-[10px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>TOTAL WORKING DAYS</Text>
                            <TextInput
                                className="border rounded-lg px-3 py-[9px] text-[13px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary }}
                                value={totalDays}
                                onChangeText={setTotalDays}
                                keyboardType="numeric"
                            />
                            {selectedType?.maxDaysPerRequest != null && Number(selectedType.maxDaysPerRequest) > 0 && (
                                <Text className="text-[11px] text-[#64748b] mb-[10px]" style={{ marginTop: -6 }}>
                                    ℹ️ Policy limit: Max {selectedType.maxDaysPerRequest} day(s) per request
                                </Text>
                            )}

                            {/* Reason */}
                            <Text className="text-[11px] font-bold mb-[6px] mt-[10px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>REASON *</Text>
                            <TextInput
                                style={[styles.input, { height: 60 }]}
                                value={reason}
                                onChangeText={setReason}
                                placeholder="Explain reason for time off..."
                                multiline
                            />

                            {/* Unpaid / Loss of Pay Toggle */}
                            <View className="flex-row justify-between items-center my-[10px] p-[10px] rounded-lg border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                                <Text className="text-[12px] font-semibold flex-1" style={{ color: colors.textPrimary }}>Apply as Loss of Pay (Unpaid Leave)</Text>
                                <Switch
                                    value={isUnpaid}
                                    onValueChange={setIsUnpaid}
                                    trackColor={{ false: '#e4e4e7', true: '#09090b' }}
                                />
                            </View>

                            {/* Attachment Document */}
                            <Text className="text-[11px] font-bold mb-[6px] mt-[10px] tracking-[0.5px]" style={{ color: colors.textSecondary }}>ATTACHMENT (OPTIONAL)</Text>
                            <TouchableOpacity className="border rounded-lg p-3 items-center mb-[10px]" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, borderStyle: 'dashed' }} onPress={handlePickDocument}>
                                <Text className="text-[12px] font-semibold" style={{ color: colors.textSecondary }}>
                                    {attachment ? `📎 ${attachment.name}` : '📁 Upload Certificate / Document'}
                                </Text>
                            </TouchableOpacity>
                        </ScrollView>

                        <View className="flex-row justify-end gap-[10px] mt-[14px]">
                            <TouchableOpacity
                                className="px-[14px] py-[10px] rounded-lg border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                                onPress={() => setApplyModalVisible(false)}
                                disabled={submitting}
                            >
                                <Text className="text-[13px] font-semibold" style={{ color: colors.textPrimary }}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="px-[18px] py-[10px] rounded-lg min-w-[110px] items-center" style={{ backgroundColor: colors.primary }}
                                onPress={handleApplyLeave}
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <Text className="text-[13px] font-bold" style={{ color: colors.primaryText }}>Submit Request</Text>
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
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    topTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    topSub: {
        fontSize: 12,
        color: colors.textMuted,
    },
    policyBtn: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
    },
    policyBtnText: {
        color: '#0f172a',
        fontSize: 12,
        fontWeight: '700',
    },
    applyBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
    },
    applyBtnText: {
        color: colors.primaryText,
        fontSize: 12,
        fontWeight: '700',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        gap: 14,
        paddingBottom: 30,
    },
    sectionHeader: {
        fontSize: 11,
        fontWeight: '800',
        color: colors.textSecondary,
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    balanceScroll: {
        gap: 10,
        paddingVertical: 2,
    },
    balanceCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        padding: 14,
        minWidth: 145,
    },
    balanceCardTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
    },
    balanceType: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textMuted,
        flexShrink: 1,
    },
    balanceCodeBadge: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    balanceCodeText: {
        fontSize: 10,
        fontWeight: '800',
        color: colors.textSecondary,
    },
    balanceNumberRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 4,
        marginVertical: 4,
    },
    balanceNumber: {
        fontSize: 24,
        fontWeight: '800',
        color: '#16a34a',
    },
    balanceUnit: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textMuted,
    },
    balanceSub: {
        fontSize: 10,
        color: colors.textMuted,
    },
    balanceLoadingContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 14,
        paddingHorizontal: 8,
    },
    balanceLoadingText: {
        fontSize: 12,
        color: colors.textMuted,
    },
    viewToggleBar: {
        flexDirection: 'row',
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 10,
        padding: 4,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'stretch',
    },
    toggleBtn: {
        flex: 1,
        paddingVertical: 9,
        paddingHorizontal: 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 8,
    },
    toggleBtnActive: {
        backgroundColor: colors.primary,
    },
    toggleBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    toggleBtnTextActive: {
        color: colors.primaryText,
        fontWeight: '700',
    },
    filterRow: {
        flexDirection: 'row',
        gap: 8,
    },
    filterChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    filterChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    filterChipText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    filterChipTextActive: {
        color: colors.primaryText,
        fontWeight: '700',
    },
    recordsSection: {
        gap: 10,
    },
    emptyCard: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
        backgroundColor: colors.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        borderStyle: 'dashed',
    },
    emptyEmoji: {
        fontSize: 32,
        marginBottom: 6,
    },
    emptyTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    emptySub: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 2,
    },
    recordCard: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 6,
    },
    recordTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    recordType: {
        fontSize: 15,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    applicantName: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textMuted,
        marginTop: 1,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    statusBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    recordDateRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 2,
    },
    recordDates: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    recordDuration: {
        fontSize: 12,
        color: colors.textPrimary,
        fontWeight: '700',
    },
    recordReason: {
        fontSize: 12,
        color: colors.textMuted,
        fontStyle: 'italic',
        marginTop: 2,
    },
    recordFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 6,
        borderTopWidth: 1,
        borderColor: colors.borderSubtle,
        marginTop: 4,
    },
    recordApplied: {
        fontSize: 10,
        color: colors.textMuted,
    },
    cancelLinkBtn: {
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    cancelLinkText: {
        color: '#b91c1c',
        fontSize: 11,
        fontWeight: '700',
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
        borderRadius: 18,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    modalSub: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 2,
        marginBottom: 10,
    },
    closeIcon: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.textMuted,
        padding: 4,
    },
    fieldLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textSecondary,
        marginBottom: 6,
        marginTop: 10,
        letterSpacing: 0.5,
    },
    input: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 13,
        color: colors.textPrimary,
    },
    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 4,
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
    row: {
        flexDirection: 'row',
        gap: 8,
    },
    flex1: {
        flex: 1,
    },
    switchRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginVertical: 10,
        backgroundColor: colors.surfaceSubtle,
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    switchLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
        flex: 1,
    },
    attachBtn: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderStyle: 'dashed',
        borderRadius: 10,
        padding: 12,
        alignItems: 'center',
        marginBottom: 10,
    },
    attachBtnText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    modalActionRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 14,
    },
    modalCancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalCancelText: {
        fontSize: 13,
        color: colors.textPrimary,
        fontWeight: '600',
    },
    modalSubmitBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 10,
        minWidth: 110,
        alignItems: 'center',
    },
    modalSubmitText: {
        color: colors.primaryText,
        fontSize: 13,
        fontWeight: '700',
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
        maxHeight: 220,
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
    managerHubBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginBottom: 14,
        gap: 10,
    },
    managerHubTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
    },
    managerHubSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    managerHubBtn: {
        backgroundColor: '#0f172a',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
    },
    managerHubBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#ffffff',
    },
    policyBadgesRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 6,
        marginBottom: 12,
    },
    policyBadge: {
        flex: 1,
        backgroundColor: '#f1f5f9',
        borderRadius: 8,
        paddingVertical: 6,
        paddingHorizontal: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    policyBadgeLabel: {
        fontSize: 9,
        fontWeight: '700',
        color: '#64748b',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    policyBadgeVal: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0f172a',
        marginTop: 2,
    },
    fieldHint: {
        fontSize: 11,
        color: '#64748b',
        marginTop: -6,
        marginBottom: 10,
    },
});

