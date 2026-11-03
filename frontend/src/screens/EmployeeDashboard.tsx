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
import apiClient from '../api/client';
import * as DocumentPicker from 'expo-document-picker';
import { uploadLeaveAttachment } from '../api/client';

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
    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <View>
                    <Text style={styles.roleTag}>EMPLOYEE PORTAL</Text>
                    <Text style={styles.userName}>{user?.fullName || 'Employee'}</Text>
                    <Text style={styles.deptText}>{user?.department} • {user?.designation}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <TouchableOpacity
                        style={{ backgroundColor: '#1e293b', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#38bdf8' }}
                        onPress={() => navigation.navigate('TeamLeaveCalendar')}
                    >
                        <Text style={{ color: '#38bdf8', fontSize: 11, fontWeight: '700' }}>📅 Team Leaves</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={{ backgroundColor: '#1e293b', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#f59e0b' }}
                        onPress={() => navigation.navigate('CompanyCalendar')}
                    >
                        <Text style={{ color: '#f59e0b', fontSize: 11, fontWeight: '700' }}>🏛️ Offs & Holidays</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                        <Text style={styles.logoutText}>Sign Out</Text>
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} tintColor="#fff" />}
            >
                {/* 1. BALANCES OVERVIEW */}
                <Text style={styles.sectionTitle}>My Leave Balances (2026)</Text>
                <View style={styles.balanceGrid}>
                    {balances.map((b) => (
                        <View key={b.id || b.leaveTypeCode} style={styles.balanceCard}>
                            <Text style={styles.balCode}>{b.leaveTypeCode}</Text>
                            <Text style={styles.balAvail}>{b.available ?? 0}</Text>
                            <Text style={styles.balSub}>Available Days</Text>
                            <View style={styles.balRow}>
                                <Text style={styles.balDetail}>Alloc: {b.allocated}</Text>
                                <Text style={styles.balDetail}>Used: {b.consumed}</Text>
                                <Text style={[styles.balDetail, { color: '#f59e0b' }]}>Pend: {b.pending}</Text>
                            </View>
                        </View>
                    ))}
                </View>

                {/* 2. COMPACT APPLY LEAVE FORM */}
                <View style={styles.formCard}>
                    <Text style={styles.sectionTitle}>Apply for Leave (API Test)</Text>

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
                    {/* Document Attachment */}
                    <Text style={styles.fieldLabel}>ATTACHMENT (OPTIONAL / SICK LEAVE CERTIFICATE)</Text>
                    {attachment ? (
                        <View style={styles.attachmentInfo}>
                            <Text style={{ color: '#38bdf8', flex: 1, fontSize: 13 }} numberOfLines={1}>
                                📎 {attachment.name}
                            </Text>
                            <TouchableOpacity onPress={() => setAttachment(null)}>
                                <Text style={{ color: '#ef4444', fontWeight: 'bold' }}>Remove</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <TouchableOpacity style={styles.attachBtn} onPress={handlePickDocument}>
                            <Text style={styles.attachBtnText}>📎 Choose File (PDF / Image)</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* 3. REQUEST HISTORY */}
                <Text style={[styles.sectionTitle, { marginTop: 16 }]}>My Requests & Approvals ({requests.length})</Text>
                {requests.map((r) => (
                    <TouchableOpacity
                        key={r.id}
                        style={styles.reqCard}
                        activeOpacity={0.8}
                        onPress={() => navigation.navigate('LeaveDetail', { leave: r, user })}
                    >
                        <View style={styles.reqHeader}>
                            <View>
                                <Text style={styles.reqType}>{r.leaveType?.name || 'Leave'} ({r.totalDays}d)</Text>
                                <Text style={styles.reqDates}>{r.startDate} → {r.endDate}</Text>
                            </View>
                            <View style={[styles.statusBadge, getBadgeStyle(r.status)]}>
                                <Text style={styles.statusText}>{r.status}</Text>
                            </View>
                        </View>
                        <Text style={styles.reqReason}>"{r.reason}"</Text>

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                            <Text style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: '600' }}>
                                Tap to view timeline & status →
                            </Text>

                            {/* Interactive Buttons */}
                            <View style={styles.actionRow}>
                                {r.status === 'Pending' && (
                                    <TouchableOpacity style={styles.cancelBtn} onPress={(e) => { e.stopPropagation?.(); handleCancel(r.id); }}>
                                        <Text style={styles.cancelBtnText}>Cancel</Text>
                                    </TouchableOpacity>
                                )}
                                {r.status === 'Returned' && (
                                    <TouchableOpacity style={styles.resubmitBtn} onPress={(e) => { e.stopPropagation?.(); handleResubmit(r.id); }}>
                                        <Text style={styles.btnText}>Edit</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
                    </TouchableOpacity>
                ))}
            </ScrollView>
        </SafeAreaView>
    );
}

const getBadgeStyle = (status: string) => {
    switch (status) {
        case 'Approved': return { backgroundColor: '#14532d' };
        case 'Pending HR': return { backgroundColor: '#4338ca' };
        case 'Returned': return { backgroundColor: '#854d0e' };
        case 'Rejected':
        case 'Cancelled': return { backgroundColor: '#7f1d1d' };
        default: return { backgroundColor: '#78350f' };
    }
};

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
    roleTag: { fontSize: 11, fontWeight: '700', color: '#38bdf8', letterSpacing: 0.8 },
    userName: { fontSize: 17, fontWeight: 'bold', color: '#fff' },
    deptText: { fontSize: 12, color: '#94a3b8' },
    logoutBtn: { backgroundColor: '#334155', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
    logoutText: { color: '#f87171', fontSize: 12, fontWeight: '600' },
    container: { flex: 1, backgroundColor: '#0f172a' },
    content: { padding: 14, paddingBottom: 40 },
    sectionTitle: { fontSize: 14, fontWeight: 'bold', color: '#f1f5f9', marginBottom: 8 },
    balanceGrid: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    balanceCard: { flex: 1, backgroundColor: '#1e293b', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#334155' },
    balCode: { fontSize: 12, fontWeight: 'bold', color: '#818cf8' },
    balAvail: { fontSize: 22, fontWeight: '800', color: '#fff', marginVertical: 2 },
    balSub: { fontSize: 10, color: '#94a3b8', marginBottom: 6 },
    balRow: { gap: 2 },
    balDetail: { fontSize: 10, color: '#cbd5e1' },
    formCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#334155' },
    fieldLabel: { fontSize: 10, fontWeight: '700', color: '#94a3b8', marginBottom: 4, marginTop: 6 },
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
    btnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
    reqCard: { backgroundColor: '#1e293b', borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#334155' },
    reqHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    reqType: { fontSize: 14, fontWeight: 'bold', color: '#fff' },
    reqDates: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
    statusText: { fontSize: 10, fontWeight: 'bold', color: '#fff' },
    reqReason: { fontSize: 12, color: '#cbd5e1', fontStyle: 'italic', marginVertical: 6 },
    actionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
    cancelBtn: { backgroundColor: '#7f1d1d', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
    cancelBtnText: { color: '#fca5a5', fontSize: 11, fontWeight: 'bold' },
    resubmitBtn: { backgroundColor: '#6366f1', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
    attachmentInfo: { backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#334155', borderRadius: 8, padding: 10, marginBottom: 10 },
    attachBtn: { backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155', borderRadius: 8, padding: 12, alignItems: 'center' },
    attachBtnText: { color: '#38bdf8', fontWeight: 'bold', fontSize: 12 },
    // row: { flexDirection: 'row', alignItems: 'center' },
});
