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
            <SafeAreaView className="flex-1" style={{ backgroundColor: colors.background }}>
                <View className="flex-row items-center justify-between px-4 py-3 border-b" style={{ borderColor: colors.border, backgroundColor: colors.background }}>
                    <TouchableOpacity
                        className="pr-[10px] py-1"
                        onPress={() => navigation.goBack()}
                        activeOpacity={0.7}
                    >
                        <Text className="text-[26px] leading-[28px]" style={{ fontWeight: '300', color: colors.textPrimary }}>‹</Text>
                    </TouchableOpacity>
                    <Text className="text-[15px] font-extrabold flex-1 ml-1" style={{ color: colors.textPrimary, letterSpacing: -0.3 }}>Leave Details</Text>
                </View>
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color="#18181b" />
                    <Text style={{ marginTop: 12, color: '#71717a', fontSize: 13 }}>Loading leave details...</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView className="flex-1" style={{ backgroundColor: colors.background }}>
            {/* Top Navigation */}
            <View className="flex-row items-center justify-between px-4 py-3 border-b" style={{ borderColor: colors.border, backgroundColor: colors.background }}>
                <TouchableOpacity
                    className="pr-[10px] py-1"
                    onPress={() => navigation.goBack()}
                    activeOpacity={0.7}
                >
                    <Text className="text-[26px] leading-[28px]" style={{ fontWeight: '300', color: colors.textPrimary }}>‹</Text>
                </TouchableOpacity>
                <Text className="text-[15px] font-extrabold flex-1 ml-1" style={{ color: colors.textPrimary, letterSpacing: -0.3 }}>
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
                <View className="rounded-xl p-4 border mb-4 shadow-md" style={{ backgroundColor: colors.surface, borderColor: colors.border, shadowColor: '#000', shadowOffset: {width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 4 }}>
                    <Text className="text-[18px] font-extrabold" style={{ color: colors.textPrimary, letterSpacing: -0.5 }}>
                        {leave.leaveType?.name || leave.leaveTypeName || 'Privilege Leave (PL)'}
                    </Text>

                    <View className="flex-row gap-3 my-4">
                        <View className="flex-1 rounded-xl px-[14px] py-3 border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                            <Text className="text-[11px] font-semibold mb-1 uppercase" style={{ color: colors.textMuted }}>Dates</Text>
                            <Text className="text-[14px] font-extrabold" style={{ color: colors.textPrimary }} numberOfLines={1}>{formattedDates}</Text>
                        </View>
                        <View className="flex-1 rounded-xl px-[14px] py-3 border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                            <Text className="text-[11px] font-semibold mb-1 uppercase" style={{ color: colors.textMuted }}>Duration</Text>
                            <Text className="text-[14px] font-extrabold" style={{ color: colors.textPrimary }}>
                                {totalDaysCount} {totalDaysCount === 1 ? 'day' : 'days'}
                            </Text>
                        </View>
                    </View>

                    <View className="flex-row mt-1">
                        <Text className="text-[13px] font-semibold" style={{ color: colors.textSecondary }}>Reason: </Text>
                        <Text className="text-[13px] font-medium flex-1" style={{ color: colors.textPrimary }}>
                            {leave.reason || 'Family function / Personal commitment'}
                        </Text>
                    </View>

                    <Text className="text-[12px] mt-2 border-t pt-2" style={{ color: colors.textMuted, borderColor: colors.borderSubtle }}>
                        Applied by {employeeName} on {formattedAppliedTime}
                    </Text>
                </View>

                {/* 2. APPROVAL WORKFLOW PROGRESS CARD */}
                <View className="rounded-xl p-4 border mb-4 shadow-md" style={{ backgroundColor: colors.surface, borderColor: colors.border, shadowColor: '#000', shadowOffset: {width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 4 }}>
                    <Text className="text-[16px] font-extrabold mb-4" style={{ color: colors.textPrimary }}>Approval Workflow</Text>

                    {/* Step 1: Submission */}
                    <View className="flex-row mb-3">
                        <View className="items-center w-5 mr-[10px]">
                            <View style={[styles.circleDot, { backgroundColor: '#18181b' }]} />
                            <View className="w-[2px] flex-1 my-1" style={{ backgroundColor: colors.border }} />
                        </View>
                        <View className="flex-1 pb-[14px]">
                            <Text className="text-[14px] font-bold" style={{ color: colors.textPrimary }}>Request Submitted</Text>
                            <Text className="text-[12px] mt-[2px]" style={{ color: colors.textMuted }}>
                                {employeeName} · {formattedAppliedTime}
                            </Text>
                        </View>
                    </View>

                                {/* Dynamic Multi-Level Timeline */}
                                {leave.totalApprovalLevels === 0 || leave.user?.role === 'Super Admin' ? (
                                    <View style={[styles.timelineItem, { marginBottom: 0 }]}>
                                        <View className="items-center w-5 mr-[10px]">
                                            <View style={[styles.circleDot, { backgroundColor: '#16a34a' }]} />
                                        </View>
                                                <View className="flex-1 pb-[14px]">
                                                    <Text className="text-[14px] font-bold" style={{ color: colors.textPrimary }}>Auto-Approved (Super Admin)</Text>
                                                    <Text className="text-[12px] mt-[2px]" style={{ color: colors.textMuted }}>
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
                                                <View className="items-center w-5 mr-[10px]">
                                                    <View style={[styles.circleDot, { backgroundColor: dotColor }]} />
                                                    {!isLast && <View className="w-[2px] flex-1 my-1" style={{ backgroundColor: colors.border }} />}
                                                </View>
                                                <View className="flex-1 pb-[14px]">
                                    <Text className="text-[14px] font-bold" style={{ color: colors.textPrimary }}>{title}</Text>
                                    <Text className="text-[12px] mt-[2px]" style={{ color: colors.textMuted }}>{subtitle}</Text>
                                    {trailEntry?.remarks ? (
                                                        <Text className="text-[12px] mt-1" style={{ color: colors.textSecondary, fontStyle: 'italic' }}>"{trailEntry.remarks}"</Text>
                                                    ) : null}
                                                </View>
                                            </View>
                                        );
                    })
                )}
                                    </View>

            {/* 3. ATTACHMENTS CARD */}
                                <View className="rounded-xl p-4 border mb-4 shadow-md" style={{ backgroundColor: colors.surface, borderColor: colors.border, shadowColor: '#000', shadowOffset: {width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 4 }}>
                                    <Text className="text-[16px] font-extrabold mb-4" style={{ color: colors.textPrimary }}>Attachments</Text>
                                    {leave.attachmentUrl ? (
                                        <TouchableOpacity
                                            className="py-1"
                                            onPress={() => Alert.alert('Attachment', leave.attachmentUrl)}
                                        >
                                            <Text className="text-[13px] font-semibold" style={{ color: colors.textPrimary }}>📎 {leave.attachmentUrl}</Text>
                                        </TouchableOpacity>
                                    ) : (
                                        <Text className="text-[13px]" style={{ color: colors.textMuted }}>None attached</Text>
                                    )}
                                </View>

                                {/* 4. APPROVER CONTROLS OR APPLICANT CANCEL / EDIT BANNER */}
                                {isApprover ? (
                                    <View className="bg-[#ffffff] rounded-xl p-4 mb-4 border border-[#e2e8f0] shadow-md" style={{ shadowColor: '#000', shadowOpacity: 0.04, shadowOffset: {width: 0, height: 2 }, shadowRadius: 4 }}>
                                        <View className="mb-3">
                                            <Text className="text-[15px] font-bold text-[#0f172a]">
                                                {canApproveAsHr
                                                    ? 'HR Clearance Review'
                                                    : isIntermediateLevel
                                                        ? `Level ${leave.currentApprovalLevel || 1} Reviewer Action`
                                                        : `Level ${leave.currentApprovalLevel || 1} Final Reviewer Action`}
                                            </Text>
                                            <Text className="text-[12px] text-[#64748b] mt-[2px]">
                                                {isIntermediateLevel
                                                    ? `Allow this request to forward it to Level ${nextLevelNum} review, return for edits, or reject.`
                                                    : 'Grant final approval, return for edits, or reject.'}
                                            </Text>
                                        </View>

                                        <Text className="text-[12px] font-semibold text-[#334155] mb-[6px]">Review Notes / Clarification Comments</Text>
                                        <TextInput
                                            className="border border-[#cbd5e1] rounded-lg px-3 py-[10px] text-[13px] text-[#0f172a] bg-[#f8fafc] mb-[14px] min-h-[70px]" style={{ textAlignVertical: 'top' }}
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
                                            <View className="flex-row gap-2">
                                                <TouchableOpacity
                                                    style={[styles.approverBtn, styles.approveBtn]}
                                                    onPress={() => handleApproverAction('approve')}
                                                    activeOpacity={0.8}
                                                >
                                                    <Text className="text-[#ffffff] text-[12px] font-bold">
                                                        {isIntermediateLevel ? `✓ Allow (Level ${nextLevelNum})` : (canApproveAsHr ? '✓ Final Approve' : '✓ Approve')}
                                                    </Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.approverBtn, styles.returnBtn]}
                                                    onPress={() => handleApproverAction('return')}
                                                    activeOpacity={0.8}
                                                >
                                                    <Text className="text-[#ffffff] text-[12px] font-bold">↩ Return</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.approverBtn, styles.rejectBtn]}
                                                    onPress={() => handleApproverAction('reject')}
                                                    activeOpacity={0.8}
                                                >
                                                    <Text className="text-[#ffffff] text-[12px] font-bold">✕ Reject</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}
                                    </View>
                                ) : isApplicant ? (
                                    <>
                                        {/* If Returned: Allow applicant to Edit & Resubmit the leave request */}
                                        {leave.status === 'Returned' && (
                                            <View className="bg-[#fffbeb] rounded-xl p-4 mb-4 border border-[#fcd34d]">
                                                <View className="mb-3">
                                                    <Text className="text-[14px] font-extrabold text-[#92400e] mb-1">Clarification Requested</Text>
                                                    <Text className="text-[12.5px] text-[#b45309] leading-[18px]">
                                                        Your approver has returned this leave request. Please review the comments, update dates, reason or attach files, and resubmit.
                                                    </Text>
                                                </View>
                                                <TouchableOpacity
                                                    className="bg-[#d97706] rounded-lg py-3 items-center justify-center"
                                                    onPress={() => navigation.navigate('EditLeaveRequest', { leaveId: leave.id, leave })}
                                                    activeOpacity={0.8}
                                                >
                                                    <Text className="text-[#ffffff] text-[14px] font-bold">✏️ Edit & Resubmit Request</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}

                                        {canCancel && (
                                            <View className="rounded-xl border p-[14px] mb-4" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                                                <Text className="text-[12px] leading-[18px]" style={{ color: colors.textSecondary }}>
                                                    You can cancel all or some of the remaining days. Your approver will review the cancellation and quota will be restored.
                                                </Text>
                                            </View>
                                        )}

                                        {canCancel && (
                                            <TouchableOpacity
                                                className="rounded-xl py-[14px] items-center justify-center mb-4" style={{ backgroundColor: colors.primary }}
                                                onPress={handleCancellation}
                                                disabled={loadingAction}
                                                activeOpacity={0.8}
                                            >
                                                {loadingAction ? (
                                                    <ActivityIndicator color="#ffffff" size="small" />
                                                ) : (
                                                    <Text className="text-[14px] font-bold" style={{ color: colors.primaryText }}>Request Cancellation</Text>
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
                                    <View className="flex-1 justify-center items-center p-5" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                                        <View className="bg-[#ffffff] rounded-2xl p-5 max-w-105 shadow-md" style={{ width: '100%', shadowColor: '#000', shadowOffset: {width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 10 }}>
                                            <Text className="text-[17px] font-bold text-[#0f172a] mb-1">Return for Clarification</Text>
                                            <Text className="text-[12px] text-[#64748b] mb-[14px] leading-[18px]">
                                                Provide details on what needs modification (e.g. adjust dates, attach medical proof, or hand over tasks).
                                            </Text>

                                            <TextInput
                                                className="bg-[#f8fafc] rounded-lg border border-[#e2e8f0] p-3 text-[13px] text-[#0f172a] min-h-20 mb-4" style={{ textAlignVertical: 'top' }}
                                                placeholder="Enter reason for returning..."
                                                placeholderTextColor="#9ca3af"
                                                value={returnComments}
                                                onChangeText={setReturnComments}
                                                multiline
                                                numberOfLines={3}
                                            />

                                            <View className="flex-row gap-[10px]">
                                                <TouchableOpacity
                                                    className="flex-1 py-3 rounded-lg border border-[#e2e8f0] items-center"
                                                    onPress={() => {
                                                        setReturnModalVisible(false);
                                                        setReturnComments('');
                                                    }}
                                                >
                                                    <Text className="text-[13px] font-semibold text-[#64748b]">Cancel</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    className="flex-1 py-3 rounded-lg bg-[#d97706] items-center"
                                                    onPress={handleReturnSubmit}
                                                    disabled={loadingAction}
                                                >
                                                    {loadingAction ? (
                                                        <ActivityIndicator color="#ffffff" size="small" />
                                                    ) : (
                                                        <Text className="text-[13px] font-bold text-[#ffffff]">Submit Return</Text>
                                                    )}
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    </View>
                                </Modal>

                                {leave.status === 'Cancelled' && (
                                    <View className="p-[14px] rounded-xl items-center border mb-4" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                                        <Text className="text-[13px] font-semibold" style={{ color: colors.textMuted }}>This leave request has been cancelled.</Text>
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
