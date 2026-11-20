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
    Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import * as DocumentPicker from 'expo-document-picker';
import { uploadLeaveAttachment } from '../../api/client';
import { colors } from '../../constants/theme';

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

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* CLEAN UNCLUTTERED HEADER */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.roleTag}>EMPLOYEE PORTAL</Text>
                    <Text style={styles.userName}>{user?.fullName || 'Employee'}</Text>
                    <Text style={styles.deptText}>{user?.department} • {user?.designation}</Text>
                </View>
                <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
                    <Text style={styles.logoutText}>Sign Out</Text>
                </TouchableOpacity>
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
                {/* 1. DISTINCT WORKSPACE NAVIGATION HUB */}
                <View style={styles.navSection}>
                    <Text style={styles.sectionSubtitle}>WORKSPACE APPS</Text>
                    <View style={styles.navRow}>
                        <TouchableOpacity
                            style={styles.navCard}
                            onPress={() => navigation.navigate('KanbanBoard')}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.navIcon}>📋</Text>
                            <Text style={styles.navTitle}>Kanban</Text>
                            <Text style={styles.navSub}>Tasks & Board</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.navCard}
                            onPress={() => navigation.navigate('TeamLeaveCalendar')}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.navIcon}>👥</Text>
                            <Text style={styles.navTitle}>Team Leaves</Text>
                            <Text style={styles.navSub}>Who's Away</Text>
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
                </View>

                {/* 2. BALANCES OVERVIEW */}
                <Text style={styles.sectionTitle}>Leave Balances</Text>
                <View style={styles.balanceGrid}>
                    {balances.map((b) => (
                        <View key={b.id || b.leaveTypeCode} style={styles.balanceCard}>
                            <Text style={styles.balCode}>{b.leaveTypeCode}</Text>
                            <Text style={styles.balAvail}>{b.available ?? 0}</Text>
                            <Text style={styles.balSub}>Available Days</Text>
                            <View style={styles.balRow}>
                                <Text style={styles.balDetail}>Allocated: {b.allocated}</Text>
                                <Text style={styles.balDetail}>Used: {b.consumed}</Text>
                                <Text style={[styles.balDetail, { color: '#b45309' }]}>Pending: {b.pending}</Text>
                            </View>
                        </View>
                    ))}
                </View>

                {/* 3. APPLY LEAVE FORM */}
                <View style={styles.formCard}>
                    <Text style={styles.sectionTitle}>Apply for Leave</Text>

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
                            <Text style={styles.fieldLabel}>FROM DATE</Text>
                            <TextInput
                                style={styles.input}
                                value={startDate}
                                onChangeText={setStartDate}
                                placeholder="YYYY-MM-DD"
                                placeholderTextColor="#a1a1aa"
                            />
                        </View>
                        <View style={styles.flex1}>
                            <Text style={styles.fieldLabel}>TO DATE</Text>
                            <TextInput
                                style={styles.input}
                                value={endDate}
                                onChangeText={setEndDate}
                                placeholder="YYYY-MM-DD"
                                placeholderTextColor="#a1a1aa"
                            />
                        </View>
                        <View style={{ width: 75 }}>
                            <Text style={styles.fieldLabel}>DAYS</Text>
                            <TextInput
                                style={styles.input}
                                value={totalDays}
                                onChangeText={setTotalDays}
                                keyboardType="numeric"
                                placeholder="1"
                                placeholderTextColor="#a1a1aa"
                            />
                        </View>
                    </View>

                    <Text style={styles.fieldLabel}>REASON / REMARKS</Text>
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

                    {/* File Attachment */}
                    {attachment ? (
                        <View style={styles.attachmentInfo}>
                            <Text style={{ fontSize: 12, color: colors.textPrimary, fontWeight: '600' }}>
                                📎 {attachment.name}
                            </Text>
                            <TouchableOpacity onPress={() => setAttachment(null)}>
                                <Text style={{ color: '#b91c1c', fontSize: 11, fontWeight: '700', marginTop: 4 }}>
                                    Remove Attachment
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <TouchableOpacity style={styles.attachBtn} onPress={handlePickDocument} activeOpacity={0.7}>
                            <Text style={styles.attachBtnText}>📎 Attach Document / Medical Certificate</Text>
                        </TouchableOpacity>
                    )}

                    <TouchableOpacity
                        style={styles.submitBtn}
                        onPress={handleApply}
                        disabled={loading}
                        activeOpacity={0.8}
                    >
                        {loading ? (
                            <ActivityIndicator color="#ffffff" />
                        ) : (
                            <Text style={styles.btnText}>Submit Leave Application</Text>
                        )}
                    </TouchableOpacity>
                </View>

                {/* 4. MY LEAVE REQUESTS */}
                <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Recent Leave Requests</Text>
                {requests.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyText}>No submitted leave requests yet.</Text>
                    </View>
                ) : (
                    requests.map((r) => (
                        <TouchableOpacity
                            key={r.id}
                            style={styles.reqCard}
                            activeOpacity={0.7}
                            onPress={() => navigation.navigate('LeaveDetail', { leave: r, user })}
                        >
                            <View style={styles.reqHeader}>
                                <View>
                                    <Text style={styles.reqType}>
                                        {r.leaveType?.name || r.leaveTypeName || 'Leave'}
                                    </Text>
                                    <Text style={styles.reqDates}>
                                        {r.startDate} to {r.endDate} • {r.totalDays} day(s)
                                    </Text>
                                </View>
                                <View style={[styles.statusBadge, getBadgeStyle(r.status)]}>
                                    <Text style={[styles.statusText, getBadgeTextStyle(r.status)]}>
                                        {r.status}
                                    </Text>
                                </View>
                            </View>
                            {r.reason ? <Text style={styles.reqReason}>"{r.reason}"</Text> : null}

                            <View style={styles.cardBottomRow}>
                                <Text style={styles.viewTimelineText}>View details & timeline →</Text>

                                <View style={styles.actionRow}>
                                    {r.status === 'Pending' && (
                                        <TouchableOpacity
                                            style={styles.cancelBtn}
                                            onPress={(e) => { e.stopPropagation?.(); handleCancel(r.id); }}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={styles.cancelBtnText}>Cancel</Text>
                                        </TouchableOpacity>
                                    )}
                                    {r.status === 'Returned' && (
                                        <TouchableOpacity
                                            style={styles.resubmitBtn}
                                            onPress={(e) => { e.stopPropagation?.(); handleResubmit(r.id); }}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={styles.resubmitBtnText}>Edit</Text>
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
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    navSection: {
        marginBottom: 24,
    },
    sectionSubtitle: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textMuted,
        letterSpacing: 0.8,
        marginBottom: 10,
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
    sectionTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: colors.textPrimary,
        marginBottom: 12,
        letterSpacing: -0.2,
    },
    balanceGrid: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 24,
    },
    balanceCard: {
        flex: 1,
        backgroundColor: colors.surface,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
    },
    balCode: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    balAvail: {
        fontSize: 24,
        fontWeight: '800',
        color: colors.textPrimary,
        marginVertical: 4,
    },
    balSub: {
        fontSize: 11,
        color: colors.textMuted,
        marginBottom: 8,
    },
    balRow: {
        gap: 3,
        borderTopWidth: 1,
        borderColor: colors.borderSubtle,
        paddingTop: 8,
    },
    balDetail: {
        fontSize: 10,
        color: colors.textSecondary,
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
    btnText: {
        color: colors.primaryText,
        fontWeight: '700',
        fontSize: 14,
    },
    attachmentInfo: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 12,
        marginBottom: 12,
    },
    attachBtn: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 12,
        alignItems: 'center',
        marginTop: 4,
    },
    attachBtnText: {
        color: colors.textPrimary,
        fontWeight: '600',
        fontSize: 12,
    },
    emptyCard: {
        backgroundColor: colors.surfaceSubtle,
        padding: 24,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
    },
    emptyText: {
        color: colors.textMuted,
        fontSize: 13,
    },
    reqCard: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    reqHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    reqType: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    reqDates: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 3,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    statusText: {
        fontSize: 11,
        fontWeight: '700',
    },
    reqReason: {
        fontSize: 13,
        color: colors.textSecondary,
        fontStyle: 'italic',
        marginVertical: 8,
    },
    cardBottomRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 10,
        borderTopWidth: 1,
        borderColor: colors.borderSubtle,
        paddingTop: 10,
    },
    viewTimelineText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    actionRow: {
        flexDirection: 'row',
        gap: 8,
    },
    cancelBtn: {
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fca5a5',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    cancelBtnText: {
        color: '#991b1b',
        fontSize: 11,
        fontWeight: '700',
    },
    resubmitBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    resubmitBtnText: {
        color: '#ffffff',
        fontSize: 11,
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
});
