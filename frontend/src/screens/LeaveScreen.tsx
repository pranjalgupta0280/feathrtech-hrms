// frontend/src/screens/LeaveScreen.tsx
import React, { useState, useEffect } from 'react';
import {
    StyleSheet,
    View,
    Text,
    ScrollView,
    RefreshControl,
    Alert,
} from 'react-native';
import { colors } from '../theme/colors';
import { ActionButton } from '../components/ActionButton';
import { StatusBadge } from '../components/StatusBadge';
import { ApplyLeaveModal } from './ApplyLeaveModal';
import { apiFetch } from '../api/client';

export const LeaveScreen: React.FC = () => {
    const [balances, setBalances] = useState<any[]>([]);
    const [requests, setRequests] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);

    const loadData = async () => {
        setLoading(true);
        const [balRes, reqRes] = await Promise.all([
            apiFetch<any[]>('/api/v1/leaves/balances'),
            apiFetch<any[]>('/api/v1/leaves/requests'),
        ]);
        setLoading(false);

        if (balRes.success && Array.isArray(balRes.data)) {
            setBalances(balRes.data);
        }
        if (reqRes.success && Array.isArray(reqRes.data)) {
            setRequests(reqRes.data);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleCancel = async (id: string) => {
        Alert.alert('Cancel Request', 'Are you sure you want to cancel this leave application?', [
            { text: 'No', style: 'cancel' },
            {
                text: 'Yes, Cancel',
                style: 'destructive',
                onPress: async () => {
                    const res = await apiFetch(`/api/v1/leaves/${id}/cancel`, { method: 'POST' });
                    if (res.success) {
                        Alert.alert('Success', 'Leave request cancelled');
                        loadData();
                    } else {
                        Alert.alert('Error', res.error || 'Failed to cancel');
                    }
                },
            },
        ]);
    };

    const leaveTypes = balances.map((b) => ({
        id: b.id,
        code: b.leaveTypeCode,
        name: b.leaveTypeName,
    }));

    return (
        <View style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
            >
                {/* Header & Apply Button */}
                <View style={styles.topRow}>
                    <View>
                        <Text style={styles.title}>Leave Management</Text>
                        <Text style={styles.subTitle}>Year 2026</Text>
                    </View>
                    <ActionButton
                        title="+ Apply Leave"
                        variant="primary"
                        size="md"
                        onPress={() => setModalVisible(true)}
                    />
                </View>

                {/* Balances Grid */}
                <Text style={styles.sectionHeader}>MY BALANCES</Text>
                <View style={styles.balanceGrid}>
                    {balances.length > 0 ? (
                        balances.map((b) => (
                            <View key={b.id || b.leaveTypeCode} style={styles.balanceCard}>
                                <View style={styles.balanceHeader}>
                                    <Text style={styles.leaveName}>{b.leaveTypeName}</Text>
                                    <Text style={styles.leaveCode}>{b.leaveTypeCode}</Text>
                                </View>
                                <Text style={styles.availableNumber}>{b.available ?? 0}</Text>
                                <Text style={styles.availableLabel}>Days Available</Text>
                                <View style={styles.statsDivider} />
                                <View style={styles.statBreakdown}>
                                    <Text style={styles.statText}>Allocated: {b.allocated}</Text>
                                    <Text style={styles.statText}>Taken: {b.consumed}</Text>
                                    <Text style={[styles.statText, { color: colors.warning }]}>
                                        Pending: {b.pending}
                                    </Text>
                                </View>
                            </View>
                        ))
                    ) : (
                        <View style={styles.placeholderCard}>
                            <Text style={styles.placeholderText}>
                                {loading ? 'Loading balances...' : 'No leave balances found.'}
                            </Text>
                        </View>
                    )}
                </View>

                {/* Requests List */}
                <View style={styles.sectionRow}>
                    <Text style={styles.sectionHeader}>MY RECENT REQUESTS</Text>
                    <ActionButton title="Refresh" variant="outline" size="sm" onPress={loadData} />
                </View>

                {requests.length > 0 ? (
                    requests.map((r) => (
                        <View key={r.id} style={styles.requestCard}>
                            <View style={styles.requestTop}>
                                <View>
                                    <Text style={styles.requestType}>
                                        {r.leaveType?.name || 'Leave'} ({r.totalDays} day{r.totalDays > 1 ? 's' : ''})
                                    </Text>
                                    <Text style={styles.requestDates}>
                                        {r.startDate} to {r.endDate} • {r.sessionType}
                                    </Text>
                                </View>
                                <StatusBadge status={r.status} />
                            </View>
                            <Text style={styles.requestReason} numberOfLines={2}>
                                {r.reason}
                            </Text>
                            {r.status === 'Pending' && (
                                <View style={styles.requestActions}>
                                    <ActionButton
                                        title="Cancel Request"
                                        variant="danger"
                                        size="sm"
                                        onPress={() => handleCancel(r.id)}
                                    />
                                </View>
                            )}
                        </View>
                    ))
                ) : (
                    <View style={styles.placeholderCard}>
                        <Text style={styles.placeholderText}>No leave requests submitted yet.</Text>
                    </View>
                )}
            </ScrollView>

            <ApplyLeaveModal
                visible={modalVisible}
                onClose={() => setModalVisible(false)}
                onSuccess={loadData}
                leaveTypes={leaveTypes}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        padding: 16,
        paddingBottom: 40,
    },
    topRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    subTitle: {
        fontSize: 13,
        color: colors.textMuted,
        marginTop: 2,
    },
    sectionHeader: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textMuted,
        letterSpacing: 0.5,
        marginBottom: 10,
    },
    sectionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 16,
        marginBottom: 10,
    },
    balanceGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    balanceCard: {
        width: '48%',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        padding: 12,
    },
    balanceHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    leaveName: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textPrimary,
        flex: 1,
    },
    leaveCode: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textMuted,
    },
    availableNumber: {
        fontSize: 26,
        fontWeight: '800',
        color: colors.primary,
        marginTop: 6,
    },
    availableLabel: {
        fontSize: 11,
        color: colors.textSecondary,
    },
    statsDivider: {
        height: 1,
        backgroundColor: colors.border,
        marginVertical: 8,
    },
    statBreakdown: {
        gap: 2,
    },
    statText: {
        fontSize: 10,
        color: colors.textSecondary,
    },
    requestCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
    },
    requestTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    requestType: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    requestDates: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
    },
    requestReason: {
        fontSize: 13,
        color: colors.textSecondary,
        marginTop: 8,
        fontStyle: 'italic',
    },
    requestActions: {
        marginTop: 10,
        alignItems: 'flex-end',
    },
    placeholderCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 20,
        alignItems: 'center',
        width: '100%',
    },
    placeholderText: {
        fontSize: 13,
        color: colors.textMuted,
    },
});
