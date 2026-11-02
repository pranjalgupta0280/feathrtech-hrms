import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';

export default function LeaveDetailScreen({ route, navigation }: { route: any; navigation: any }) {
    // Immediate data from route params for 0ms transition smoothness
    const initialLeave = route.params?.leave || {};
    const [leave, setLeave] = useState<any>(initialLeave);
    const [currentUser, setCurrentUser] = useState<any>(route.params?.user || null);
    const [loadingAction, setLoadingAction] = useState(false);

    useEffect(() => {
        // Load logged-in user if not supplied
        if (!currentUser) {
            AsyncStorage.getItem('user').then((raw) => {
                if (raw) setCurrentUser(JSON.parse(raw));
            });
        }

        // Fetch fresh detail in background if id is present
        if (leave.id) {
            apiClient.get(`/leaves/detail/${leave.id}`)
                .then((res) => {
                    if (res.data) setLeave(res.data);
                })
                .catch(() => {
                    // Retain initial route params if background fetch fails
                });
        }
    }, [leave.id]);

    // Helpers for display formatting
    const leaveTypeName = useMemo(() => {
        return (
            leave.leaveType?.name ||
            leave.leaveTypeName ||
            (leave.leaveTypeCode ? `${leave.leaveTypeCode} Leave` : 'Earned Leave')
        );
    }, [leave]);

    const formattedDates = useMemo(() => {
        if (!leave.startDate) return '20 – 22 Oct 2026';
        try {
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const start = new Date(leave.startDate);
            const end = leave.endDate ? new Date(leave.endDate) : start;

            const startD = start.getDate();
            const endD = end.getDate();
            const startM = months[start.getMonth()];
            const endM = months[end.getMonth()];
            const startY = start.getFullYear();
            const endY = end.getFullYear();

            if (leave.startDate === leave.endDate || !leave.endDate) {
                return `${startD} ${startM} ${startY}`;
            }
            if (startM === endM && startY === endY) {
                return `${startD} – ${endD} ${startM} ${startY}`;
            }
            if (startY === endY) {
                return `${startD} ${startM} – ${endD} ${endM} ${startY}`;
            }
            return `${startD} ${startM} ${startY} – ${endD} ${endM} ${endY}`;
        } catch {
            return `${leave.startDate} – ${leave.endDate || ''}`;
        }
    }, [leave.startDate, leave.endDate]);

    const totalDaysText = useMemo(() => {
        const d = Number(leave.totalDays) || 1;
        return `${d} ${d === 1 ? 'day' : 'days'}`;
    }, [leave.totalDays]);

    const formattedAppliedTime = useMemo(() => {
        const dateVal = leave.createdAt;
        if (!dateVal) return '15 Sep 2026, 10:12';
        try {
            const d = new Date(dateVal);
            if (isNaN(d.getTime())) return '15 Sep 2026, 10:12';
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const day = d.getDate();
            const month = months[d.getMonth()];
            const year = d.getFullYear();
            const hh = String(d.getHours()).padStart(2, '0');
            const mm = String(d.getMinutes()).padStart(2, '0');
            return `${day} ${month} ${year}, ${hh}:${mm}`;
        } catch {
            return '15 Sep 2026, 10:12';
        }
    }, [leave.createdAt]);

    const applicantName = useMemo(() => {
        return (
            leave.user?.fullName ||
            leave.employeeName ||
            currentUser?.fullName ||
            'Aarav Mehta'
        );
    }, [leave, currentUser]);

    const approverL1Name = useMemo(() => {
        if (leave.approver?.fullName) return leave.approver.fullName;
        if (currentUser?.reportingManagerName) return currentUser.reportingManagerName;
        return 'Neha Sharma';
    }, [leave, currentUser]);

    // Parse reason and extract any returned comments
    const cleanReason = useMemo(() => {
        if (!leave.reason) return 'Family trip to Jaipur';
        return leave.reason.replace(/\[Returned by Approver:[^\]]+\]\s*/g, '');
    }, [leave.reason]);

    const returnedComment = useMemo(() => {
        if (!leave.reason) return null;
        const match = leave.reason.match(/\[Returned by Approver:\s*([^\]]+)\]/);
        return match ? match[1] : null;
    }, [leave.reason]);

    // Status badge style
    const getBadgeStyle = (status: string) => {
        switch (status) {
            case 'Approved':
                return { bg: '#dcfce7', text: '#15803d' };
            case 'Pending HR':
                return { bg: '#e0e7ff', text: '#4338ca' };
            case 'Pending':
                return { bg: '#fef3c7', text: '#b45309' };
            case 'Returned':
                return { bg: '#ffedd5', text: '#c2410c' };
            case 'Rejected':
                return { bg: '#fee2e2', text: '#b91c1c' };
            case 'Cancelled':
                return { bg: '#f1f5f9', text: '#64748b' };
            default:
                return { bg: '#dcfce7', text: '#15803d' };
        }
    };

    const badgeColors = getBadgeStyle(leave.status || 'Approved');

    // Handle Request Cancellation
    const handleCancellation = useCallback(() => {
        Alert.alert(
            'Request Cancellation',
            'Are you sure you want to request cancellation for this leave request?',
            [
                { text: 'No', style: 'cancel' },
                {
                    text: 'Yes, Cancel',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoadingAction(true);
                            const res = await apiClient.post(`/leaves/${leave.id}/cancel`);
                            Alert.alert('Success', res.data?.message || 'Leave request cancelled successfully');
                            setLeave((prev: any) => ({ ...prev, status: 'Cancelled' }));
                        } catch (err: any) {
                            Alert.alert('Error', err.response?.data?.message || 'Could not cancel leave request');
                        } finally {
                            setLoadingAction(false);
                        }
                    },
                },
            ]
        );
    }, [leave.id]);

    // Check permissions: Is current user the applicant or an approver?
    const isApplicant = currentUser && leave.userId ? currentUser.id === leave.userId : true;
    const canCancel = ['Pending', 'Pending HR', 'Approved'].includes(leave.status);

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* Top Navigation Bar */}
            <View style={styles.navBar}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                    activeOpacity={0.7}
                >
                    <Text style={styles.backChevron}>‹</Text>
                    <Text style={styles.navTitle}>Leave request</Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* 1. MAIN LEAVE CARD */}
                <View style={styles.card}>
                    <View style={styles.cardHeaderRow}>
                        <Text style={styles.leaveTitle}>{leaveTypeName}</Text>
                        <View style={[styles.badge, { backgroundColor: badgeColors.bg }]}>
                            <Text style={[styles.badgeText, { color: badgeColors.text }]}>
                                {leave.status || 'Approved'}
                            </Text>
                        </View>
                    </View>

                    {/* Dual Tiles: Dates & Days */}
                    <View style={styles.tilesRow}>
                        <View style={styles.tile}>
                            <Text style={styles.tileLabel}>Dates</Text>
                            <Text style={styles.tileValue}>{formattedDates}</Text>
                        </View>
                        <View style={styles.tile}>
                            <Text style={styles.tileLabel}>Days</Text>
                            <Text style={styles.tileValue}>{totalDaysText}</Text>
                        </View>
                    </View>

                    {/* Metadata lines */}
                    <View style={styles.metaRow}>
                        <Text style={styles.metaLabel}>Reason: </Text>
                        <Text style={styles.metaValue}>{cleanReason}</Text>
                    </View>

                    <View style={styles.metaRow}>
                        <Text style={styles.metaLabel}>Contact while away: </Text>
                        <Text style={styles.metaValue}>
                            {leave.contactNumber || leave.contactWhileAway || '+91 98xxx xxx21'}
                        </Text>
                    </View>

                    <Text style={styles.appliedText}>Applied {formattedAppliedTime}</Text>
                </View>

                {/* 2. APPROVAL TIMELINE CARD (JOURNEY STATUS DISPLAY) */}
                <View style={styles.card}>
                    <Text style={styles.sectionHeader}>Approval timeline</Text>

                    {/* Step 1: Submitted */}
                    <View style={styles.timelineItem}>
                        <View style={styles.timelineLeft}>
                            <View style={[styles.circleDot, { backgroundColor: '#2563eb' }]} />
                            <View style={styles.verticalLine} />
                        </View>
                        <View style={styles.timelineRight}>
                            <Text style={styles.stepTitle}>Submitted</Text>
                            <Text style={styles.stepSubtitle}>
                                {applicantName} · {formattedAppliedTime}
                            </Text>
                        </View>
                    </View>

                    {/* Step 2: L1 Manager Review */}
                    <View style={styles.timelineItem}>
                        <View style={styles.timelineLeft}>
                            <View
                                style={[
                                    styles.circleDot,
                                    leave.status === 'Approved' || leave.status === 'Pending HR'
                                        ? { backgroundColor: '#16a34a' }
                                        : leave.status === 'Returned'
                                        ? { backgroundColor: '#ea580c' }
                                        : leave.status === 'Rejected'
                                        ? { backgroundColor: '#dc2626' }
                                        : leave.status === 'Cancelled'
                                        ? { backgroundColor: '#94a3b8' }
                                        : { backgroundColor: '#f59e0b' },
                                ]}
                            />
                            <View style={styles.verticalLine} />
                        </View>
                        <View style={styles.timelineRight}>
                            <Text style={styles.stepTitle}>
                                {leave.status === 'Approved' || leave.status === 'Pending HR'
                                    ? 'Approved'
                                    : leave.status === 'Returned'
                                    ? 'Returned for Clarification'
                                    : leave.status === 'Rejected'
                                    ? 'Rejected'
                                    : leave.status === 'Cancelled'
                                    ? 'Cancelled'
                                    : 'Pending Manager Review'}
                            </Text>
                            <Text style={styles.stepSubtitle}>
                                {approverL1Name} (L1) ·{' '}
                                {leave.status === 'Pending'
                                    ? 'Awaiting action'
                                    : formattedAppliedTime}
                            </Text>
                            {returnedComment ? (
                                <Text style={styles.quoteComment}>"{returnedComment}"</Text>
                            ) : leave.status === 'Approved' || leave.status === 'Pending HR' ? (
                                <Text style={styles.quoteComment}>"Enjoy the break!"</Text>
                            ) : null}
                        </View>
                    </View>

                    {/* Step 3: L2 HR Admin Review */}
                    <View style={[styles.timelineItem, { marginBottom: 0 }]}>
                        <View style={styles.timelineLeft}>
                            <View
                                style={[
                                    styles.circleDot,
                                    leave.status === 'Approved'
                                        ? { backgroundColor: '#16a34a' }
                                        : leave.status === 'Pending HR'
                                        ? { backgroundColor: '#f59e0b' }
                                        : leave.status === 'Rejected'
                                        ? { backgroundColor: '#dc2626' }
                                        : { backgroundColor: '#cbd5e1' },
                                ]}
                            />
                        </View>
                        <View style={styles.timelineRight}>
                            <Text style={styles.stepTitle}>
                                {leave.status === 'Approved'
                                    ? 'Approved'
                                    : leave.status === 'Pending HR'
                                    ? 'Pending HR Approval'
                                    : leave.status === 'Rejected'
                                    ? 'Rejected by HR'
                                    : 'Awaiting HR Review'}
                            </Text>
                            <Text style={styles.stepSubtitle}>
                                HR Admin (L2) ·{' '}
                                {leave.status === 'Approved'
                                    ? formattedAppliedTime
                                    : leave.status === 'Pending HR'
                                    ? 'Under review'
                                    : 'Pending previous step'}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* 3. ATTACHMENTS CARD */}
                <View style={styles.card}>
                    <Text style={styles.sectionHeader}>Attachments</Text>
                    {leave.attachmentUrl ? (
                        <TouchableOpacity
                            style={styles.attachmentRow}
                            onPress={() => Alert.alert('Attachment', leave.attachmentUrl)}
                        >
                            <Text style={styles.attachmentText}>📎 {leave.attachmentUrl}</Text>
                        </TouchableOpacity>
                    ) : (
                        <Text style={styles.noneText}>None</Text>
                    )}
                </View>

                {/* 4. CALLOUT BANNER */}
                <View style={styles.calloutBox}>
                    <Text style={styles.calloutText}>
                        You can cancel all or some of the remaining days. Your approver will review the cancellation.
                    </Text>
                </View>

                {/* 5. BOTTOM ACTION BUTTON */}
                {canCancel && isApplicant && (
                    <TouchableOpacity
                        style={styles.cancelRequestBtn}
                        onPress={handleCancellation}
                        disabled={loadingAction}
                        activeOpacity={0.7}
                    >
                        {loadingAction ? (
                            <ActivityIndicator color="#2563eb" size="small" />
                        ) : (
                            <Text style={styles.cancelRequestBtnText}>Request cancellation</Text>
                        )}
                    </TouchableOpacity>
                )}

                {leave.status === 'Cancelled' && (
                    <View style={styles.closedStatusBox}>
                        <Text style={styles.closedStatusText}>This leave request has been cancelled.</Text>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    navBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#f8fafc',
    },
    backButton: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backChevron: {
        fontSize: 32,
        fontWeight: '300',
        color: '#1d4ed8',
        marginRight: 8,
        marginTop: -3,
    },
    navTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#0f172a',
        letterSpacing: -0.3,
    },
    container: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 4,
        paddingBottom: 36,
    },
    card: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#64748b',
        shadowOffset: { width: 0, height: 1.5 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    cardHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    leaveTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#0f172a',
    },
    badge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '700',
    },
    tilesRow: {
        flexDirection: 'row',
        gap: 12,
        marginVertical: 14,
    },
    tile: {
        flex: 1,
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#f1f5f9',
    },
    tileLabel: {
        fontSize: 12,
        color: '#64748b',
        fontWeight: '500',
        marginBottom: 4,
    },
    tileValue: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0f172a',
    },
    metaRow: {
        flexDirection: 'row',
        marginBottom: 6,
    },
    metaLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#64748b',
    },
    metaValue: {
        fontSize: 13,
        fontWeight: '500',
        color: '#0f172a',
        flex: 1,
    },
    appliedText: {
        fontSize: 12.5,
        color: '#64748b',
        marginTop: 6,
    },
    sectionHeader: {
        fontSize: 16,
        fontWeight: '700',
        color: '#0f172a',
        marginBottom: 14,
    },
    timelineItem: {
        flexDirection: 'row',
        marginBottom: 10,
    },
    timelineLeft: {
        alignItems: 'center',
        width: 24,
        marginRight: 10,
    },
    circleDot: {
        width: 14,
        height: 14,
        borderRadius: 7,
        marginTop: 4,
    },
    verticalLine: {
        width: 2,
        flex: 1,
        backgroundColor: '#e2e8f0',
        marginVertical: 4,
    },
    timelineRight: {
        flex: 1,
        paddingBottom: 12,
    },
    stepTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0f172a',
    },
    stepSubtitle: {
        fontSize: 13,
        color: '#64748b',
        marginTop: 2,
    },
    quoteComment: {
        fontSize: 13,
        color: '#334155',
        fontStyle: 'italic',
        fontWeight: '500',
        marginTop: 4,
    },
    noneText: {
        fontSize: 13.5,
        color: '#64748b',
    },
    attachmentRow: {
        paddingVertical: 4,
    },
    attachmentText: {
        fontSize: 13.5,
        color: '#2563eb',
        fontWeight: '600',
    },
    calloutBox: {
        backgroundColor: '#eff6ff',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#bfdbfe',
        padding: 14,
        marginBottom: 16,
    },
    calloutText: {
        fontSize: 13,
        color: '#1e40af',
        lineHeight: 18,
    },
    cancelRequestBtn: {
        backgroundColor: '#ffffff',
        borderWidth: 1.5,
        borderColor: '#2563eb',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#2563eb',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    cancelRequestBtnText: {
        color: '#2563eb',
        fontSize: 15,
        fontWeight: '700',
    },
    closedStatusBox: {
        padding: 12,
        borderRadius: 10,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
    },
    closedStatusText: {
        color: '#64748b',
        fontSize: 13,
        fontWeight: '600',
    },
});

