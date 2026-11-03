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
    Modal,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';

export default function AdminDashboard({ navigation }: { navigation: any }) {
    const [user, setUser] = useState<any>(null);
    const [activeTab, setActiveTab] = useState<'approvals' | 'escalations' | 'calendar' | 'tools'>('approvals');
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Data states
    const [hrInbox, setHrInbox] = useState<any[]>([]);
    const [escalatedList, setEscalatedList] = useState<any[]>([]);
    const [calendarLeaves, setCalendarLeaves] = useState<any[]>([]);

    // Modal states
    const [adjustModalVisible, setAdjustModalVisible] = useState(false);
    const [targetUserId, setTargetUserId] = useState('');
    const [targetLeaveTypeId, setTargetLeaveTypeId] = useState('');
    const [adjustmentDays, setAdjustmentDays] = useState('1');
    const [adjustmentReason, setAdjustmentReason] = useState('');

    useEffect(() => {
        loadUserProfile();
        fetchDashboardData();
    }, []);

    const loadUserProfile = async () => {
        try {
            const storedUser = await AsyncStorage.getItem('user');
            if (storedUser) setUser(JSON.parse(storedUser));
        } catch (e) {
            console.error('Failed to parse user profile', e);
        }
    };

    const fetchDashboardData = async () => {
        try {
            setLoading(true);
            const [hrRes, escRes, calRes] = await Promise.all([
                apiClient.get('/leaves/hr-inbox').catch(() => ({ data: [] })),
                apiClient.get('/leaves/escalated-inbox').catch(() => ({ data: [] })),
                apiClient.get('/calendar/team-leave-calendar?startDate=2026-10-01&endDate=2026-10-31').catch(() => ({ data: [] })),
            ]);

            setHrInbox(Array.isArray(hrRes.data) ? hrRes.data : []);
            setEscalatedList(Array.isArray(escRes.data) ? escRes.data : []);
            setCalendarLeaves(Array.isArray(calRes.data) ? calRes.data : []);
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to fetch admin data');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        fetchDashboardData();
    };

    const handleHrReview = async (id: string, action: 'Approved' | 'Rejected') => {
        try {
            setLoading(true);
            await apiClient.post(`/leaves/${id}/hr-review`, {
                action,
                comments: `HR ${action} via Mobile Admin Console`,
            });
            Alert.alert('Success', `Leave request has been marked as ${action}`);
            fetchDashboardData();
        } catch (err: any) {
            Alert.alert('Action Failed', err.response?.data?.message || 'Failed to review request');
            setLoading(false);
        }
    };

    const handleAdjustBalance = async () => {
        if (!targetUserId || !targetLeaveTypeId || !adjustmentReason) {
            Alert.alert('Missing Fields', 'Please fill in all adjustment fields');
            return;
        }

        try {
            setLoading(true);
            await apiClient.post('/leaves/admin/adjust-balance', {
                userId: targetUserId,
                leaveTypeId: targetLeaveTypeId,
                adjustmentDays: parseFloat(adjustmentDays) || 0,
                reason: adjustmentReason,
            });
            Alert.alert('Success', 'Employee leave balance adjusted successfully');
            setAdjustModalVisible(false);
            setAdjustmentReason('');
            fetchDashboardData();
        } catch (err: any) {
            Alert.alert('Adjustment Failed', err.response?.data?.message || 'Server error');
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        await AsyncStorage.multiRemove(['token', 'user']);
        navigation.replace('Login');
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <View>
                    <Text style={styles.roleTag}>HR / SUPER ADMIN</Text>
                    <Text style={styles.adminName}>{user?.fullName || 'Admin User'}</Text>
                </View>
                <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                    <Text style={styles.logoutText}>Sign Out</Text>
                </TouchableOpacity>
            </View>

            {/* Segmented Top Bar */}
            <View style={styles.tabBar}>
                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'approvals' && styles.tabItemActive]}
                    onPress={() => setActiveTab('approvals')}
                >
                    <Text style={[styles.tabText, activeTab === 'approvals' && styles.tabTextActive]}>
                        HR Inbox ({hrInbox.length})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'escalations' && styles.tabItemActive]}
                    onPress={() => setActiveTab('escalations')}
                >
                    <Text style={[styles.tabText, activeTab === 'escalations' && styles.tabTextActive]}>
                        48h Escalated ({escalatedList.length})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'calendar' && styles.tabItemActive]}
                    onPress={() => setActiveTab('calendar')}
                >
                    <Text style={[styles.tabText, activeTab === 'calendar' && styles.tabTextActive]}>
                        All Calendar
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'tools' && styles.tabItemActive]}
                    onPress={() => setActiveTab('tools')}
                >
                    <Text style={[styles.tabText, activeTab === 'tools' && styles.tabTextActive]}>
                        Admin Tools
                    </Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
            >
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#6366f1" style={{ marginTop: 40 }} />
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
                                            <Text style={styles.userMeta}>{req.user?.department || 'Tech'} • {req.user?.designation || 'Staff'}</Text>
                                        </View>
                                        <View style={styles.badgePending}>
                                            <Text style={styles.badgeTextPending}>{req.status}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.detailsRow}>
                                        <Text style={styles.detailLabel}>Type: <Text style={styles.detailValue}>{req.leaveType?.name || 'Leave'}</Text></Text>
                                        <Text style={styles.detailLabel}>Days: <Text style={styles.detailValue}>{req.totalDays}</Text></Text>
                                    </View>
                                    <Text style={styles.detailDates}>{req.startDate} → {req.endDate} ({req.sessionType})</Text>
                                    <Text style={styles.reasonText}>"{req.reason}"</Text>

                                    <View style={{ marginBottom: 10, flexDirection: 'row', justifyContent: 'flex-start' }}>
                                        <Text style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: '600' }}>
                                            Tap to view timeline & journey status →
                                        </Text>
                                    </View>

                                    <View style={styles.actionRow}>
                                        <TouchableOpacity
                                            style={[styles.actionBtn, styles.rejectBtn]}
                                            onPress={(e) => { e.stopPropagation?.(); handleHrReview(req.id, 'Rejected'); }}
                                        >
                                            <Text style={styles.btnText}>Reject</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[styles.actionBtn, styles.approveBtn]}
                                            onPress={(e) => { e.stopPropagation?.(); handleHrReview(req.id, 'Approved'); }}
                                        >
                                            <Text style={styles.btnText}>Approve (Final)</Text>
                                        </TouchableOpacity>
                                    </View>
                                </TouchableOpacity>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 2: 48H ESCALATED INBOX */}
                {activeTab === 'escalations' && (
                    <View>
                        <Text style={styles.sectionTitle}>Escalated Due to 48-Hour Manager Timeout</Text>
                        {escalatedList.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyText}>No 48-hour manager timeouts currently escalated.</Text>
                            </View>
                        ) : (
                            escalatedList.map((req) => (
                                <View key={req.id} style={[styles.card, { borderColor: '#ef4444' }]}>
                                    <View style={styles.cardHeader}>
                                        <Text style={styles.userName}>{req.user?.fullName}</Text>
                                        <View style={[styles.badgePending, { backgroundColor: '#7f1d1d' }]}>
                                            <Text style={[styles.badgeTextPending, { color: '#fca5a5' }]}>Escalated</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.detailDates}>{req.startDate} → {req.endDate} ({req.totalDays} days)</Text>
                                    <Text style={styles.reasonText}>Reason: {req.reason}</Text>

                                    <View style={styles.actionRow}>
                                        <TouchableOpacity
                                            style={[styles.actionBtn, styles.rejectBtn]}
                                            onPress={() => handleHrReview(req.id, 'Rejected')}
                                        >
                                            <Text style={styles.btnText}>Reject</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[styles.actionBtn, styles.approveBtn]}
                                            onPress={() => handleHrReview(req.id, 'Approved')}
                                        >
                                            <Text style={styles.btnText}>HR Override & Approve</Text>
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
                        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                            <TouchableOpacity
                                style={{ flex: 1, backgroundColor: '#0284c7', padding: 12, borderRadius: 10, alignItems: 'center' }}
                                onPress={() => navigation.navigate('TeamLeaveCalendar')}
                            >
                                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 12 }}>
                                    📅 Team Leaves Calendar →
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={{ flex: 1, backgroundColor: '#b45309', padding: 12, borderRadius: 10, alignItems: 'center' }}
                                onPress={() => navigation.navigate('CompanyCalendar')}
                            >
                                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 12 }}>
                                    🏛️ Company Offs & Holidays →
                                </Text>
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.sectionTitle}>Company Leave Calendar (Current Month)</Text>
                        {calendarLeaves.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyText}>No scheduled leaves found for this period.</Text>
                            </View>
                        ) : (
                            calendarLeaves.map((item, idx) => (
                                <View key={item.id || idx} style={styles.calCard}>
                                    <View style={styles.calDateCol}>
                                        <Text style={styles.calDateText}>{item.startDate.slice(8, 10)}</Text>
                                        <Text style={styles.calMonthText}>OCT</Text>
                                    </View>
                                    <View style={styles.calInfoCol}>
                                        <Text style={styles.calName}>{item.employeeName}</Text>
                                        <Text style={styles.calMeta}>{item.department} • {item.leaveTypeName} ({item.sessionType})</Text>
                                        <Text style={styles.calDuration}>{item.startDate} to {item.endDate}</Text>
                                    </View>
                                    <View style={[styles.badgePending, item.status === 'Approved' ? { backgroundColor: '#14532d' } : {}]}>
                                        <Text style={[styles.badgeTextPending, item.status === 'Approved' ? { color: '#86efac' } : {}]}>
                                            {item.status}
                                        </Text>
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
                            <TouchableOpacity style={styles.toolTile} onPress={() => setAdjustModalVisible(true)}>
                                <Text style={styles.toolIcon}>⚖️</Text>
                                <Text style={styles.toolTitle}>Adjust Balance</Text>
                                <Text style={styles.toolSub}>Credit or debit employee leave quota</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.toolTile}
                                onPress={() => Alert.alert('Apply on Behalf', 'Feature wired to POST /leaves/admin/apply')}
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
            <Modal visible={adjustModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Adjust Leave Balance</Text>

                        <Text style={styles.fieldLabel}>Employee User ID (UUID)</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g. 1a2b3c4d-..."
                            placeholderTextColor="#64748b"
                            value={targetUserId}
                            onChangeText={setTargetUserId}
                        />

                        <Text style={styles.fieldLabel}>Leave Type ID (UUID)</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g. 5e6f7g8h-..."
                            placeholderTextColor="#64748b"
                            value={targetLeaveTypeId}
                            onChangeText={setTargetLeaveTypeId}
                        />

                        <Text style={styles.fieldLabel}>Days to Adjust (+ or -)</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g. 2.5 or -1"
                            placeholderTextColor="#64748b"
                            keyboardType="numeric"
                            value={adjustmentDays}
                            onChangeText={setAdjustmentDays}
                        />

                        <Text style={styles.fieldLabel}>Reason for Adjustment</Text>
                        <TextInput
                            style={[styles.modalInput, { height: 70 }]}
                            placeholder="e.g. Compensation for off-day work"
                            placeholderTextColor="#64748b"
                            multiline
                            value={adjustmentReason}
                            onChangeText={setAdjustmentReason}
                        />

                        <View style={styles.modalBtnRow}>
                            <TouchableOpacity
                                style={[styles.modalBtn, { backgroundColor: '#334155' }]}
                                onPress={() => setAdjustModalVisible(false)}
                            >
                                <Text style={styles.btnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalBtn, { backgroundColor: '#4f46e5' }]}
                                onPress={handleAdjustBalance}
                            >
                                <Text style={styles.btnText}>Save Adjustment</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#0f172a' },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#1e293b',
        borderBottomWidth: 1,
        borderColor: '#334155',
    },
    roleTag: { fontSize: 11, fontWeight: '700', color: '#818cf8', letterSpacing: 0.8 },
    adminName: { fontSize: 18, fontWeight: 'bold', color: '#fff' },
    logoutBtn: { backgroundColor: '#334155', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
    logoutText: { color: '#f87171', fontSize: 12, fontWeight: '600' },
    tabBar: {
        flexDirection: 'row',
        backgroundColor: '#1e293b',
        borderBottomWidth: 1,
        borderColor: '#334155',
    },
    tabItem: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    tabItemActive: { borderBottomWidth: 2, borderColor: '#6366f1' },
    tabText: { fontSize: 12, color: '#94a3b8', fontWeight: '600' },
    tabTextActive: { color: '#818cf8', fontWeight: 'bold' },
    container: { flex: 1, backgroundColor: '#0f172a' },
    content: { padding: 16, paddingBottom: 40 },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: '#f1f5f9', marginBottom: 12 },
    card: {
        backgroundColor: '#1e293b',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#334155',
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    userName: { fontSize: 16, fontWeight: 'bold', color: '#fff' },
    userMeta: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
    badgePending: { backgroundColor: '#78350f', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
    badgeTextPending: { color: '#fde68a', fontSize: 11, fontWeight: '700' },
    detailsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
    detailLabel: { fontSize: 13, color: '#94a3b8' },
    detailValue: { color: '#f1f5f9', fontWeight: '600' },
    detailDates: { fontSize: 13, color: '#cbd5e1', marginTop: 4 },
    reasonText: { fontSize: 13, color: '#94a3b8', fontStyle: 'italic', marginVertical: 8 },
    actionRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
    actionBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
    rejectBtn: { backgroundColor: '#991b1b' },
    approveBtn: { backgroundColor: '#15803d' },
    btnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
    emptyCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 24, alignItems: 'center' },
    emptyText: { color: '#64748b', fontSize: 14 },
    calCard: {
        backgroundColor: '#1e293b',
        borderRadius: 12,
        padding: 12,
        marginBottom: 8,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#334155',
    },
    calDateCol: {
        backgroundColor: '#334155',
        borderRadius: 8,
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    calDateText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
    calMonthText: { color: '#94a3b8', fontSize: 9, fontWeight: '700' },
    calInfoCol: { flex: 1 },
    calName: { fontSize: 14, fontWeight: 'bold', color: '#fff' },
    calMeta: { fontSize: 12, color: '#94a3b8' },
    calDuration: { fontSize: 11, color: '#64748b', marginTop: 2 },
    toolsGrid: { flexDirection: 'row', gap: 12 },
    toolTile: {
        flex: 1,
        backgroundColor: '#1e293b',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#334155',
    },
    toolIcon: { fontSize: 24, marginBottom: 8 },
    toolTitle: { fontSize: 15, fontWeight: 'bold', color: '#fff' },
    toolSub: { fontSize: 12, color: '#94a3b8', marginTop: 4 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
    modalContent: { backgroundColor: '#1e293b', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#334155' },
    modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff', marginBottom: 16 },
    fieldLabel: { fontSize: 12, color: '#94a3b8', marginBottom: 4, fontWeight: '600' },
    modalInput: {
        backgroundColor: '#0f172a',
        borderWidth: 1,
        borderColor: '#334155',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        color: '#fff',
        marginBottom: 12,
    },
    modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
    modalBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
});
