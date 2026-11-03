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
import apiClient from '../api/client';

export default function ManagerDashboard({ navigation }: { navigation: any }) {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<'inbox' | 'calendar' | 'apply'>('inbox');

    // Data
    const [inbox, setInbox] = useState<any[]>([]);
    const [teamCalendar, setTeamCalendar] = useState<any[]>([]);

    // Return Modal
    const [returnModalVisible, setReturnModalVisible] = useState(false);
    const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
    const [returnComments, setReturnComments] = useState('');

    // Leave Application State
    const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
    const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
    const [startDate, setStartDate] = useState('2026-11-02');
    const [endDate, setEndDate] = useState('2026-11-03');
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
            const [inboxRes, calRes, typesRes] = await Promise.all([
                apiClient.get('/approvals/inbox').catch(() => ({ data: [] })),
                apiClient.get('/calendar/team-leave-calendar?startDate=2026-10-01&endDate=2026-10-31').catch(() => ({ data: [] })),
                apiClient.get('/leaves/types').catch(() => ({ data: [] })),
            ]);
            setInbox(Array.isArray(inboxRes.data) ? inboxRes.data : []);
            setTeamCalendar(Array.isArray(calRes.data) ? calRes.data : []);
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

    const handleApply = async () => {
        if (!selectedTypeId || !reason.trim()) {
            Alert.alert('Missing Field', 'Please select a leave type and provide a reason');
            return;
        }

        try {
            setLoading(true);
            const res = await apiClient.post('/leaves/apply', {
                leaveTypeId: selectedTypeId,
                startDate: startDate || '2026-11-02',
                endDate: endDate || '2026-11-03',
                totalDays: parseFloat(totalDays) || 1,
                sessionType: 'Full Day',
                reason,
                isUnpaid,
            });
            Alert.alert('Success', res.data?.message || 'Leave applied and routed directly to Admin for approval!');
            setReason('');
            fetchData();
        } catch (err: any) {
            Alert.alert('Apply Failed', err.response?.data?.message || 'Server error');
        } finally {
            setLoading(false);
        }
    };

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

    const handleLogout = async () => {
        await AsyncStorage.multiRemove(['token', 'user']);
        navigation.replace('Login');
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <View>
                    <Text style={styles.roleTag}>REPORTING MANAGER</Text>
                    <Text style={styles.userName}>{user?.fullName || 'Manager'}</Text>
                    <Text style={styles.deptText}>{user?.department} • Team Approver</Text>
                </View>
                <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                    <Text style={styles.logoutText}>Sign Out</Text>
                </TouchableOpacity>
            </View>

            {/* Segmented Top Bar */}
            <View style={styles.tabBar}>
                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'inbox' && styles.tabItemActive]}
                    onPress={() => setActiveTab('inbox')}
                >
                    <Text style={[styles.tabText, activeTab === 'inbox' && styles.tabTextActive]}>
                        Approvals ({inbox.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'calendar' && styles.tabItemActive]}
                    onPress={() => setActiveTab('calendar')}
                >
                    <Text style={[styles.tabText, activeTab === 'calendar' && styles.tabTextActive]}>
                        Calendar ({teamCalendar.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabItem, activeTab === 'apply' && styles.tabItemActive]}
                    onPress={() => setActiveTab('apply')}
                >
                    <Text style={[styles.tabText, activeTab === 'apply' && styles.tabTextActive]}>
                        Apply Leave
                    </Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} tintColor="#fff" />}
            >
                {loading && !refreshing ? <ActivityIndicator size="large" color="#6366f1" style={{ marginVertical: 20 }} /> : null}

                {/* TAB 1: PENDING INBOX */}
                {activeTab === 'inbox' && (
                    <View>
                        <Text style={styles.sectionTitle}>Direct Report Leave Requests</Text>
                        {inbox.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyText}>All caught up! No pending leave requests.</Text>
                            </View>
                        ) : (
                            inbox.map((req) => (
                                <TouchableOpacity
                                    key={req.id}
                                    style={styles.card}
                                    activeOpacity={0.8}
                                    onPress={() => navigation.navigate('LeaveDetail', { leave: req, user })}
                                >
                                    <View style={styles.cardTop}>
                                        <View>
                                            <Text style={styles.empName}>{req.user?.fullName || 'Employee'}</Text>
                                            <Text style={styles.empMeta}>{req.user?.designation} • {req.user?.department}</Text>
                                        </View>
                                        <View style={styles.statusBadge}>
                                            <Text style={styles.statusBadgeText}>{req.status}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.detailBox}>
                                        <Text style={styles.detailType}>
                                            {req.leaveType?.name || 'Leave'} ({req.totalDays} day{req.totalDays > 1 ? 's' : ''})
                                        </Text>
                                        <Text style={styles.detailDates}>{req.startDate} → {req.endDate} ({req.sessionType})</Text>
                                        <Text style={styles.detailReason}>"{req.reason}"</Text>
                                    </View>

                                    <View style={{ marginBottom: 10, flexDirection: 'row', justifyContent: 'flex-start' }}>
                                        <Text style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: '600' }}>
                                            Tap to view timeline & journey status →
                                        </Text>
                                    </View>

                                    {/* Action Buttons: Approve / Return / Reject */}
                                    <View style={styles.actionRow}>
                                        <TouchableOpacity
                                            style={[styles.actionBtn, styles.rejectBtn]}
                                            onPress={(e) => { e.stopPropagation?.(); handleManagerReview(req.id, 'Rejected'); }}
                                        >
                                            <Text style={styles.btnText}>Reject</Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={[styles.actionBtn, styles.returnBtn]}
                                            onPress={(e) => {
                                                e.stopPropagation?.();
                                                setSelectedReqId(req.id);
                                                setReturnModalVisible(true);
                                            }}
                                        >
                                            <Text style={styles.btnText}>Return</Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={[styles.actionBtn, styles.approveBtn]}
                                            onPress={(e) => { e.stopPropagation?.(); handleManagerReview(req.id, 'Approved'); }}
                                        >
                                            <Text style={styles.btnText}>Forward to HR</Text>
                                        </TouchableOpacity>
                                    </View>
                                </TouchableOpacity>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 2: TEAM CALENDAR */}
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
                        <Text style={styles.sectionTitle}>Recent Team Leaves</Text>
                        {teamCalendar.map((item, idx) => (
                            <View key={item.id || idx} style={styles.calCard}>
                                <View style={styles.calDateCol}>
                                    <Text style={styles.calDateText}>{item.startDate.slice(8, 10)}</Text>
                                    <Text style={styles.calMonthText}>OCT</Text>
                                </View>
                                <View style={styles.calInfoCol}>
                                    <Text style={styles.calName}>{item.employeeName}</Text>
                                    <Text style={styles.calMeta}>{item.department} • {item.leaveTypeName}</Text>
                                    <Text style={styles.calDuration}>{item.startDate} to {item.endDate} ({item.sessionType})</Text>
                                </View>
                                <View style={[styles.statusBadge, item.status === 'Approved' ? { backgroundColor: '#14532d' } : {}]}>
                                    <Text style={[styles.statusBadgeText, item.status === 'Approved' ? { color: '#86efac' } : {}]}>
                                        {item.status}
                                    </Text>
                                </View>
                            </View>
                        ))}
                    </View>
                )}

                {/* TAB 3: APPLY FOR LEAVE (DIRECT TO ADMIN) */}
                {activeTab === 'apply' && (
                    <View style={styles.formCard}>
                        <Text style={styles.sectionTitle}>Apply for Leave (Direct to Admin)</Text>

                        {/* Type selector */}
                        <Text style={styles.fieldLabel}>LEAVE TYPE</Text>
                        <View style={styles.chipRow}>
                            {leaveTypes.map((t) => (
                                <TouchableOpacity
                                    key={t.id}
                                    style={[styles.chip, selectedTypeId === t.id && styles.chipActive]}
                                    onPress={() => setSelectedTypeId(t.id)}
                                >
                                    <Text style={[styles.chipText, selectedTypeId === t.id && styles.chipTextActive]}>
                                        {t.code} ({t.name})
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={styles.row}>
                            <View style={styles.flex1}>
                                <Text style={styles.fieldLabel}>FROM DATE</Text>
                                <TextInput style={styles.input} value={startDate} onChangeText={setStartDate} />
                            </View>
                            <View style={styles.flex1}>
                                <Text style={styles.fieldLabel}>TO DATE</Text>
                                <TextInput style={styles.input} value={endDate} onChangeText={setEndDate} />
                            </View>
                            <View style={{ width: 70 }}>
                                <Text style={styles.fieldLabel}>DAYS</Text>
                                <TextInput style={styles.input} value={totalDays} onChangeText={setTotalDays} keyboardType="numeric" />
                            </View>
                        </View>

                        <View style={styles.switchRow}>
                            <Text style={styles.switchLabel}>Apply as Unpaid / Loss of Pay (LOP)?</Text>
                            <Switch value={isUnpaid} onValueChange={setIsUnpaid} trackColor={{ false: '#334155', true: '#6366f1' }} />
                        </View>

                        <Text style={styles.fieldLabel}>REASON</Text>
                        <TextInput
                            style={[styles.input, { height: 50 }]}
                            placeholder="Reason for leave"
                            placeholderTextColor="#64748b"
                            value={reason}
                            onChangeText={setReason}
                        />

                        <TouchableOpacity style={styles.submitBtn} onPress={handleApply} disabled={loading}>
                            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Submit Leave Application</Text>}
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>

            {/* RETURN FOR CLARIFICATION MODAL */}
            <Modal visible={returnModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Return Request for Clarification</Text>
                        <Text style={styles.fieldLabel}>Comment / Question for Employee *</Text>
                        <TextInput
                            style={[styles.modalInput, { height: 80 }]}
                            placeholder="e.g. Please clarify project handover details or change date."
                            placeholderTextColor="#64748b"
                            multiline
                            value={returnComments}
                            onChangeText={setReturnComments}
                        />

                        <View style={styles.modalBtnRow}>
                            <TouchableOpacity
                                style={[styles.modalBtn, { backgroundColor: '#334155' }]}
                                onPress={() => setReturnModalVisible(false)}
                            >
                                <Text style={styles.btnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalBtn, { backgroundColor: '#d97706' }]}
                                onPress={handleReturnSubmit}
                            >
                                <Text style={styles.btnText}>Send Return</Text>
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
    roleTag: { fontSize: 11, fontWeight: '700', color: '#a855f7', letterSpacing: 0.8 },
    userName: { fontSize: 17, fontWeight: 'bold', color: '#fff' },
    deptText: { fontSize: 12, color: '#94a3b8' },
    logoutBtn: { backgroundColor: '#334155', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
    logoutText: { color: '#f87171', fontSize: 12, fontWeight: '600' },
    tabBar: { flexDirection: 'row', backgroundColor: '#1e293b', borderBottomWidth: 1, borderColor: '#334155' },
    tabItem: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    tabItemActive: { borderBottomWidth: 2, borderColor: '#a855f7' },
    tabText: { fontSize: 12, color: '#94a3b8', fontWeight: '600' },
    tabTextActive: { color: '#c084fc', fontWeight: 'bold' },
    container: { flex: 1, backgroundColor: '#0f172a' },
    content: { padding: 14, paddingBottom: 40 },
    sectionTitle: { fontSize: 14, fontWeight: 'bold', color: '#f1f5f9', marginBottom: 10 },
    emptyCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 24, alignItems: 'center' },
    emptyText: { color: '#64748b', fontSize: 14 },
    card: { backgroundColor: '#1e293b', borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#334155' },
    cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    empName: { fontSize: 15, fontWeight: 'bold', color: '#fff' },
    empMeta: { fontSize: 12, color: '#94a3b8' },
    statusBadge: { backgroundColor: '#78350f', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
    statusBadgeText: { color: '#fde68a', fontSize: 10, fontWeight: 'bold' },
    detailBox: { backgroundColor: '#0f172a', borderRadius: 8, padding: 10, marginVertical: 10 },
    detailType: { fontSize: 13, fontWeight: 'bold', color: '#f1f5f9' },
    detailDates: { fontSize: 12, color: '#cbd5e1', marginTop: 2 },
    detailReason: { fontSize: 12, color: '#94a3b8', fontStyle: 'italic', marginTop: 4 },
    actionRow: { flexDirection: 'row', gap: 8 },
    actionBtn: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
    rejectBtn: { backgroundColor: '#991b1b' },
    returnBtn: { backgroundColor: '#d97706' },
    approveBtn: { backgroundColor: '#15803d' },
    btnText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
    calCard: { backgroundColor: '#1e293b', borderRadius: 10, padding: 10, marginBottom: 8, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#334155' },
    calDateCol: { backgroundColor: '#334155', borderRadius: 8, width: 42, height: 42, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
    calDateText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
    calMonthText: { color: '#94a3b8', fontSize: 9, fontWeight: '700' },
    calInfoCol: { flex: 1 },
    calName: { fontSize: 13, fontWeight: 'bold', color: '#fff' },
    calMeta: { fontSize: 11, color: '#94a3b8' },
    calDuration: { fontSize: 11, color: '#64748b', marginTop: 2 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
    modalContent: { backgroundColor: '#1e293b', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#334155' },
    modalTitle: { fontSize: 16, fontWeight: 'bold', color: '#fff', marginBottom: 12 },
    fieldLabel: { fontSize: 12, color: '#94a3b8', marginBottom: 4 },
    modalInput: { backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#334155', borderRadius: 8, padding: 10, color: '#fff', fontSize: 13, marginBottom: 14 },
    modalBtnRow: { flexDirection: 'row', gap: 10 },
    modalBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
    formCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#334155', marginTop: 14 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
    chip: { backgroundColor: '#0f172a', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: '#334155' },
    chipActive: { backgroundColor: '#4f46e5', borderColor: '#6366f1' },
    chipText: { fontSize: 11, color: '#94a3b8' },
    chipTextActive: { color: '#fff', fontWeight: 'bold' },
    row: { flexDirection: 'row', gap: 8 },
    flex1: { flex: 1 },
    input: { backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#334155', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, color: '#fff', fontSize: 13 },
    switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 8 },
    switchLabel: { fontSize: 12, color: '#cbd5e1' },
    submitBtn: { backgroundColor: '#4f46e5', paddingVertical: 11, borderRadius: 8, alignItems: 'center', marginTop: 10 },
});
