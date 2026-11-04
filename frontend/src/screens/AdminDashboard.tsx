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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';
import { colors } from '../constants/theme';

export default function AdminDashboard({ navigation }: { navigation: any }) {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<'approvals' | 'escalations' | 'calendar' | 'tools'>('approvals');

    // Data states
    const [hrInbox, setHrInbox] = useState<any[]>([]);
    const [escalatedList, setEscalatedList] = useState<any[]>([]);
    const [calendarLeaves, setCalendarLeaves] = useState<any[]>([]);

    // Adjust Balance Modal State
    const [adjustModalVisible, setAdjustModalVisible] = useState(false);
    const [targetUserId, setTargetUserId] = useState('');
    const [targetLeaveTypeId, setTargetLeaveTypeId] = useState('');
    const [adjustmentDays, setAdjustmentDays] = useState('');
    const [adjustReason, setAdjustReason] = useState('');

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
            const [hrRes, escRes, calRes] = await Promise.all([
                apiClient.get('/leaves/admin/inbox').catch(() => ({ data: [] })),
                apiClient.get('/leaves/admin/escalations').catch(() => ({ data: [] })),
                apiClient.get('/leaves/team-calendar').catch(() => ({ data: [] })),
            ]);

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

    const handleAdjustBalance = async () => {
        if (!targetUserId || !targetLeaveTypeId || !adjustmentDays) {
            Alert.alert('Missing Field', 'Please provide user ID, leave type ID and day count');
            return;
        }

        try {
            setLoading(true);
            await apiClient.post('/leaves/admin/adjust-balance', {
                userId: targetUserId,
                leaveTypeId: targetLeaveTypeId,
                days: parseFloat(adjustmentDays),
                reason: adjustReason || 'Administrative quota adjustment',
            });
            Alert.alert('Success', 'Employee leave balance adjusted successfully');
            setAdjustModalVisible(false);
            setAdjustmentDays('');
            setAdjustReason('');
            fetchData();
        } catch (err: any) {
            Alert.alert('Adjustment Failed', err.response?.data?.message || 'Server error');
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        await AsyncStorage.multiRemove(['token', 'user']);
        navigation.replace('Login');
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* CLEAN UNCLUTTERED HEADER */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.roleTag}>HR / SUPER ADMIN</Text>
                    <Text style={styles.adminName}>{user?.fullName || 'Admin User'}</Text>
                </View>
                <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
                    <Text style={styles.logoutText}>Sign Out</Text>
                </TouchableOpacity>
            </View>

            {/* DISTINCT WORKSPACE NAVIGATION HUB */}
            <View style={styles.hubContainer}>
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
            </View>

            {/* Segmented Top Bar */}
            <View style={styles.tabBar}>
                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'approvals' && styles.tabItemActive]}
                    onPress={() => setActiveTab('approvals')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'approvals' && styles.tabTextActive]}>
                        HR Inbox ({hrInbox.length})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'escalations' && styles.tabItemActive]}
                    onPress={() => setActiveTab('escalations')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'escalations' && styles.tabTextActive]}>
                        Escalated ({escalatedList.length})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'calendar' && styles.tabItemActive]}
                    onPress={() => setActiveTab('calendar')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'calendar' && styles.tabTextActive]}>
                        All Calendar
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'tools' && styles.tabItemActive]}
                    onPress={() => setActiveTab('tools')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'tools' && styles.tabTextActive]}>
                        Admin Tools
                    </Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#09090b" />}
                showsVerticalScrollIndicator={false}
            >
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#09090b" style={{ marginTop: 40 }} />
                ) : null}

                {/* TAB 1: HR APPROVALS INBOX (L2) */}
                {activeTab === 'approvals' && (
                    <View>
                        <Text style={styles.sectionTitle}>Pending Final HR Sign-Off</Text>
                        {hrInbox.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyText}>No requests awaiting second-layer HR approval.</Text>
                            </View>
                        ) : (
                            hrInbox.map((req) => (
                                <TouchableOpacity
                                    key={req.id}
                                    style={styles.card}
                                    activeOpacity={0.8}
                                    onPress={() => navigation.navigate('LeaveDetail', { leave: req, user })}
                                >
                                    <View style={styles.cardHeader}>
                                        <View>
                                            <Text style={styles.userName}>{req.user?.fullName || 'Employee'}</Text>
                                            <Text style={styles.userMeta}>
                                                {req.user?.department || 'Tech'} • {req.user?.designation || 'Staff'}
                                            </Text>
                                        </View>
                                        <View style={styles.badgePending}>
                                            <Text style={styles.badgeTextPending}>{req.status}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.detailsRow}>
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
                                </TouchableOpacity>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 2: 48H ESCALATIONS */}
                {activeTab === 'escalations' && (
                    <View>
                        <Text style={styles.sectionTitle}>48-Hour Escalated Requests</Text>
                        {escalatedList.length === 0 ? (
                            <View style={styles.emptyCard}>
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

                {/* TAB 3: ALL LEAVE CALENDAR */}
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

                        <Text style={styles.sectionTitle}>Company Schedule (Current Month)</Text>
                        {calendarLeaves.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyText}>No scheduled leaves found for this period.</Text>
                            </View>
                        ) : (
                            calendarLeaves.map((item, idx) => (
                                <View key={item.id || idx} style={styles.calCard}>
                                    <View style={styles.calDateCol}>
                                        <Text style={styles.calDateText}>{item.startDate.slice(8, 10)}</Text>
                                        <Text style={styles.calMonthText}>DAY</Text>
                                    </View>
                                    <View style={styles.calInfoCol}>
                                        <Text style={styles.calName}>{item.employeeName}</Text>
                                        <Text style={styles.calMeta}>
                                            {item.department} • {item.leaveTypeName} ({item.sessionType})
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

                {/* TAB 4: ADMIN TOOLS */}
                {activeTab === 'tools' && (
                    <View>
                        <Text style={styles.sectionTitle}>Administrative Functions</Text>
                        <View style={styles.toolsGrid}>
                            <TouchableOpacity
                                style={styles.toolTile}
                                onPress={() => setAdjustModalVisible(true)}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.toolIcon}>⚖️</Text>
                                <Text style={styles.toolTitle}>Adjust Balance</Text>
                                <Text style={styles.toolSub}>Credit or debit employee leave quota</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.toolTile}
                                onPress={() => Alert.alert('Apply on Behalf', 'Feature wired to POST /leaves/admin/apply')}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.toolIcon}>✍️</Text>
                                <Text style={styles.toolTitle}>Apply on Behalf</Text>
                                <Text style={styles.toolSub}>Submit direct offline application</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            </ScrollView>

            {/* ADJUST BALANCE MODAL */}
            <Modal visible={adjustModalVisible} animationType="fade" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Adjust Leave Balance</Text>

                        <Text style={styles.fieldLabel}>EMPLOYEE USER ID (UUID)</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g. 1a2b3c4d-..."
                            placeholderTextColor="#a1a1aa"
                            value={targetUserId}
                            onChangeText={setTargetUserId}
                        />

                        <Text style={styles.fieldLabel}>LEAVE TYPE ID (UUID)</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g. 5e6f7g8h-..."
                            placeholderTextColor="#a1a1aa"
                            value={targetLeaveTypeId}
                            onChangeText={setTargetLeaveTypeId}
                        />

                        <Text style={styles.fieldLabel}>DAYS TO ADJUST (+ OR -)</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g. 2.5 or -1"
                            placeholderTextColor="#a1a1aa"
                            keyboardType="numeric"
                            value={adjustmentDays}
                            onChangeText={setAdjustmentDays}
                        />

                        <Text style={styles.fieldLabel}>REASON / AUDIT NOTE</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="Reason for adjustment"
                            placeholderTextColor="#a1a1aa"
                            value={adjustReason}
                            onChangeText={setAdjustReason}
                        />

                        <View style={styles.modalBtnRow}>
                            <TouchableOpacity
                                style={[styles.modalBtn, { backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.border }]}
                                onPress={() => setAdjustModalVisible(false)}
                            >
                                <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                                onPress={handleAdjustBalance}
                            >
                                <Text style={{ color: '#ffffff', fontWeight: '700' }}>Save Quota</Text>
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
        flexDirection: 'row',
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 8,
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
        fontSize: 12,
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
        fontSize: 10,
        fontWeight: '700',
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
});
