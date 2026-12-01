import React, { useState, useEffect, useMemo } from 'react';
import {
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
    TextInput,
    Switch
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import * as DocumentPicker from 'expo-document-picker';
import { uploadLeaveAttachment } from '../../api/client';
import { colors } from '../../constants/theme';
import DatePickerField from '../../components/DatePickerField';
import { unregisterPushNotificationsAsync } from '../../utils/notifications';

export default function EmployeeDashboard({ navigation }: { navigation: any }) {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Data
    const [balances, setBalances] = useState<any[]>([]);
    const [requests, setRequests] = useState<any[]>([]);
    const [leaveTypes, setLeaveTypes] = useState<any[]>([]);

    // Apply Form State
    const [selectedTypeId, setSelectedTypeId] = useState('');
    const [isLeaveTypeDropdownOpen, setIsLeaveTypeDropdownOpen] = useState(false);
    const [startDate, setStartDate] = useState('2026-11-02');
    const [endDate, setEndDate] = useState('2026-11-03');
    const [totalDays, setTotalDays] = useState('2');
    const [reason, setReason] = useState('');
    const [isUnpaid, setIsUnpaid] = useState(false);
    const [attachment, setAttachment] = useState<any>(null);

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
            const [balRes, reqRes, typesRes] = await Promise.all([
                apiClient.get('/leaves/balances').catch(() => ({ data: [] })),
                apiClient.get('/leaves/requests').catch(() => ({ data: [] })),
                apiClient.get('/leaves/types').catch(() => ({ data: [] })),
            ]);
            setBalances(Array.isArray(balRes.data) ? balRes.data : []);
            setRequests(Array.isArray(reqRes.data) ? reqRes.data : []);
            const types = Array.isArray(typesRes.data) ? typesRes.data : [];
            setLeaveTypes(types);
            if (types.length > 0 && !selectedTypeId) setSelectedTypeId(types[0].id);
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to load data');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const handleApply = async () => {
        if (!selectedTypeId || !reason.trim()) {
            Alert.alert('Missing Field', 'Please select a leave type and provide a reason');
            return;
        }

        try {
            setLoading(true);
            let attachmentUrl: string | undefined = undefined;
            if (attachment) {
                attachmentUrl = await uploadLeaveAttachment(attachment);
            }
            const res = await apiClient.post('/leaves/apply', {
                leaveTypeId: selectedTypeId,
                startDate,
                endDate,
                totalDays: parseFloat(totalDays) || 1,
                sessionType: 'Full Day',
                reason,
                isUnpaid,
                attachmentUrl,
            });
            Alert.alert('Success', res.data?.message || 'Leave applied successfully');
            setReason('');
            fetchData();
        } catch (err: any) {
            Alert.alert('Apply Failed', err.response?.data?.message || 'Server error');
            setLoading(false);
        }
    };

    const handleCancel = async (id: string) => {
        try {
            setLoading(true);
            await apiClient.post(`/leaves/${id}/cancel`);
            Alert.alert('Cancelled', 'Leave request cancelled successfully');
            fetchData();
        } catch (err: any) {
            Alert.alert('Cancel Failed', err.response?.data?.message || 'Could not cancel');
            setLoading(false);
        }
    };

    const handleResubmit = async (id: string) => {
        try {
            setLoading(true);
            await apiClient.post(`/leaves/${id}/resubmit`, {
                leaveTypeId: selectedTypeId,
                startDate,
                endDate,
                totalDays: parseFloat(totalDays) || 1,
                sessionType: 'Full Day',
                reason: reason || 'Updated clarification',
                isUnpaid,
            });
            Alert.alert('Resubmitted', 'Leave request updated and re-sent to manager');
            fetchData();
        } catch (err: any) {
            Alert.alert('Resubmit Failed', err.response?.data?.message || 'Error resubmitting');
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        await unregisterPushNotificationsAsync();
        await AsyncStorage.multiRemove(['token', 'user']);
        navigation.replace('Login');
    };

    const handlePickDocument = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['application/pdf', 'image/*'],
                copyToCacheDirectory: true,
            });
            if (!result.canceled && result.assets?.[0]) {
                setAttachment(result.assets[0]);
            }
        } catch {
            Alert.alert('Error', 'Failed to pick file');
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
            }
        }
    }, [minDateForStart, startDate, endDate]);

    return (
        <SafeAreaView className="flex-1" style={inlineStyles.safeArea}>
            {/* CLEAN UNCLUTTERED HEADER */}
            <View className="flex-row justify-between items-center px-[20px] py-[16px] border-b" style={inlineStyles.header}>
                <View>
                    <Text className="text-[11px] font-bold tracking-[0.8px]" style={inlineStyles.roleTag}>EMPLOYEE PORTAL</Text>
                    <Text className="text-[18px] font-extrabold mt-[2px]" style={inlineStyles.userName}>{user?.fullName || 'Employee'}</Text>
                    <Text className="text-[12px] mt-[1px]" style={inlineStyles.deptText}>{user?.department} • {user?.designation}</Text>
                </View>
                <TouchableOpacity className="px-[12px] py-[8px] rounded-[8px] border" style={inlineStyles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
                    <Text className="text-[12px] font-semibold" style={inlineStyles.logoutText}>Sign Out</Text>
                </TouchableOpacity>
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
                {/* 1. DISTINCT WORKSPACE NAVIGATION HUB */}
                <View className="mb-[24px]">
                    <Text className="text-[11px] font-bold tracking-[0.8px] mb-[10px]" style={inlineStyles.sectionSubtitle}>WORKSPACE APPS</Text>
                    <View className="flex-row gap-[12px]">
                        <TouchableOpacity
                            className="flex-1 rounded-[14px] p-[14px] border items-center" style={inlineStyles.navCard}
                            onPress={() => navigation.navigate('KanbanBoard')}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[22px] mb-[6px]">📋</Text>
                            <Text className="text-[13px] font-bold" style={inlineStyles.navTitle}>Kanban</Text>
                            <Text className="text-[10px] mt-[2px]" style={inlineStyles.navSub}>Tasks & Board</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            className="flex-1 rounded-[14px] p-[14px] border items-center" style={inlineStyles.navCard}
                            onPress={() => navigation.navigate('TeamLeaveCalendar')}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[22px] mb-[6px]">👥</Text>
                            <Text className="text-[13px] font-bold" style={inlineStyles.navTitle}>Team Leaves</Text>
                            <Text className="text-[10px] mt-[2px]" style={inlineStyles.navSub}>Who's Away</Text>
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
                </View>

                {/* 2. BALANCES OVERVIEW */}
                <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>Leave Balances</Text>
                <View className="flex-row gap-[10px] mb-[24px]">
                    {balances.map((b) => (
                        <View key={b.id || b.leaveTypeCode} className="flex-1 rounded-[14px] p-[14px] border" style={inlineStyles.balanceCard}>
                            <Text className="text-[12px] font-bold" style={inlineStyles.balCode}>{b.leaveTypeCode}</Text>
                            <Text className="text-[24px] font-extrabold my-[4px]" style={inlineStyles.balAvail}>{b.available ?? 0}</Text>
                            <Text className="text-[11px] mb-[8px]" style={inlineStyles.balSub}>Available Days</Text>
                            <View className="gap-[3px] border-t pt-[8px]" style={inlineStyles.balRow}>
                                <Text className="text-[10px]" style={inlineStyles.balDetail}>Allocated: {b.allocated}</Text>
                                <Text className="text-[10px]" style={inlineStyles.balDetail}>Used: {b.consumed}</Text>
                                <Text className={["text-[10px]", "text-[#b45309]"].filter(Boolean).join(' ')} style={[inlineStyles.balDetail, undefined].filter(Boolean)}>Pending: {b.pending}</Text>
                            </View>
                        </View>
                    ))}
                </View>

                {/* 3. APPLY LEAVE FORM */}
                <View className="rounded-[16px] p-[18px] border" style={inlineStyles.formCard}>
                    <Text className="text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]" style={inlineStyles.sectionTitle}>Apply for Leave</Text>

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
                                minDate={minDateForStart}
                                required={true}
                            />
                        </View>
                        <View className="flex-1">
                            <DatePickerField
                                label="TO DATE"
                                value={endDate}
                                onChange={setEndDate}
                                minDate={startDate || minDateForStart}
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
                                placeholder="1"
                                placeholderTextColor="#a1a1aa"
                            />
                        </View>
                    </View>

                    <Text className="text-[11px] font-bold mb-[6px] mt-[10px] tracking-[0.5px]" style={inlineStyles.fieldLabel}>REASON / REMARKS</Text>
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

                    {/* File Attachment */}
                    {attachment ? (
                        <View className="border rounded-[10px] p-[12px] mb-[12px]" style={inlineStyles.attachmentInfo}>
                            <Text className="text-[12px] font-semibold" style={{ color: colors.textPrimary }}>
                                📎 {attachment.name}
                            </Text>
                            <TouchableOpacity onPress={() => setAttachment(null)}>
                                <Text className="text-[#b91c1c] text-[11px] font-bold mt-[4px]">
                                    Remove Attachment
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <TouchableOpacity className="border rounded-[10px] p-[12px] items-center mt-[4px]" style={inlineStyles.attachBtn} onPress={handlePickDocument} activeOpacity={0.7}>
                            <Text className="font-semibold text-[12px]" style={inlineStyles.attachBtnText}>📎 Attach Document / Medical Certificate</Text>
                        </TouchableOpacity>
                    )}

                    <TouchableOpacity
                        className="py-[14px] rounded-[12px] items-center mt-[14px]" style={inlineStyles.submitBtn}
                        onPress={handleApply}
                        disabled={loading}
                        activeOpacity={0.8}
                    >
                        {loading ? (
                            <ActivityIndicator color="#ffffff" />
                        ) : (
                            <Text className="font-bold text-[14px]" style={inlineStyles.btnText}>Submit Leave Application</Text>
                        )}
                    </TouchableOpacity>
                </View>

                {/* 4. MY LEAVE REQUESTS */}
                <Text className={["text-[16px] font-extrabold mb-[12px] tracking-[-0.2px]", "mt-[24px]"].filter(Boolean).join(' ')} style={[inlineStyles.sectionTitle, undefined].filter(Boolean)}>Recent Leave Requests</Text>
                {requests.length === 0 ? (
                    <View className="p-[24px] rounded-[12px] border items-center" style={inlineStyles.emptyCard}>
                        <Text className="text-[13px]" style={inlineStyles.emptyText}>No submitted leave requests yet.</Text>
                    </View>
                ) : (
                    requests.map((r) => (
                        <TouchableOpacity
                            key={r.id}
                            className="rounded-[14px] p-[16px] mb-[12px] border" style={inlineStyles.reqCard}
                            activeOpacity={0.7}
                            onPress={() => navigation.navigate('LeaveDetail', { leave: r, user })}
                        >
                            <View className="flex-row justify-between items-start">
                                <View>
                                    <Text className="text-[15px] font-bold" style={inlineStyles.reqType}>
                                        {r.leaveType?.name || r.leaveTypeName || 'Leave'}
                                    </Text>
                                    <Text className="text-[12px] mt-[3px]" style={inlineStyles.reqDates}>
                                        {r.startDate} to {r.endDate} • {r.totalDays} day(s)
                                    </Text>
                                </View>
                                <View className={["px-[8px] py-[4px] rounded-[8px]", ''].filter(Boolean).join(' ')} style={[undefined, getBadgeStyle(r.status)].filter(Boolean)}>
                                    <Text className={["text-[11px] font-bold", ''].filter(Boolean).join(' ')} style={[undefined, getBadgeTextStyle(r.status)].filter(Boolean)}>
                                        {r.status}
                                    </Text>
                                </View>
                            </View>
                            {r.reason ? <Text className="text-[13px] italic my-[8px]" style={inlineStyles.reqReason}>"{r.reason}"</Text> : null}

                            <View className="flex-row justify-between items-center mt-[10px] border-t pt-[10px]" style={inlineStyles.cardBottomRow}>
                                <Text className="text-[12px] font-semibold" style={inlineStyles.viewTimelineText}>View details & timeline →</Text>

                                <View className="flex-row gap-[8px]">
                                    {r.status === 'Pending' && (
                                        <TouchableOpacity
                                            className="bg-[#fef2f2] border border-[#fca5a5] px-[12px] py-[6px] rounded-[8px]"
                                            onPress={(e) => { e.stopPropagation?.(); handleCancel(r.id); }}
                                            activeOpacity={0.7}
                                        >
                                            <Text className="text-[#991b1b] text-[11px] font-bold">Cancel</Text>
                                        </TouchableOpacity>
                                    )}
                                    {r.status === 'Returned' && (
                                        <TouchableOpacity
                                            className="px-[12px] py-[6px] rounded-[8px]" style={inlineStyles.resubmitBtn}
                                            onPress={(e) => { e.stopPropagation?.(); handleResubmit(r.id); }}
                                            activeOpacity={0.7}
                                        >
                                            <Text className="text-[#ffffff] text-[11px] font-bold">Edit</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        </TouchableOpacity>
                    ))
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const getBadgeStyle = (status: string) => {
    switch (status) {
        case 'Approved':
            return { backgroundColor: '#18181b', borderWidth: 0 };
        case 'Pending':
        case 'Pending HR':
            return { backgroundColor: '#f4f4f5', borderWidth: 1, borderColor: '#e4e4e7' };
        case 'Returned':
            return { backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fcd34d' };
        case 'Rejected':
        case 'Cancelled':
            return { backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fca5a5' };
        default:
            return { backgroundColor: '#f4f4f5', borderWidth: 1, borderColor: '#e4e4e7' };
    }
};

const getBadgeTextStyle = (status: string) => {
    switch (status) {
        case 'Approved':
            return { color: '#ffffff' };
        case 'Returned':
            return { color: '#92400e' };
        case 'Rejected':
        case 'Cancelled':
            return { color: '#991b1b' };
        default:
            return { color: '#18181b' };
    }
};

const inlineStyles: Record<string, any> = {
    "safeArea": { backgroundColor: colors.background },
    "header": { backgroundColor: colors.surface, borderColor: colors.border },
    "roleTag": { color: colors.textSecondary },
    "userName": { color: colors.textPrimary },
    "deptText": { color: colors.textMuted },
    "logoutBtn": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "logoutText": { color: colors.textPrimary },
    "container": { backgroundColor: colors.background },
    "sectionSubtitle": { color: colors.textMuted },
    "navCard": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "navTitle": { color: colors.textPrimary },
    "navSub": { color: colors.textMuted },
    "sectionTitle": { color: colors.textPrimary },
    "balanceCard": { backgroundColor: colors.surface, borderColor: colors.border },
    "balCode": { color: colors.textSecondary },
    "balAvail": { color: colors.textPrimary },
    "balSub": { color: colors.textMuted },
    "balRow": { borderColor: colors.borderSubtle },
    "balDetail": { color: colors.textSecondary },
    "formCard": { backgroundColor: colors.surface, borderColor: colors.border },
    "fieldLabel": { color: colors.textSecondary },
    "chip": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "chipActive": { backgroundColor: colors.primary, borderColor: colors.primary },
    "chipText": { color: colors.textSecondary },
    "input": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.textPrimary },
    "switchLabel": { color: colors.textSecondary },
    "submitBtn": { backgroundColor: colors.primary },
    "btnText": { color: colors.primaryText },
    "attachmentInfo": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "attachBtn": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "attachBtnText": { color: colors.textPrimary },
    "emptyCard": { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
    "emptyText": { color: colors.textMuted },
    "reqCard": { backgroundColor: colors.surface, borderColor: colors.border },
    "reqType": { color: colors.textPrimary },
    "reqDates": { color: colors.textMuted },
    "reqReason": { color: colors.textSecondary },
    "cardBottomRow": { borderColor: colors.borderSubtle },
    "viewTimelineText": { color: colors.textSecondary },
    "resubmitBtn": { backgroundColor: colors.primary },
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
