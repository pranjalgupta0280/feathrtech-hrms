// frontend/src/screens/ApprovalsScreen.tsx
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
import { apiFetch } from '../api/client';

export const ApprovalsScreen: React.FC = () => {
    const [inbox, setInbox] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [actingId, setActingId] = useState<string | null>(null);

    const loadInbox = async () => {
        setLoading(true);
        const res = await apiFetch<any[]>('/api/v1/approvals/inbox');
        setLoading(false);
        if (res.success && Array.isArray(res.data)) {
            setInbox(res.data);
        }
    };

    useEffect(() => {
        loadInbox();
    }, []);

    const handleReview = async (id: string, action: 'Approved' | 'Rejected') => {
        setActingId(id);
        const res = await apiFetch(`/api/v1/approvals/${id}/review`, {
            method: 'POST',
            body: JSON.stringify({
                action,
                comments: `${action} via FeathrTech Mobile App`,
            }),
        });
        setActingId(null);

        if (res.success) {
            Alert.alert('Success', `Request marked as ${action}`);
            loadInbox();
        } else {
            Alert.alert('Review Failed', res.error || 'Server error');
        }
    };

    return (
        <View style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={loading} onRefresh={loadInbox} />}
            >
                <View style={styles.topRow}>
                    <View>
                        <Text style={styles.title}>Approvals Inbox</Text>
                        <Text style={styles.subTitle}>
                            {inbox.length} pending request{inbox.length !== 1 ? 's' : ''}
                        </Text>
                    </View>
                    <ActionButton title="Refresh" variant="outline" size="sm" onPress={loadInbox} />
                </View>

                {inbox.length > 0 ? (
                    inbox.map((req) => (
                        <View key={req.id} style={styles.card}>
                            <View style={styles.cardHeader}>
                                <View style={styles.applicantInfo}>
                                    <View style={styles.avatar}>
                                        <Text style={styles.avatarText}>
                                            {(req.user?.fullName || 'E').substring(0, 2).toUpperCase()}
                                        </Text>
                                    </View>
                                    <View>
                                        <Text style={styles.applicantName}>
                                            {req.user?.fullName || 'Employee'}
                                        </Text>
                                        <Text style={styles.applicantMeta}>
                                            {req.user?.designation || 'Software Engineer'} • {req.user?.department || 'Tech'}
                                        </Text>
                                    </View>
                                </View>
                                <StatusBadge status={req.status} />
                            </View>

                            <View style={styles.detailBox}>
                                <Text style={styles.detailType}>
                                    {req.leaveType?.name || 'Leave'} ({req.totalDays} day{req.totalDays > 1 ? 's' : ''})
                                </Text>
                                <Text style={styles.detailDates}>
                                    {req.startDate} to {req.endDate} • {req.sessionType}
                                </Text>
                                <Text style={styles.detailReason}>
                                    Reason: "{req.reason}"
                                </Text>
                            </View>

                            {/* Approve / Reject Action Buttons */}
                            <View style={styles.actionsRow}>
                                <ActionButton
                                    title="Reject"
                                    variant="danger"
                                    size="md"
                                    style={styles.actionBtn}
                                    loading={actingId === req.id}
                                    onPress={() => handleReview(req.id, 'Rejected')}
                                />
                                <ActionButton
                                    title="Approve"
                                    variant="primary"
                                    size="md"
                                    style={styles.actionBtn}
                                    loading={actingId === req.id}
                                    onPress={() => handleReview(req.id, 'Approved')}
                                />
                            </View>
                        </View>
                    ))
                ) : (
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyTitle}>All Caught Up! 🎉</Text>
                        <Text style={styles.emptySub}>No pending leave approvals in your inbox.</Text>
                    </View>
                )}
            </ScrollView>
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
    card: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        padding: 16,
        marginBottom: 12,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    applicantInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    avatar: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: colors.primaryLight,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.primary,
    },
    applicantName: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    applicantMeta: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
    },
    detailBox: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 8,
        padding: 10,
        marginBottom: 14,
    },
    detailType: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    detailDates: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
    },
    detailReason: {
        fontSize: 13,
        color: colors.textPrimary,
        marginTop: 6,
        fontStyle: 'italic',
    },
    actionsRow: {
        flexDirection: 'row',
        gap: 10,
    },
    actionBtn: {
        flex: 1,
    },
    emptyCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        padding: 30,
        alignItems: 'center',
        marginTop: 40,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.textPrimary,
        marginBottom: 6,
    },
    emptySub: {
        fontSize: 13,
        color: colors.textMuted,
    },
});
