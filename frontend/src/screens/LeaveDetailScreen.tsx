import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    Modal,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';
import { colors } from '../constants/theme';

export default function LeaveDetailScreen({ route, navigation }: { route: any; navigation: any }) {
    const initialLeave = route.params?.leave || {};
    const [leave, setLeave] = useState<any>(initialLeave);
    const [currentUser, setCurrentUser] = useState<any>(route.params?.user || null);
    const [loadingAction, setLoadingAction] = useState(false);
    const [returnModalVisible, setReturnModalVisible] = useState(false);
    const [returnComments, setReturnComments] = useState('');

    useEffect(() => {
        if (!currentUser) {
            AsyncStorage.getItem('user').then((raw) => {
                if (raw) setCurrentUser(JSON.parse(raw));
            });
        }

        if (leave.id) {
            apiClient.get(`/leaves/detail/${leave.id}`)
                .then((res) => {
                    if (res.data) setLeave(res.data);
                })
                .catch(() => { });
        }
    }, [leave.id]);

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
            const y = start.getFullYear();

            if (startM === endM) {
                return `${startD} – ${endD} ${startM} ${y}`;
            }
            return `${startD} ${startM} – ${endD} ${endM} ${y}`;
        } catch {
            return `${leave.startDate} to ${leave.endDate}`;
        }
    }, [leave]);

    const durationDays = useMemo(() => {
        const d = parseFloat(leave.totalDays);
        if (!isNaN(d) && d > 0) return d;
        return 3;
    }, [leave]);

    const isDirectToHr = useMemo(() => {
        const role = leave.user?.role || currentUser?.role;
        return ['Reporting Manager', 'Project Manager', 'Management', 'Super Admin'].includes(role) ||
            leave.approverId === null ||
            leave.status === 'Pending HR' ||
            !leave.user?.reportingManagerId;
    }, [leave, currentUser]);

    const approverName = useMemo(() => {
        if (isDirectToHr) {
            return 'HR Admin (Direct Approval)';
        }
        return leave.manager?.fullName || leave.approverName || 'Reporting Manager';
    }, [leave, isDirectToHr]);

    const employeeName = useMemo(() => {
        return leave.user?.fullName || currentUser?.fullName || 'Aarav Sharma';
    }, [leave, currentUser]);

    const formattedAppliedTime = useMemo(() => {
        if (!leave.createdAt) return '20 Oct, 09:30 AM';
        try {
            const date = new Date(leave.createdAt);
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const d = date.getDate();
            const m = months[date.getMonth()];
            let h = date.getHours();
            const min = String(date.getMinutes()).padStart(2, '0');
            const ampm = h >= 12 ? 'PM' : 'AM';
            h = h % 12;
            h = h ? h : 12;
            return `${d} ${m}, ${h}:${min} ${ampm}`;
        } catch {
            return 'Recently';
        }
    }, [leave]);

    const canCancel = useMemo(() => {
        return ['Pending', 'Pending HR', 'Approved'].includes(leave.status);
    }, [leave.status]);

    const isApplicant = useMemo(() => {
        if (!currentUser || !leave.userId) return false;
        return currentUser.id === leave.userId;
    }, [currentUser, leave]);

    const isManagerApprover = useMemo(() => {
        if (!currentUser) return false;
        if (currentUser.id === leave.userId) return false;
        const managerRoles = ['Reporting Manager', 'Project Manager', 'Management', 'HR Admin', 'Super Admin'];
        return (
            leave.status === 'Pending' &&
            (leave.approverId === currentUser.id || managerRoles.includes(currentUser.role))
        );
    }, [currentUser, leave]);

    const isHrApprover = useMemo(() => {
        if (!currentUser) return false;
        if (currentUser.id === leave.userId) return false;
        const hrRoles = ['HR Admin', 'Super Admin'];
        return leave.status === 'Pending HR' && hrRoles.includes(currentUser.role);
    }, [currentUser, leave]);

    const canReview = isManagerApprover || isHrApprover;

    const handleReviewAction = useCallback(async (action: 'Approved' | 'Rejected') => {
        Alert.alert(
            `${action} Leave Request`,
            `Are you sure you want to ${action.toLowerCase()} this leave request for ${employeeName}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: `Yes, ${action}`,
                    style: action === 'Rejected' ? 'destructive' : 'default',
                    onPress: async () => {
                        try {
                            setLoadingAction(true);
                            const endpoint = isHrApprover
                                ? `/leaves/${leave.id}/hr-review`
                                : `/leaves/${leave.id}/manager-review`;
                            const res = await apiClient.post(endpoint, { action });
                            Alert.alert('Success', res.data?.message || `Request ${action.toLowerCase()}`);
                            setLeave((prev: any) => ({
                                ...prev,
                                status: isHrApprover
                                    ? (action === 'Approved' ? 'Approved' : 'Rejected')
                                    : (action === 'Approved' ? 'Pending HR' : 'Rejected')
                            }));
                        } catch (err: any) {
                            Alert.alert('Action Failed', err.response?.data?.message || 'Error updating request');
                        } finally {
                            setLoadingAction(false);
                        }
                    },
                },
            ]
        );
    }, [leave.id, employeeName, isHrApprover]);

    const handleReturnSubmit = useCallback(async () => {
        if (!returnComments.trim()) {
            Alert.alert('Comment Required', 'Please enter a clarification note explaining why the leave is returned.');
            return;
        }

        try {
            setLoadingAction(true);
            const res = await apiClient.post(`/leaves/${leave.id}/return`, {
                comments: returnComments.trim(),
            });
            Alert.alert('Returned', res.data?.message || 'Request returned to employee');
            setReturnModalVisible(false);
            setReturnComments('');
            setLeave((prev: any) => ({
                ...prev,
                status: 'Returned',
                reason: `[Returned by Approver: ${returnComments.trim()}] ${prev.reason || ''}`
            }));
        } catch (err: any) {
            Alert.alert('Failed', err.response?.data?.message || 'Server error');
        } finally {
            setLoadingAction(false);
        }
    }, [leave.id, returnComments]);

    const handleCancellation = useCallback(() => {
        Alert.alert(
            'Cancel Leave Request',
            'Are you sure you want to cancel this leave? Your leave quota will be restored.',
            [
                { text: 'Keep Leave', style: 'cancel' },
                {
                    text: 'Yes, Cancel',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoadingAction(true);
                            const res = await apiClient.post(`/leaves/${leave.id}/cancel`);
                            Alert.alert('Leave Cancelled', res.data?.message || 'Leave has been cancelled.');
                            setLeave((prev: any) => ({ ...prev, status: 'Cancelled' }));
                        } catch (err: any) {
                            Alert.alert('Failed', err.response?.data?.message || 'Could not cancel leave request');
                        } finally {
                            setLoadingAction(false);
                        }
                    },
                },
            ]
        );
    }, [leave.id]);

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* Top Navigation */}
            <View style={styles.navBar}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                    activeOpacity={0.7}
                >
                    <Text style={styles.backChevron}>‹</Text>
                    <Text style={styles.navTitle}>Leave Details</Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* 1. MAIN SUMMARY CARD */}
                <View style={styles.card}>
                    <View style={styles.cardHeaderRow}>
                        <Text style={styles.leaveTitle}>{leaveTypeName}</Text>
                        <View style={[styles.badge, getBadgeStyle(leave.status)]}>
                            <Text style={[styles.badgeText, getBadgeTextStyle(leave.status)]}>
                                {leave.status}
                            </Text>
                        </View>
                    </View>

                    {/* Quick Metric Tiles */}
                    <View style={styles.tilesRow}>
                        <View style={styles.tile}>
                            <Text style={styles.tileLabel}>Dates</Text>
                            <Text style={styles.tileValue}>{formattedDates}</Text>
                        </View>
                        <View style={styles.tile}>
                            <Text style={styles.tileLabel}>Duration</Text>
                            <Text style={styles.tileValue}>{durationDays} {durationDays === 1 ? 'day' : 'days'}</Text>
                        </View>
                    </View>

                    {/* Metadata table */}
                    <View style={styles.metaRow}>
                        <Text style={styles.metaLabel}>Applied for: </Text>
                        <Text style={styles.metaValue}>{employeeName}</Text>
                    </View>

                    <View style={styles.metaRow}>
                        <Text style={styles.metaLabel}>Approver: </Text>
                        <Text style={styles.metaValue}>{approverName}</Text>
                    </View>

                    {leave.reason ? (
                        <View style={[styles.metaRow, { marginTop: 4 }]}>
                            <Text style={styles.metaLabel}>Reason: </Text>
                            <Text style={[styles.metaValue, { fontStyle: 'italic' }]}>"{leave.reason}"</Text>
                        </View>
                    ) : null}

                    <Text style={styles.appliedText}>Applied on {formattedAppliedTime}</Text>
                </View>

                {/* 2. APPROVAL JOURNEY TIMELINE */}
                <View style={styles.card}>
                    <Text style={styles.sectionHeader}>
                        {isDirectToHr ? 'Approval Journey (Direct to HR)' : 'Approval Journey'}
                    </Text>

                    {/* Step 1: Application Submitted */}
                    <View style={styles.timelineItem}>
                        <View style={styles.timelineLeft}>
                            <View style={[styles.circleDot, { backgroundColor: '#18181b' }]} />
                            <View style={styles.verticalLine} />
                        </View>
                        <View style={styles.timelineRight}>
                            <Text style={styles.stepTitle}>Application Submitted</Text>
                            <Text style={styles.stepSubtitle}>
                                {formattedAppliedTime} by {employeeName} {isDirectToHr ? '· Direct to HR' : ''}
                            </Text>
                        </View>
                    </View>

                    {
                        isDirectToHr ? (
                            /* DIRECT TO HR (PM, RM, APPROVERS: NO MIDDLE REVIEW STATE) */
                            <View style={[styles.timelineItem, { marginBottom: 0 }]} >
                                <View style={styles.timelineLeft}>
                                    <View
                                        style={[
                                            styles.circleDot,
                                            leave.status === 'Approved'
                                                ? { backgroundColor: '#18181b' }
                                                : leave.status === 'Returned'
                                                    ? { backgroundColor: '#d97706' }
                                                    : leave.status === 'Rejected'
                                                        ? { backgroundColor: '#b91c1c' }
                                                        : { backgroundColor: '#71717a' },
                                        ]}
                                    />
                                </View>
                                <View style={styles.timelineRight}>
                                    <Text style={styles.stepTitle}>
                                        {leave.status === 'Approved'
                                            ? 'Approved by HR Admin'
                                            : leave.status === 'Returned'
                                                ? 'Returned by HR Admin'
                                                : leave.status === 'Rejected'
                                                    ? 'Rejected by HR Admin'
                                                    : 'Awaiting Direct HR Approval'}
                                    </Text>
                                    <Text style={styles.stepSubtitle}>
                                        HR Admin ·{' '}
                                        {leave.status === 'Approved'
                                            ? formattedAppliedTime
                                            : leave.status === 'Returned'
                                                ? 'Action required by applicant'
                                                : 'Direct to HR (No middle review)'}
                                    </Text>
                                    {leave.managerComments ? (
                                        <Text style={styles.quoteComment}>"{leave.managerComments}"</Text>
                                    ) : null}
                                </View>
                            </View>
                        ) : (
                            /* STANDARD 2-LEVEL EMPLOYEE JOURNEY */
                            <>
                                {/* Step 2: Manager Review */}
                                <View style={styles.timelineItem}>
                                    <View style={styles.timelineLeft}>
                                        <View
                                            style={[
                                                styles.circleDot,
                                                leave.status === 'Approved' || leave.status === 'Pending HR'
                                                    ? { backgroundColor: '#18181b' }
                                                    : leave.status === 'Returned'
                                                        ? { backgroundColor: '#d97706' }
                                                        : leave.status === 'Rejected'
                                                            ? { backgroundColor: '#b91c1c' }
                                                            : { backgroundColor: '#a1a1aa' },
                                            ]}
                                        />
                                        <View style={styles.verticalLine} />
                                    </View>
                                    <View style={styles.timelineRight}>
                                        <Text style={styles.stepTitle}>
                                            {leave.status === 'Approved' || leave.status === 'Pending HR'
                                                ? 'Approved by Reporting Manager'
                                                : leave.status === 'Returned'
                                                    ? 'Returned for Clarification'
                                                    : leave.status === 'Rejected'
                                                        ? 'Rejected by Manager'
                                                        : 'Awaiting Manager Review'}
                                        </Text>
                                        <Text style={styles.stepSubtitle}>
                                            {approverName} ·{' '}
                                            {leave.status === 'Pending'
                                                ? 'In Progress (SLA: 48 hours)'
                                                : leave.status === 'Returned'
                                                    ? 'Action required by employee'
                                                    : formattedAppliedTime}
                                        </Text>
                                        {leave.managerComments ? (
                                            <Text style={styles.quoteComment}>"{leave.managerComments}"</Text>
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
                                                    ? { backgroundColor: '#18181b' }
                                                    : leave.status === 'Pending HR'
                                                        ? { backgroundColor: '#71717a' }
                                                        : leave.status === 'Rejected'
                                                            ? { backgroundColor: '#b91c1c' }
                                                            : { backgroundColor: '#e4e4e7' },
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
                            </>
                        )}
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
                        <Text style={styles.noneText}>None attached</Text>
                    )}
                </View>

                {/* 4. CALLOUT BANNERS */}
                {isApplicant && (
                    <View style={styles.calloutBox}>
                        <Text style={styles.calloutText}>
                            You can cancel all or some of the remaining days. Your approver will review the cancellation and quota will be restored.
                        </Text>
                    </View>
                )}

                {canReview && (
                    <View style={styles.approverCalloutBox}>
                        <Text style={styles.approverCalloutText}>
                            📋 You are reviewing this request as {isHrApprover ? 'HR Admin' : 'Reporting Manager'}. Approving will {isHrApprover ? 'grant the leave.' : 'forward it to HR for final sign-off.'}
                        </Text>
                    </View>
                )}

                {/* 5. APPLICANT CANCELLATION BUTTON */}
                {canCancel && isApplicant && (
                    <TouchableOpacity
                        style={styles.cancelRequestBtn}
                        onPress={handleCancellation}
                        disabled={loadingAction}
                        activeOpacity={0.8}
                    >
                        {loadingAction ? (
                            <ActivityIndicator color="#ffffff" size="small" />
                        ) : (
                            <Text style={styles.cancelRequestBtnText}>Request Cancellation</Text>
                        )}
                    </TouchableOpacity>
                )}

                {/* 6. APPROVER ACTION BAR (REJECT, RETURN, APPROVE) */}
                {canReview && (
                    <View style={styles.approverActionRow}>
                        <TouchableOpacity
                            style={[styles.reviewBtn, styles.rejectBtn]}
                            onPress={() => handleReviewAction('Rejected')}
                            disabled={loadingAction}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.rejectBtnText}>Reject</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.reviewBtn, styles.returnBtn]}
                            onPress={() => setReturnModalVisible(true)}
                            disabled={loadingAction}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.returnBtnText}>Return</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.reviewBtn, styles.approveBtn]}
                            onPress={() => handleReviewAction('Approved')}
                            disabled={loadingAction}
                            activeOpacity={0.8}
                        >
                            {loadingAction ? (
                                <ActivityIndicator color="#ffffff" size="small" />
                            ) : (
                                <Text style={styles.approveBtnText}>
                                    {isHrApprover ? 'Final Approve' : 'Approve'}
                                </Text>
                            )}
                        </TouchableOpacity>
                    </View>
                )}

                {/* RETURN REASON MODAL */}
                <Modal
                    visible={returnModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setReturnModalVisible(false)}
                >
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalBox}>
                            <Text style={styles.modalTitle}>Return for Clarification</Text>
                            <Text style={styles.modalSubtitle}>
                                Provide details on what needs modification (e.g. adjust dates, attach medical proof, or hand over tasks).
                            </Text>

                            <TextInput
                                style={styles.modalInput}
                                placeholder="Enter reason for returning..."
                                placeholderTextColor="#9ca3af"
                                value={returnComments}
                                onChangeText={setReturnComments}
                                multiline
                                numberOfLines={3}
                            />

                            <View style={styles.modalBtnRow}>
                                <TouchableOpacity
                                    style={styles.modalCancelBtn}
                                    onPress={() => {
                                        setReturnModalVisible(false);
                                        setReturnComments('');
                                    }}
                                >
                                    <Text style={styles.modalCancelText}>Cancel</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.modalSubmitBtn}
                                    onPress={handleReturnSubmit}
                                    disabled={loadingAction}
                                >
                                    {loadingAction ? (
                                        <ActivityIndicator color="#ffffff" size="small" />
                                    ) : (
                                        <Text style={styles.modalSubmitText}>Submit Return</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>

                {leave.status === 'Cancelled' && (
                    <View style={styles.closedStatusBox}>
                        <Text style={styles.closedStatusText}>This leave request has been cancelled.</Text>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const getBadgeStyle = (status: string) => {
    switch (status) {
        case 'Approved':
            return { backgroundColor: '#18181b', borderWidth: 0 };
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
    navBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 14,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    backButton: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backChevron: {
        fontSize: 26,
        fontWeight: '700',
        color: colors.textPrimary,
        marginRight: 8,
        marginTop: -2,
    },
    navTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 40,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 18,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    leaveTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    badge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    badgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    tilesRow: {
        flexDirection: 'row',
        gap: 12,
        marginVertical: 16,
    },
    tile: {
        flex: 1,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    tileLabel: {
        fontSize: 11,
        color: colors.textMuted,
        fontWeight: '600',
        marginBottom: 4,
        textTransform: 'uppercase',
    },
    tileValue: {
        fontSize: 14,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    metaRow: {
        flexDirection: 'row',
        marginBottom: 6,
    },
    metaLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    metaValue: {
        fontSize: 13,
        fontWeight: '500',
        color: colors.textPrimary,
        flex: 1,
    },
    appliedText: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 8,
        borderTopWidth: 1,
        borderColor: colors.borderSubtle,
        paddingTop: 8,
    },
    sectionHeader: {
        fontSize: 16,
        fontWeight: '800',
        color: colors.textPrimary,
        marginBottom: 16,
    },
    timelineItem: {
        flexDirection: 'row',
        marginBottom: 12,
    },
    timelineLeft: {
        alignItems: 'center',
        width: 24,
        marginRight: 10,
    },
    circleDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
        marginTop: 4,
    },
    verticalLine: {
        width: 2,
        flex: 1,
        backgroundColor: colors.border,
        marginVertical: 4,
    },
    timelineRight: {
        flex: 1,
        paddingBottom: 14,
    },
    stepTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    stepSubtitle: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 2,
    },
    quoteComment: {
        fontSize: 12,
        color: colors.textSecondary,
        fontStyle: 'italic',
        marginTop: 4,
    },
    noneText: {
        fontSize: 13,
        color: colors.textMuted,
    },
    attachmentRow: {
        paddingVertical: 4,
    },
    attachmentText: {
        fontSize: 13,
        color: colors.textPrimary,
        fontWeight: '600',
    },
    calloutBox: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 14,
        marginBottom: 16,
    },
    calloutText: {
        fontSize: 12,
        color: colors.textSecondary,
        lineHeight: 18,
    },
    cancelRequestBtn: {
        backgroundColor: colors.primary,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelRequestBtnText: {
        color: colors.primaryText,
        fontSize: 14,
        fontWeight: '700',
    },
    closedStatusBox: {
        padding: 14,
        borderRadius: 12,
        backgroundColor: colors.surfaceSubtle,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    closedStatusText: {
        color: colors.textMuted,
        fontSize: 13,
        fontWeight: '600',
    },
    approverCalloutBox: {
        backgroundColor: '#f0f9ff',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#bae6fd',
        padding: 14,
        marginBottom: 16,
    },
    approverCalloutText: {
        fontSize: 12,
        color: '#0369a1',
        lineHeight: 18,
        fontWeight: '600',
    },
    approverActionRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 16,
    },
    reviewBtn: {
        flex: 1,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    rejectBtn: {
        backgroundColor: '#fff1f2',
        borderWidth: 1,
        borderColor: '#fecdd3',
    },
    rejectBtnText: {
        color: '#e11d48',
        fontSize: 14,
        fontWeight: '700',
    },
    returnBtn: {
        backgroundColor: '#fffbeb',
        borderWidth: 1,
        borderColor: '#fde68a',
    },
    returnBtnText: {
        color: '#d97706',
        fontSize: 14,
        fontWeight: '700',
    },
    approveBtn: {
        backgroundColor: '#18181b',
        borderWidth: 1,
        borderColor: '#18181b',
    },
    approveBtnText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '700',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalBox: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 20,
        width: '100%',
        maxWidth: 420,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 6,
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: '#0f172a',
        marginBottom: 4,
    },
    modalSubtitle: {
        fontSize: 12,
        color: '#64748b',
        marginBottom: 14,
        lineHeight: 18,
    },
    modalInput: {
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 12,
        fontSize: 13,
        color: '#0f172a',
        textAlignVertical: 'top',
        minHeight: 80,
        marginBottom: 16,
    },
    modalBtnRow: {
        flexDirection: 'row',
        gap: 10,
    },
    modalCancelBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        alignItems: 'center',
    },
    modalCancelText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#64748b',
    },
    modalSubmitBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 10,
        backgroundColor: '#d97706',
        alignItems: 'center',
    },
    modalSubmitText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#ffffff',
    },
});
