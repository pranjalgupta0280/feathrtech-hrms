import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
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
    const [reviewComment, setReviewComment] = useState('');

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
        if (!currentUser) return false;
        if (!leave.userId) return false;
        return currentUser.id === leave.userId;
    }, [currentUser, leave]);

    const userRole = currentUser?.role || '';
    const userPermissions = useMemo(() => {
        const perms = new Set<string>();
        if (currentUser?.roles) {
            currentUser.roles.forEach((r: any) => {
                if (r.permissions) {
                    r.permissions.forEach((p: any) => perms.add(p.key));
                }
            });
        }
        return perms;
    }, [currentUser]);

    const isSuperAdmin = userRole === 'Super Admin' || userPermissions.has('*');

    const canApproveAsManager = useMemo(() => {
        if (isApplicant) return false;
        if (leave.status !== 'Pending') return false;
        if (isSuperAdmin) return true;
        if (userPermissions.has('leave.approve_manager')) return true;
        return ['Reporting Manager', 'Management', 'HR Admin'].includes(userRole);
    }, [isApplicant, leave.status, isSuperAdmin, userPermissions, userRole]);

    const canApproveAsHr = useMemo(() => {
        if (isApplicant) return false;
        if (leave.status !== 'Pending HR') return false;
        if (isSuperAdmin) return true;
        if (userPermissions.has('leave.approve_hr')) return true;
        return ['HR Admin', 'Management'].includes(userRole);
    }, [isApplicant, leave.status, isSuperAdmin, userPermissions, userRole]);

    const isApprover = canApproveAsManager || canApproveAsHr;

    const handleApproverAction = useCallback(
        async (actionType: 'approve' | 'reject' | 'return') => {
            if (actionType === 'return' && !reviewComment.trim()) {
                Alert.alert(
                    'Comment Required',
                    'Please enter a comment explaining what clarification is needed before returning.'
                );
                return;
            }

            const title =
                actionType === 'approve'
                    ? 'Approve Leave'
                    : actionType === 'reject'
                    ? 'Reject Leave'
                    : 'Return for Clarification';

            const msg =
                actionType === 'approve'
                    ? canApproveAsHr
                        ? 'Grant final approval for this leave request?'
                        : 'Approve this leave request and forward to HR for clearance?'
                    : actionType === 'reject'
                    ? 'Are you sure you want to reject this leave request?'
                    : 'Return this application to the employee for modification/clarification?';

            Alert.alert(title, msg, [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Confirm',
                    style: actionType === 'reject' ? 'destructive' : 'default',
                    onPress: async () => {
                        try {
                            setLoadingAction(true);
                            if (actionType === 'return') {
                                await apiClient.post(`/leaves/${leave.id}/return`, {
                                    comments: reviewComment.trim(),
                                });
                                Alert.alert('Returned', 'Leave request has been returned to employee.');
                                setLeave((prev: any) => ({
                                    ...prev,
                                    status: 'Returned',
                                    managerComments: reviewComment.trim(),
                                }));
                            } else if (canApproveAsHr) {
                                await apiClient.post(`/leaves/${leave.id}/hr-review`, {
                                    action: actionType === 'approve' ? 'Approved' : 'Rejected',
                                    comments: reviewComment.trim() || undefined,
                                });
                                const nextStatus = actionType === 'approve' ? 'Approved' : 'Rejected';
                                Alert.alert('Success', `Leave request marked as ${nextStatus}.`);
                                setLeave((prev: any) => ({ ...prev, status: nextStatus }));
                            } else {
                                await apiClient.post(`/leaves/${leave.id}/manager-review`, {
                                    action: actionType === 'approve' ? 'Approved' : 'Rejected',
                                    comments: reviewComment.trim() || undefined,
                                });
                                const nextStatus = actionType === 'approve' ? 'Pending HR' : 'Rejected';
                                Alert.alert(
                                    'Success',
                                    actionType === 'approve'
                                        ? 'Leave approved and forwarded to HR for final clearance.'
                                        : 'Leave request rejected.'
                                );
                                setLeave((prev: any) => ({
                                    ...prev,
                                    status: nextStatus,
                                    managerComments: reviewComment.trim() || prev.managerComments,
                                }));
                            }
                        } catch (err: any) {
                            Alert.alert('Action Failed', err.response?.data?.message || 'Could not process review.');
                        } finally {
                            setLoadingAction(false);
                        }
                    },
                },
            ]);
        },
        [leave.id, canApproveAsHr, reviewComment]
    );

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
                            <Text style={styles.tileValue} numberOfLines={1}>{formattedDates}</Text>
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
                                        isDirectToHr?(
                        /* DIRECT TO HR (PM, RM, APPROVERS: NO MIDDLE REVIEW STATE) */
                        <View style = { [styles.timelineItem, { marginBottom: 0 }]} >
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

                {/* 4. APPROVER CONTROLS OR APPLICANT CANCEL BANNER */}
                {isApprover ? (
                    <View style={styles.approverPanel}>
                        <View style={styles.approverPanelHeader}>
                            <Text style={styles.approverPanelTitle}>
                                {canApproveAsHr ? 'HR Final Clearance Review' : 'Reporting Manager Approval'}
                            </Text>
                            <Text style={styles.approverPanelSub}>
                                {canApproveAsHr
                                    ? 'Confirm final deduction and approval for this request.'
                                    : 'Review employee request. Approve to forward to HR, return for edits, or reject.'}
                            </Text>
                        </View>

                        <Text style={styles.inputLabel}>Review Notes / Clarification Comments</Text>
                        <TextInput
                            style={styles.commentInput}
                            placeholder="Add reason, conditions, or return feedback (optional for approve)..."
                            placeholderTextColor="#a1a1aa"
                            value={reviewComment}
                            onChangeText={setReviewComment}
                            multiline
                            numberOfLines={3}
                        />

                        {loadingAction ? (
                            <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                                <ActivityIndicator size="small" color="#18181b" />
                            </View>
                        ) : (
                            <View style={styles.approverBtnRow}>
                                <TouchableOpacity
                                    style={[styles.approverBtn, styles.approveBtn]}
                                    onPress={() => handleApproverAction('approve')}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.approverBtnText}>
                                        {canApproveAsHr ? '✓ Final Approve' : '✓ Approve'}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.approverBtn, styles.returnBtn]}
                                    onPress={() => handleApproverAction('return')}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.approverBtnText}>↩ Return</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.approverBtn, styles.rejectBtn]}
                                    onPress={() => handleApproverAction('reject')}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.approverBtnText}>✕ Reject</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                ) : isApplicant ? (
                    <>
                        {canCancel && (
                            <View style={styles.calloutBox}>
                                <Text style={styles.calloutText}>
                                    You can cancel all or some of the remaining days. Your approver will review the cancellation and quota will be restored.
                                </Text>
                            </View>
                        )}

                        {canCancel && (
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
                    </>
                ) : null}

                {leave.status === 'Cancelled' && (
                    <View style={styles.closedStatusBox}>
                        <Text style={styles.closedStatusText}>This leave request has been cancelled.</Text>
                    </View>
                )}

                {leave.status === 'Approved' && (
                    <View style={[styles.closedStatusBox, { borderColor: '#bbf7d0', backgroundColor: '#f0fdf4' }]}>
                        <Text style={[styles.closedStatusText, { color: '#166534' }]}>
                            ✓ This leave request is fully approved.
                        </Text>
                    </View>
                )}

                {leave.status === 'Rejected' && (
                    <View style={[styles.closedStatusBox, { borderColor: '#fca5a5', backgroundColor: '#fef2f2' }]}>
                        <Text style={[styles.closedStatusText, { color: '#991b1b' }]}>
                            ✕ This leave request was rejected.
                        </Text>
                    </View>
                )}

                {leave.status === 'Returned' && (
                    <View style={[styles.closedStatusBox, { borderColor: '#fcd34d', backgroundColor: '#fffbeb' }]}>
                        <Text style={[styles.closedStatusText, { color: '#92400e' }]}>
                            ↩ Returned to applicant for clarification/resubmission.
                        </Text>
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
    approverPanel: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        padding: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 4,
        elevation: 1,
    },
    approverPanelHeader: {
        marginBottom: 12,
    },
    approverPanelTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0f172a',
    },
    approverPanelSub: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 2,
    },
    inputLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#334155',
        marginBottom: 6,
    },
    commentInput: {
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 13,
        color: '#0f172a',
        backgroundColor: '#f8fafc',
        marginBottom: 14,
        textAlignVertical: 'top',
        minHeight: 70,
    },
    approverBtnRow: {
        flexDirection: 'row',
        gap: 8,
    },
    approverBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    approveBtn: {
        backgroundColor: '#16a34a',
    },
    returnBtn: {
        backgroundColor: '#d97706',
    },
    rejectBtn: {
        backgroundColor: '#dc2626',
    },
    approverBtnText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
});
