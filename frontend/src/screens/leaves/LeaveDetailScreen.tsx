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
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';

export default function LeaveDetailScreen({ route, navigation }: { route: any; navigation: any }) {
    const initialLeave = route.params?.leave || {};
    const [leave, setLeave] = useState<any>(initialLeave);
    const [currentUser, setCurrentUser] = useState<any>(route.params?.user || null);
    const [loadingDetail, setLoadingDetail] = useState(!initialLeave?.status);
    const [loadingAction, setLoadingAction] = useState(false);
    const [returnModalVisible, setReturnModalVisible] = useState(false);
    const [returnComments, setReturnComments] = useState('');
    const [reviewComment, setReviewComment] = useState('');

    useEffect(() => {
        if (!currentUser) {
            AsyncStorage.getItem('user').then((raw) => {
                if (raw) setCurrentUser(JSON.parse(raw));
            });
        }
    }, [currentUser]);

    // Refresh leave details on focus if ID is present
    useEffect(() => {
        if (leave.id) {
            apiClient.get(`/leaves/detail/${leave.id}`)
                .then((res) => {
                    if (res.data) setLeave(res.data);
                })
                .catch(() => {
                    // silently fallback to initialLeave
                })
                .finally(() => {
                    setLoadingDetail(false);
                });
        } else {
            setLoadingDetail(false);
        }
    }, [leave.id]);

    const formattedDates = useMemo(() => {
        if (!leave.startDate) return '20 – 22 Oct 2026';
        try {
            const start = new Date(leave.startDate);
            const end = new Date(leave.endDate || leave.startDate);
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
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
    }, [leave.startDate, leave.endDate]);

    const totalDaysCount = useMemo(() => {
        const d = Number(leave.totalDays);
        if (!isNaN(d) && d > 0) return d;
        return 3;
    }, [leave.totalDays]);

    const isDirectToHr = useMemo(() => {
        const role = leave.user?.role || currentUser?.role;
        return ['Reporting Manager', 'Project Manager', 'Management', 'Super Admin'].includes(role) ||
            leave.isDirectToHr;
    }, [leave, currentUser]);

    const approverName = useMemo(() => {
        if (isDirectToHr) {
            return 'HR Admin (Direct Approval)';
        }
        return leave.approver?.fullName || leave.manager?.fullName || leave.approverName || 'Reporting Manager';
    }, [isDirectToHr, leave]);

    const employeeName = useMemo(() => {
        return leave.user?.fullName || currentUser?.fullName || 'Aarav Sharma';
    }, [leave, currentUser]);

    const formattedAppliedTime = useMemo(() => {
        if (!leave.createdAt) return '20 Oct, 09:30 AM';
        try {
            const d = new Date(leave.createdAt).getDate();
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const m = months[new Date(leave.createdAt).getMonth()];
            let h = new Date(leave.createdAt).getHours();
            const min = String(new Date(leave.createdAt).getMinutes()).padStart(2, '0');
            const ampm = h >= 12 ? 'PM' : 'AM';
            h = h % 12 || 12;
            return `${d} ${m}, ${h}:${min} ${ampm}`;
        } catch {
            return 'Recently';
        }
    }, [leave.createdAt]);

    const canCancel = useMemo(() => {
        return ['Pending', 'Pending HR', 'Approved'].includes(leave.status);
    }, [leave.status]);

    const currentApproverId = leave.approverId || leave.approver_id || leave.approver?.id;
    const currentApplicantId = leave.userId || leave.user_id || leave.user?.id;

    const isApplicant = useMemo(() => {
        if (!currentUser?.id || !currentApplicantId) return false;
        return currentUser.id === currentApplicantId;
    }, [currentUser, currentApplicantId]);

    const isAssignedApprover = useMemo(() => {
        if (!currentUser?.id || !currentApproverId) return false;
        return currentUser.id === currentApproverId;
    }, [currentUser, currentApproverId]);

    const userRole = currentUser?.role || '';

    const canApprove = useMemo(() => {
        if (isApplicant) return false;
        if (!['Pending', 'Pending HR'].includes(leave.status)) return false;

        // 1. Designated level approver (RM1, RM2, or RM3)
        if (isAssignedApprover) return true;

        // 2. Super Admin override
        if (isSuperAdmin(currentUser)) return true;

        // 3. HR Admin clearance
        if (['HR Admin'].includes(userRole) || hasPermission(currentUser, 'leave.approve_hr')) return true;

        // 4. Role match when approverId is unset or matched
        if (['Reporting Manager', 'Management', 'Project Manager'].includes(userRole) || hasPermission(currentUser, 'leave.approve_manager')) {
            if (!currentApproverId || isAssignedApprover) return true;
        }

        return false;
    }, [isApplicant, leave.status, isAssignedApprover, currentUser, userRole, currentApproverId]);

    const canApproveAsHr = useMemo(() => {
        if (isApplicant) return false;
        if (leave.status !== 'Pending HR') return false;
        if (isSuperAdmin(currentUser)) return true;
        if (hasPermission(currentUser, 'leave.approve_hr')) return true;
        return ['HR Admin', 'Management'].includes(userRole);
    }, [isApplicant, leave.status, currentUser, userRole]);

    const isApprover = canApprove;
    const isIntermediateLevel = (leave.currentApprovalLevel || 1) < (leave.totalApprovalLevels || 1);
    const nextLevelNum = (leave.currentApprovalLevel || 1) + 1;

            const handleApproverAction = useCallback(
                async (actionType: 'approve' | 'reject' | 'return') => {
                    const activeComment = reviewComment.trim() || returnComments.trim();
                    if (actionType === 'return' && !activeComment) {
                        setReturnModalVisible(true);
                        return;
                    }

                    const title =
                        actionType === 'approve'
                            ? isIntermediateLevel
                                ? `Allow to Level ${nextLevelNum}`
                                : 'Approve Leave Request'
                            : actionType === 'reject'
                                ? 'Reject Leave'
                                : 'Return for Clarification';

                    const msg =
                        actionType === 'approve'
                            ? isIntermediateLevel
                                ? `Allow this request and forward to Level ${nextLevelNum} reviewer?`
                                : 'Grant final approval for this leave request?'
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
                                                            const res = await apiClient.post(`/leaves/${leave.id}/return`, {
                                                                comments: activeComment,
                                                            });
                                                            Alert.alert('Returned', res.data?.message || 'Leave request returned to employee.');
                                                            setReturnModalVisible(false);
                                                            setReturnComments('');
                                                            setReviewComment('');
                                                            setLeave((prev: any) => ({
                                                                ...prev,
                                                                status: 'Returned',
                                                                managerComments: activeComment,
                                                                reason: `[Returned by Approver: ${activeComment}] ${prev.reason || ''}`,
                                                                approvalTrail: res.data?.approvalTrail || prev.approvalTrail,
                                                            }));
                                                        } else if (actionType === 'reject') {
                                                            const res = await apiClient.post(`/leaves/${leave.id}/manager-review`, {
                                                                action: 'Rejected',
                                                                comments: activeComment || undefined,
                                                            });
                                                            Alert.alert('Rejected', res.data?.message || 'Leave request rejected.');
                                                            setLeave((prev: any) => ({
                                                                ...prev,
                                                                status: 'Rejected',
                                                                approvalTrail: res.data?.approvalTrail || prev.approvalTrail,
                                                            }));
                                                        } else {
                                                            // actionType === 'approve'
                                                            const actionName = isIntermediateLevel ? 'Allowed' : 'Approved';
                                                            const res = await apiClient.post(`/leaves/${leave.id}/manager-review`, {
                                                                action: actionName,
                                                                comments: activeComment || undefined,
                                                            });
                                                            Alert.alert(
                                                                'Success',
                                                                res.data?.message || (isIntermediateLevel
                                                                    ? `Leave allowed and forwarded to Level ${nextLevelNum}.`
                                                                    : 'Leave request fully approved.')
                                                            );
                                                            setLeave((prev: any) => ({
                                                                ...prev,
                                                                status: res.data?.status || (isIntermediateLevel ? 'Pending' : 'Approved'),
                                                                currentApprovalLevel: res.data?.currentApprovalLevel ?? prev.currentApprovalLevel,
                                                                totalApprovalLevels: res.data?.totalApprovalLevels ?? prev.totalApprovalLevels,
                                                                approverId: res.data?.approverId ?? prev.approverId,
                                                                approvalTrail: res.data?.approvalTrail || prev.approvalTrail,
                                                                managerComments: activeComment || prev.managerComments,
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
[leave.id, isIntermediateLevel, nextLevelNum, reviewComment, returnComments]
    );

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
            setReviewComment('');
            setLeave((prev: any) => ({
                ...prev,
                status: 'Returned',
                managerComments: returnComments.trim(),
                reason: `[Returned by Approver: ${returnComments.trim()}] ${prev.reason || ''}`,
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

    if (loadingDetail) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <View style={styles.navBar}>
                    <TouchableOpacity
                        style={styles.backButton}
                        onPress={() => navigation.goBack()}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.backButtonText}>‹</Text>
                    </TouchableOpacity>
                    <Text style={styles.navTitle}>Leave Details</Text>
                </View>
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color="#18181b" />
                    <Text style={{ marginTop: 12, color: '#71717a', fontSize: 13 }}>Loading leave details...</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* Top Navigation */}
            <View style={styles.navBar}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                    activeOpacity={0.7}
                >
                    <Text style={styles.backButtonText}>‹</Text>
                </TouchableOpacity>
                <Text style={styles.navTitle}>
                    {leave.requestNumber || (leave.id ? `REQ-${leave.id.slice(0, 6).toUpperCase()}` : 'Leave Request')}
                </Text>
                <View style={[styles.badge, getBadgeStyle(leave.status)]}>
                    <Text style={[styles.badgeText, getBadgeTextStyle(leave.status)]}>
                        {leave.status || 'Pending'}
                    </Text>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* 1. OVERVIEW HERO CARD */}
                <View style={styles.card}>
                    <Text style={styles.leaveTypeHeader}>
                        {leave.leaveType?.name || leave.leaveTypeName || 'Privilege Leave (PL)'}
                    </Text>

                    <View style={styles.tilesRow}>
                        <View style={styles.tile}>
                            <Text style={styles.tileLabel}>Dates</Text>
                            <Text style={styles.tileValue} numberOfLines={1}>{formattedDates}</Text>
                        </View>
                        <View style={styles.tile}>
                            <Text style={styles.tileLabel}>Duration</Text>
                            <Text style={styles.tileValue}>
                                {totalDaysCount} {totalDaysCount === 1 ? 'day' : 'days'}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.metaRow}>
                        <Text style={styles.metaLabel}>Reason: </Text>
                        <Text style={styles.metaValue}>
                            {leave.reason || 'Family function / Personal commitment'}
                        </Text>
                    </View>

                    <Text style={styles.appliedText}>
                        Applied by {employeeName} on {formattedAppliedTime}
                    </Text>
                </View>

                {/* 2. APPROVAL WORKFLOW PROGRESS CARD */}
                <View style={styles.card}>
                    <Text style={styles.sectionHeader}>Approval Workflow</Text>

                    {/* Step 1: Submission */}
                    <View style={styles.timelineItem}>
                        <View style={styles.timelineLeft}>
                            <View style={[styles.circleDot, { backgroundColor: '#18181b' }]} />
                            <View style={styles.verticalLine} />
                        </View>
                        <View style={styles.timelineRight}>
                            <Text style={styles.stepTitle}>Request Submitted</Text>
                            <Text style={styles.stepSubtitle}>
                                {employeeName} · {formattedAppliedTime}
                            </Text>
                        </View>
                    </View>

                                {/* Dynamic Multi-Level Timeline */}
                                {leave.totalApprovalLevels === 0 || leave.user?.role === 'Super Admin' ? (
                                    <View style={[styles.timelineItem, { marginBottom: 0 }]}>
                                        <View style={styles.timelineLeft}>
                                            <View style={[styles.circleDot, { backgroundColor: '#16a34a' }]} />
                                        </View>
                                                <View style={styles.timelineRight}>
                                                    <Text style={styles.stepTitle}>Auto-Approved (Super Admin)</Text>
                                                    <Text style={styles.stepSubtitle}>
                                                        Zero approvals required · Direct quota deduction
                                                    </Text>
                                                </View>
                                            </View>
                                            ) : (
                                            Array.from({length: Math.max(1, leave.totalApprovalLevels || 1) }, (_, i) => i + 1).map((lvl, index, arr) => {
                        const isLast = index === arr.length - 1;
                        const trailEntry = (leave.approvalTrail || []).find((t: any) => t.level === lvl);
                                            const currentLvl = leave.currentApprovalLevel || 1;
                                            const isPendingCurrent = currentLvl === lvl && leave.status === 'Pending';
                        const isPastLevel = currentLvl > lvl || leave.status === 'Approved';

                                            let dotColor = '#e4e4e7';
                                            let title = `Level ${lvl} Review`;
                                            let subtitle = isLast ? 'Final Approval' : `Advances to Level ${lvl + 1}`;

                                            if (trailEntry) {
                            if (trailEntry.action === 'Approved' || trailEntry.action === 'Allowed') {
                                                dotColor = '#16a34a';
                                            title = isLast ? `Level ${lvl}: Final Approved` : `Level ${lvl}: Allowed`;
                                            subtitle = `${trailEntry.approverName} · ${new Date(trailEntry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
                            } else if (trailEntry.action === 'Returned') {
                                                dotColor = '#d97706';
                                            title = `Level ${lvl}: Returned for Clarification`;
                                            subtitle = `${trailEntry.approverName} · Action required by employee`;
                            } else if (trailEntry.action === 'Rejected') {
                                                dotColor = '#dc2626';
                                            title = `Level ${lvl}: Rejected`;
                                            subtitle = `${trailEntry.approverName} · Request stopped`;
                            }
                        } else if (isPendingCurrent) {
                                                dotColor = '#2563eb';
                                            title = `Level ${lvl}: Awaiting Review`;
                                            subtitle = `${approverName} · In Progress`;
                        } else if (!isPastLevel) {
                                                dotColor = '#e4e4e7';
                                            title = `Level ${lvl}: Pending Previous Step`;
                                            subtitle = `Waiting for Level ${lvl - 1} clearance`;
                        }

                                            return (
                                            <View key={lvl} style={[styles.timelineItem, isLast && { marginBottom: 0 }]}>
                                                <View style={styles.timelineLeft}>
                                                    <View style={[styles.circleDot, { backgroundColor: dotColor }]} />
                                                    {!isLast && <View style={styles.verticalLine} />}
                                                </View>
                                                <View style={styles.timelineRight}>
                                    <Text style={styles.stepTitle}>{title}</Text>
                                    <Text style={styles.stepSubtitle}>{subtitle}</Text>
                                    {trailEntry?.remarks ? (
                                                        <Text style={styles.quoteComment}>"{trailEntry.remarks}"</Text>
                                                    ) : null}
                                                </View>
                                            </View>
                                        );
                    })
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

                                {/* 4. APPROVER CONTROLS OR APPLICANT CANCEL / EDIT BANNER */}
                                {isApprover ? (
                                    <View style={styles.approverPanel}>
                                        <View style={styles.approverPanelHeader}>
                                            <Text style={styles.approverPanelTitle}>
                                                {canApproveAsHr
                                                    ? 'HR Clearance Review'
                                                    : isIntermediateLevel
                                                        ? `Level ${leave.currentApprovalLevel || 1} Reviewer Action`
                                                        : `Level ${leave.currentApprovalLevel || 1} Final Reviewer Action`}
                                            </Text>
                                            <Text style={styles.approverPanelSub}>
                                                {isIntermediateLevel
                                                    ? `Allow this request to forward it to Level ${nextLevelNum} review, return for edits, or reject.`
                                                    : 'Grant final approval, return for edits, or reject.'}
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
                                                        {isIntermediateLevel ? `✓ Allow (Level ${nextLevelNum})` : (canApproveAsHr ? '✓ Final Approve' : '✓ Approve')}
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
                                        {/* If Returned: Allow applicant to Edit & Resubmit the leave request */}
                                        {leave.status === 'Returned' && (
                                            <View style={styles.actionCard}>
                                                <View style={styles.returnedCalloutBox}>
                                                    <Text style={styles.returnedCalloutTitle}>Clarification Requested</Text>
                                                    <Text style={styles.returnedCalloutText}>
                                                        Your approver has returned this leave request. Please review the comments, update dates, reason or attach files, and resubmit.
                                                    </Text>
                                                </View>
                                                <TouchableOpacity
                                                    style={styles.editLeaveBtn}
                                                    onPress={() => navigation.navigate('EditLeaveRequest', { leaveId: leave.id, leave })}
                                                    activeOpacity={0.8}
                                                >
                                                    <Text style={styles.editLeaveBtnText}>✏️ Edit & Resubmit Request</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}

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

                                {/* RETURN REASON MODAL (Accessible directly or when returning without inline comment) */}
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

                                {leave.status === 'Returned' && !isApplicant && (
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
                return {backgroundColor: '#18181b', borderWidth: 0 };
                case 'Returned':
                return {backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fcd34d' };
                case 'Rejected':
                case 'Cancelled':
                return {backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fca5a5' };
                default:
                return {backgroundColor: '#f4f4f5', borderWidth: 1, borderColor: '#e4e4e7' };
    }
};

const getBadgeTextStyle = (status: string) => {
    switch (status) {
        case 'Approved':
                return {color: '#ffffff' };
                case 'Returned':
                return {color: '#92400e' };
                case 'Rejected':
                case 'Cancelled':
                return {color: '#991b1b' };
                default:
                return {color: '#18181b' };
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
                justifyContent: 'space-between',
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.background,
    },
                backButton: {
                    paddingRight: 10,
                paddingVertical: 4,
    },
                backButtonText: {
                    fontSize: 26,
                fontWeight: '300',
                color: colors.textPrimary,
                lineHeight: 28,
    },
                navTitle: {
                    fontSize: 15,
                fontWeight: '800',
                color: colors.textPrimary,
                letterSpacing: -0.3,
                flex: 1,
                marginLeft: 4,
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
                scrollContent: {
                    padding: 16,
                paddingBottom: 32,
    },
                card: {
                    backgroundColor: colors.surface,
                borderRadius: 14,
                padding: 16,
                borderWidth: 1,
                borderColor: colors.border,
                marginBottom: 16,
                shadowColor: '#000',
                shadowOffset: {width: 0, height: 2 },
                shadowOpacity: 0.04,
                shadowRadius: 4,
                elevation: 1,
    },
                leaveTypeHeader: {
                    fontSize: 18,
                fontWeight: '800',
                color: colors.textPrimary,
                letterSpacing: -0.5,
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
                marginTop: 4,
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
                width: 20,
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
                marginBottom: 16,
    },
                cancelRequestBtnText: {
                    color: colors.primaryText,
                fontSize: 14,
                fontWeight: '700',
    },
                actionCard: {
                    backgroundColor: '#fffbeb',
                borderRadius: 14,
                padding: 16,
                marginBottom: 16,
                borderWidth: 1,
                borderColor: '#fcd34d',
    },
                returnedCalloutBox: {
                    marginBottom: 12,
    },
                returnedCalloutTitle: {
                    fontSize: 14,
                fontWeight: '800',
                color: '#92400e',
                marginBottom: 4,
    },
                returnedCalloutText: {
                    fontSize: 12.5,
                color: '#b45309',
                lineHeight: 18,
    },
                editLeaveBtn: {
                    backgroundColor: '#d97706',
                borderRadius: 10,
                paddingVertical: 12,
                alignItems: 'center',
                justifyContent: 'center',
    },
                editLeaveBtnText: {
                    color: '#ffffff',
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
                marginBottom: 16,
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
                shadowOffset: {width: 0, height: 2 },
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
                shadowOffset: {width: 0, height: 4 },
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
