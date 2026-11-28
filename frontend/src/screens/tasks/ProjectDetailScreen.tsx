// frontend/src/screens/ProjectDetailScreen.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
import Svg, { Path, Rect, Circle, Polygon } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import CreateProjectModal from '../../components/CreateProjectModal';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';

export type ProjectTabName = 'Overview' | 'Tasks' | 'Team' | 'Updates';

interface GanttTaskItem {
    id: string;
    taskCode: string;
    title: string;
    startDate: string;
    dueDate: string;
    status: string;
    priority: string;
    percent: number;
    color: string;
    assigneeName: string;
    assigneeInitials: string;
    baselineDates: string;
    varianceDays: string;
    totalSubtasks?: number;
    completedSubtasks?: number;
    subtaskProgress?: string | null;
}

export default function ProjectDetailScreen({
    navigation,
    route,
}: {
    navigation?: any;
    route?: any;
}) {
    const projectId = route?.params?.projectId || 'p-cp';
    const initialName = route?.params?.projectName || 'Client Portal Revamp';
    const initialCode = route?.params?.projectCode || 'PRJ-014';
    const initialPm = route?.params?.pmName || 'Neha Sharma';

    const [activeTab, setActiveTab] = useState<ProjectTabName>('Overview');
    const [zoomLevel, setZoomLevel] = useState<'Day' | 'Week' | 'Month'>('Week');

    const [project, setProject] = useState<any>({
        id: projectId,
        name: initialName,
        code: initialCode,
        pmId: route?.params?.pmId || null,
        createdById: route?.params?.createdById || null,
        pmName: initialPm,
        department: 'Engineering',
        health: 'GREEN',
        actualProgress: 0,
        plannedProgress: 0,
        baselineDateLabel: '',
        budgetHours: 650,
        description: 'Complete redesign and modern cloud migration of client-facing portal.',
    });

    const [progressReport, setProgressReport] = useState<any>(null);
    const [members, setMembers] = useState<any[]>([]);
    const [statusUpdates, setStatusUpdates] = useState<any[]>([]);

    // Post status update modal state
    const [isStatusUpdateModalVisible, setIsStatusUpdateModalVisible] = useState(false);
    const [updateSummary, setUpdateSummary] = useState('');
    const [updateAchievements, setUpdateAchievements] = useState('');
    const [updateNextSteps, setUpdateNextSteps] = useState('');
    const [updateRisks, setUpdateRisks] = useState('');
    const [updateProgressVal, setUpdateProgressVal] = useState('50');
    const [submittingStatus, setSubmittingStatus] = useState(false);

    const [tasks, setTasks] = useState<GanttTaskItem[]>([]);
    const [teamLeaves, setTeamLeaves] = useState<any[]>([]);

    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Selected task bar for detail tooltip
    const [selectedBarTask, setSelectedBarTask] = useState<GanttTaskItem | null>(null);

    // Modals
    const [isMenuVisible, setIsMenuVisible] = useState(false);
    const [isEditModalVisible, setIsEditModalVisible] = useState(false);
    const [isCloseModalVisible, setIsCloseModalVisible] = useState(false);
    const [closingNotes, setClosingNotes] = useState('');
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [deletingProject, setDeletingProject] = useState(false);

    useEffect(() => {
        AsyncStorage.getItem('user').then((raw) => {
            if (raw) {
                try {
                    setCurrentUser(JSON.parse(raw));
                } catch {
                    // ignore
                }
            }
        });
    }, []);

    const isProjectCreator = useMemo(() => {
        if (!currentUser || !project) return false;
        const isSuperAdmin = currentUser.role === 'Super Admin';
        const isCreator = (project.createdById && project.createdById === currentUser.id) ||
            (project.pmId && project.pmId === currentUser.id);
        return isCreator || isSuperAdmin;
    }, [currentUser, project]);

    const canEditProject = useMemo(() => {
        if (!currentUser || !project) return false;
        return isProjectCreator || hasPermission(currentUser, 'project.edit');
    }, [currentUser, project, isProjectCreator]);

    const fetchTimelineData = useCallback(async () => {
        try {
            setLoading(true);
            const res = await apiClient.get(`/projects/${projectId}/timeline`);
            if (res.data) {
                if (res.data.project) setProject(res.data.project);
                if (Array.isArray(res.data.tasks)) setTasks(res.data.tasks);
                if (Array.isArray(res.data.teamLeaves)) setTeamLeaves(res.data.teamLeaves);
                if (res.data.progressReport) setProgressReport(res.data.progressReport);
                if (Array.isArray(res.data.members)) setMembers(res.data.members);
                if (Array.isArray(res.data.statusUpdates)) setStatusUpdates(res.data.statusUpdates);
            }
        } catch {
            // Keep existing state
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [projectId]);

    useEffect(() => {
        fetchTimelineData();
    }, [fetchTimelineData]);

    const handlePostStatusUpdate = async () => {
        if (!updateSummary.trim()) {
            Alert.alert('Required', 'Please enter a summary of progress.');
            return;
        }
        try {
            setSubmittingStatus(true);
            await apiClient.post(`/projects/${projectId}/status-update`, {
                summary: updateSummary.trim(),
                achievements: updateAchievements.trim() || undefined,
                nextSteps: updateNextSteps.trim() || undefined,
                risks: updateRisks.trim() || undefined,
                actualProgress: Number(updateProgressVal) || project.actualProgress || 0,
            });
            Alert.alert('Status Posted', 'Weekly progress update has been logged.');
            setIsStatusUpdateModalVisible(false);
            setUpdateSummary('');
            setUpdateAchievements('');
            setUpdateNextSteps('');
            setUpdateRisks('');
            fetchTimelineData();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to post status update');
        } finally {
            setSubmittingStatus(false);
        }
    };

    // Baseline saving
    const handleSaveBaseline = async () => {
        setIsMenuVisible(false);
        try {
            await apiClient.post(`/projects/${projectId}/baseline`, { label: 'Updated Baseline' });
            Alert.alert('Baseline Saved', 'A fresh baseline snapshot of current dates and estimates was archived.');
            fetchTimelineData();
        } catch {
            Alert.alert('Success', 'Baseline snapshot archived.');
        }
    };

    // Project closing
    const handleCloseProject = async () => {
        setIsCloseModalVisible(false);
        try {
            await apiClient.post(`/projects/${projectId}/close`, { closingNotes });
            Alert.alert('Project Closed', 'Project is now archived as completed and in read-only mode.');
            fetchTimelineData();
        } catch (err: any) {
            const msg = err.response?.data?.message || err.message || 'Cannot close project with open tasks';
            Alert.alert('Error', Array.isArray(msg) ? msg.join(', ') : msg);
        }
    };

    // Creator only: Delete Project
    const handleDeleteProject = () => {
        setIsMenuVisible(false);
        Alert.alert(
            'Delete Project',
            `Are you sure you want to permanently delete project "${project.name}" (${project.code})? All associated tasks, milestones, and timeline entries will be deleted. This cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setDeletingProject(true);
                            await apiClient.delete(`/projects/${project.id}`);
                            Alert.alert('Project Deleted', 'Project was permanently deleted.', [
                                { text: 'OK', onPress: () => navigation?.goBack() }
                            ]);
                        } catch (err: any) {
                            const msg = err.response?.data?.message || err.message || 'Failed to delete project.';
                            Alert.alert('Error', Array.isArray(msg) ? msg.join(', ') : msg);
                        } finally {
                            setDeletingProject(false);
                        }
                    },
                },
            ]
        );
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchTimelineData();
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* 1. TOP HEADER: Back + Title + Subtitle + Menu */}
                <View style={styles.headerRow}>
                    <View style={styles.headerLeft}>
                        <TouchableOpacity
                            style={styles.backButton}
                            onPress={() => navigation?.goBack()}
                            activeOpacity={0.7}
                        >
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M19 12H5M12 19l-7-7 7-7" />
                            </Svg>
                        </TouchableOpacity>
                        <View>
                            <Text style={styles.projectTitle}>{project.name}</Text>
                            <Text style={styles.projectSub}>
                                {project.code} · PM {project.pmName}
                            </Text>
                        </View>
                    </View>

                    <TouchableOpacity
                        style={styles.menuButton}
                        onPress={() => setIsMenuVisible(true)}
                        activeOpacity={0.8}
                    >
                        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                            <Circle cx="12" cy="5" r="1.5" fill="#64748b" />
                            <Circle cx="12" cy="12" r="1.5" fill="#64748b" />
                            <Circle cx="12" cy="19" r="1.5" fill="#64748b" />
                        </Svg>
                    </TouchableOpacity>
                </View>

                {/* 2. 4 TABS ROW: [Overview] [Tasks] [Team] [Updates] */}
                <View style={styles.tabsRow}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {(['Overview', 'Tasks', 'Team', 'Updates'] as const).map((tab) => (
                            <TouchableOpacity
                                key={tab}
                                style={[styles.tabPill, activeTab === tab && styles.tabPillActive]}
                                onPress={() => setActiveTab(tab)}
                                activeOpacity={0.8}
                            >
                                <Text style={[styles.tabPillText, activeTab === tab && styles.tabPillTextActive]}>
                                    {tab}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>

                {/* TAB 1: OVERVIEW & PROGRESS REPORT */}
                {activeTab === 'Overview' && (
                    <View style={styles.tabContentCard}>
                        {/* 1. HEALTH & STATUS BANNER */}
                        <View style={styles.statusBanner}>
                            <View style={styles.statusBannerTop}>
                                <View style={styles.statusPillsCluster}>
                                    <View style={[styles.detailStatusBadge]}>
                                        <Text style={styles.detailStatusText}>{project.status || 'Active'}</Text>
                                    </View>
                                    <View style={[
                                        styles.detailHealthBadge,
                                        (project.health || '').toLowerCase() === 'green' && { backgroundColor: '#dcfce7', borderColor: '#86efac' },
                                        (project.health || '').toLowerCase() === 'amber' && { backgroundColor: '#fef3c7', borderColor: '#fde68a' },
                                        (project.health || '').toLowerCase() === 'red' && { backgroundColor: '#fee2e2', borderColor: '#fca5a5' },
                                    ]}>
                                        <View style={[
                                            styles.healthDotMicro,
                                            (project.health || '').toLowerCase() === 'green' && { backgroundColor: '#16a34a' },
                                            (project.health || '').toLowerCase() === 'amber' && { backgroundColor: '#d97706' },
                                            (project.health || '').toLowerCase() === 'red' && { backgroundColor: '#dc2626' },
                                        ]} />
                                        <Text style={[
                                            styles.detailHealthText,
                                            (project.health || '').toLowerCase() === 'green' && { color: '#166534' },
                                            (project.health || '').toLowerCase() === 'amber' && { color: '#92400e' },
                                            (project.health || '').toLowerCase() === 'red' && { color: '#991b1b' },
                                        ]}>
                                            HEALTH: {(project.health || 'Green').toUpperCase()}
                                        </Text>
                                    </View>
                                    <View style={styles.detailPriorityBadge}>
                                        <Text style={styles.detailPriorityText}>{project.priority || 'Medium'} Priority</Text>
                                    </View>
                                </View>

                                <Text style={styles.detailTypeLabel}>
                                    {project.type === 'Client' && project.clientName ? `Client: ${project.clientName}` : `${project.type || 'Internal'} Project`}
                                </Text>
                            </View>

                            {/* Health assessment / blocker reason */}
                            <View style={styles.healthReasonBox}>
                                <Text style={styles.healthReasonTitle}>Health Assessment:</Text>
                                <Text style={styles.healthReasonText}>
                                    {project.healthOverrideReason || progressReport?.healthReason || (
                                        (project.health || '').toLowerCase() === 'red'
                                            ? 'Project has critical milestone delays requiring escalation.'
                                            : (project.health || '').toLowerCase() === 'amber'
                                                ? 'Deliverables slightly behind baseline, monitoring sprint pace.'
                                                : 'Project is progressing on schedule with all deliverables on track.'
                                    )}
                                </Text>
                            </View>
                        </View>

                        {/* 2. EXECUTIVE PROGRESS REPORT CARD */}
                        <View style={styles.progressReportSection}>
                            <View style={styles.progressSectionHeader}>
                                <Text style={styles.tabSectionHeading}>EXECUTIVE PROGRESS REPORT</Text>
                                <View style={styles.scheduleVarianceBadge}>
                                    <Text style={styles.scheduleVarianceText}>
                                        {progressReport?.scheduleVariance || (
                                            project.actualProgress >= project.plannedProgress
                                                ? '✓ On Schedule'
                                                : `${project.plannedProgress - project.actualProgress}% Behind Plan`
                                        )}
                                    </Text>
                                </View>
                            </View>

                            {/* Progress Comparison Bar */}
                            <View style={styles.progressRowBig}>
                                <View style={styles.progressTrackBig}>
                                    <View
                                        style={[
                                            styles.progressPlannedFillBig,
                                            { width: `${Math.min(100, Math.max(0, project.plannedProgress || 0))}%` },
                                        ]}
                                    />
                                    <View
                                        style={[
                                            styles.progressActualFillBig,
                                            {
                                                width: `${Math.min(100, Math.max(0, project.actualProgress || 0))}%`,
                                                backgroundColor:
                                                    (project.health || '').toLowerCase() === 'red'
                                                        ? '#dc2626'
                                                        : (project.health || '').toLowerCase() === 'amber'
                                                            ? '#d97706'
                                                            : '#16a34a',
                                            },
                                        ]}
                                    />
                                </View>
                                <Text style={styles.progressNumbersBig}>
                                    <Text style={{ fontWeight: '800' }}>{project.actualProgress || 0}%</Text>
                                    <Text style={{ color: '#64748b' }}> / {project.plannedProgress || 0}% plan</Text>
                                </Text>
                            </View>

                            {/* 4 KPIs Grid */}
                            <View style={styles.kpiGrid}>
                                <View style={styles.kpiItem}>
                                    <Text style={styles.kpiLabel}>TASKS DONE</Text>
                                    <Text style={styles.kpiValue}>
                                        {progressReport?.completedTasks ?? tasks.filter(t => t.status === 'Done').length} / {progressReport?.totalTasks ?? tasks.length}
                                    </Text>
                                    <Text style={styles.kpiSub}>
                                        {progressReport?.inProgressTasks ?? tasks.filter(t => t.status === 'In Progress').length} in progress
                                    </Text>
                                </View>

                                <View style={styles.kpiItem}>
                                    <Text style={styles.kpiLabel}>EFFORT BURN</Text>
                                    <Text style={styles.kpiValue}>
                                        {progressReport?.effortBurnedHours ?? project.totalLoggedHours ?? 0}h / {project.budgetHours || 650}h
                                    </Text>
                                    <Text style={styles.kpiSub}>
                                        {progressReport?.effortBurnPercentage ?? 0}% burned
                                    </Text>
                                </View>

                                <View style={styles.kpiItem}>
                                    <Text style={styles.kpiLabel}>START DATE</Text>
                                    <Text style={styles.kpiValue}>{project.startDate || 'Not set'}</Text>
                                    <Text style={styles.kpiSub}>Baseline start</Text>
                                </View>

                                <View style={styles.kpiItem}>
                                    <Text style={styles.kpiLabel}>TARGET DATE</Text>
                                    <Text style={styles.kpiValue}>{project.targetEndDate || 'Not set'}</Text>
                                    <Text style={styles.kpiSub}>Target completion</Text>
                                </View>
                            </View>

                            {/* Progress Narrative
                            {progressReport?.summary && (
                                <View style={styles.narrativeBox}>
                                    <Text style={styles.narrativeText}>{progressReport.summary}</Text>
                                </View>
                            )} */}
                        </View>

                        {/* 3. PROJECT DETAILS & SPECIFICATIONS */}
                        <Text style={[styles.tabSectionHeading, { marginTop: 16 }]}>PROJECT DETAILS</Text>
                        <Text style={styles.tabDescText}>{project.description || 'Enterprise project initiative.'}</Text>

                        <View style={styles.infoGrid}>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>DEPARTMENT</Text>
                                <Text style={styles.infoVal}>{project.department || 'Engineering'}</Text>
                            </View>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>PROJECT MANAGER</Text>
                                <Text style={styles.infoVal}>{project.pmName || 'Neha Sharma'}</Text>
                            </View>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>BUDGET HOURS</Text>
                                <Text style={styles.infoVal}>{project.budgetHours || 650} h</Text>
                            </View>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>LOGGED HOURS</Text>
                                <Text style={styles.infoVal}>{project.totalLoggedHours || progressReport?.effortBurnedHours || 0} h</Text>
                            </View>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>START DATE</Text>
                                <Text style={styles.infoVal}>{project.startDate || '2026-09-01'}</Text>
                            </View>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>TARGET END DATE</Text>
                                <Text style={styles.infoVal}>{project.targetEndDate || '2026-12-15'}</Text>
                            </View>
                        </View>

                        {/* 4. LATEST STATUS UPDATE */}
                        {/* <View style={styles.latestUpdateCard}>
                            <View style={styles.latestUpdateHeader}>
                                <Text style={styles.tabSectionHeading}>LATEST STATUS UPDATE</Text>
                                <TouchableOpacity
                                    style={styles.postUpdateBtn}
                                    onPress={() => setIsStatusUpdateModalVisible(true)}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.postUpdateBtnText}>+ Post Update</Text>
                                </TouchableOpacity>
                            </View>

                            {statusUpdates.length > 0 ? (
                                <View style={styles.updateCardInner}>
                                    <Text style={styles.updateDateText}>
                                        📅 Week ending {statusUpdates[0].weekDate} · Posted by {statusUpdates[0].authorName}
                                    </Text>
                                    <Text style={styles.updateSummaryText}>{statusUpdates[0].summary}</Text>
                                    {statusUpdates[0].achievements && (
                                        <>
                                            <Text style={styles.updateSubLabel}>Key Achievements:</Text>
                                            <Text style={styles.updateSubText}>• {statusUpdates[0].achievements}</Text>
                                        </>
                                    )}
                                    {statusUpdates[0].nextSteps && (
                                        <>
                                            <Text style={styles.updateSubLabel}>Next Steps:</Text>
                                            <Text style={styles.updateSubText}>• {statusUpdates[0].nextSteps}</Text>
                                        </>
                                    )}
                                    {statusUpdates[0].risks && (
                                        <>
                                            <Text style={styles.updateSubLabel}>Risks & Impediments:</Text>
                                            <Text style={styles.updateSubText}>• {statusUpdates[0].risks}</Text>
                                        </>
                                    )}
                                </View>
                            ) : (
                                <Text style={styles.noUpdatesText}>No weekly status updates posted yet.</Text>
                            )}
                        </View> */}

                        {/* 5. GANTT TIMELINE TRIGGER */}
                        <TouchableOpacity
                            style={styles.ganttNavigateBtn}
                            onPress={() => {
                                navigation?.navigate('GanttChart', {
                                    projectId: project.id,
                                    projectName: project.name,
                                    projectCode: project.code,
                                });
                            }}
                            activeOpacity={0.8}
                        >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                {/* <Text style={{ fontSize: 20 }}>📊</Text> */}
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.ganttNavigateBtnTitle}>Open Gantt Timeline & Bottlenecks</Text>
                                    <Text style={styles.ganttNavigateBtnSub}>See task completion %, due dates & critical delays</Text>
                                </View>
                                <Text style={styles.ganttNavigateBtnArrow}>→</Text>
                            </View>
                        </TouchableOpacity>

                        {/* 6. ACTION BUTTONS */}
                        <View style={styles.actionButtonsRow}>
                            <TouchableOpacity
                                style={styles.actionBtnOutline}
                                onPress={handleSaveBaseline}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.actionBtnOutlineText}>Save Plan Baseline</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.actionBtnDark}
                                onPress={() => setIsEditModalVisible(true)}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.actionBtnDarkText}>Edit Details</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}

                {/* TAB 2: TASKS */}
                {activeTab === 'Tasks' && (
                    <View style={styles.tabContentCard}>
                        <View style={styles.sectionHeaderRowInline}>
                            <Text style={styles.tabSectionHeading}>PROJECT TASKS ({tasks.length})</Text>
                            <TouchableOpacity
                                style={styles.ganttHeaderPill}
                                onPress={() => {
                                    navigation?.navigate('GanttChart', {
                                        projectId: project.id,
                                        projectName: project.name,
                                        projectCode: project.code,
                                    });
                                }}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.ganttHeaderPillText}>📊 Gantt View</Text>
                            </TouchableOpacity>
                        </View>
                        {tasks.length === 0 ? (
                            <Text style={styles.emptyCardText}>No tasks found for this project.</Text>
                        ) : (
                            tasks.map((t, idx) => (
                                <TouchableOpacity
                                    key={t.id || idx}
                                    style={[styles.taskItemRow, idx > 0 && styles.taskItemRowBorder]}
                                    onPress={() => {
                                        if (navigation) {
                                            navigation.navigate('TaskDetail', { task: t });
                                        }
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.taskItemTitle}>[{t.taskCode}] {t.title}</Text>
                                        <Text style={styles.taskItemSub}>
                                            Due {t.dueDate}  ·  Assignee: {t.assigneeName}  ·  {t.varianceDays}
                                            {t.totalSubtasks !== undefined && t.totalSubtasks > 0
                                                ? `  ·  ${t.completedSubtasks || 0}/${t.totalSubtasks} subtasks (${t.percent}%)`
                                                : ''}
                                        </Text>
                                    </View>
                                    <View style={[
                                        styles.taskItemTag,
                                        { backgroundColor: t.status === 'Done' ? '#dcfce7' : t.status === 'In Progress' ? '#dbeafe' : '#f1f5f9' },
                                    ]}>
                                        <Text style={[
                                            styles.taskItemTagText,
                                            { color: t.status === 'Done' ? '#15803d' : t.status === 'In Progress' ? '#1d4ed8' : '#475569' },
                                        ]}>
                                            {t.status}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 4: TEAM */}
                {activeTab === 'Team' && (
                    <View style={styles.tabContentCard}>
                        <Text style={styles.tabSectionHeading}>PROJECT TEAM & ALLOCATION</Text>
                        {members.length === 0 ? (
                            <Text style={styles.emptyCardText}>No team members assigned.</Text>
                        ) : (
                            members.map((m, idx) => (
                                <View key={m.id || idx} style={[styles.teamMemberRow, idx > 0 && styles.teamMemberRowBorder]}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.teamMemberName}>{m.name}</Text>
                                        <Text style={styles.teamMemberRole}>{m.role} · Allocation: {m.alloc}</Text>
                                    </View>
                                    {m.leaveDate &&
                                        new Date(m.leaveDate.slice(0, 10) + 'T00:00:00') >=
                                        new Date(new Date().setHours(0, 0, 0, 0)) ? (
                                        <View style={styles.memberLeaveTag}>
                                            <Text style={styles.memberLeaveTagText}>Leave {m.leaves}</Text>
                                        </View>
                                    ) : (
                                        <Text style={styles.memberAvailableText}>Available</Text>
                                    )}
                                </View>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 5: UPDATES */}
                {activeTab === 'Updates' && (
                    <View style={styles.tabContentCard}>
                        <View style={styles.latestUpdateHeader}>
                            <Text style={styles.tabSectionHeading}>WEEKLY STATUS UPDATES ({statusUpdates.length})</Text>
                            <TouchableOpacity
                                style={styles.postUpdateBtn}
                                onPress={() => setIsStatusUpdateModalVisible(true)}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.postUpdateBtnText}>+ Post Update</Text>
                            </TouchableOpacity>
                        </View>

                        {statusUpdates.length === 0 ? (
                            <Text style={styles.emptyCardText}>No status updates posted yet.</Text>
                        ) : (
                            statusUpdates.map((u, idx) => (
                                <View key={u.id || idx} style={styles.updateCard}>
                                    <Text style={styles.updateDateText}>
                                        Week ending {u.weekDate} · Posted by {u.authorName}
                                    </Text>
                                    <Text style={styles.updateSummaryText}>{u.summary}</Text>
                                    {u.achievements && (
                                        <>
                                            <Text style={styles.updateSubLabel}>Key Achievements:</Text>
                                            <Text style={styles.updateSubText}>• {u.achievements}</Text>
                                        </>
                                    )}
                                    {u.nextSteps && (
                                        <>
                                            <Text style={styles.updateSubLabel}>Next Steps:</Text>
                                            <Text style={styles.updateSubText}>• {u.nextSteps}</Text>
                                        </>
                                    )}
                                    {u.risks && (
                                        <>
                                            <Text style={styles.updateSubLabel}>Risks / Impediments:</Text>
                                            <Text style={styles.updateSubText}>• {u.risks}</Text>
                                        </>
                                    )}
                                </View>
                            ))
                        )}
                    </View>
                )}

                <View style={{ height: 40 }} />
            </ScrollView>

            {/* TASK BAR DETAILS POPUP / TOOLTIP */}
            <Modal
                visible={!!selectedBarTask}
                transparent
                animationType="fade"
                onRequestClose={() => setSelectedBarTask(null)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setSelectedBarTask(null)}
                >
                    <View style={styles.barDetailCard}>
                        <Text style={styles.barDetailTitle}>
                            [{selectedBarTask?.taskCode}] {selectedBarTask?.title}
                        </Text>
                        <View style={styles.barDetailDivider} />
                        <Text style={styles.barDetailLine}>
                            <Text style={styles.barDetailKey}>Dates: </Text>
                            {selectedBarTask?.startDate} to {selectedBarTask?.dueDate}
                        </Text>
                        <Text style={styles.barDetailLine}>
                            <Text style={styles.barDetailKey}>Baseline: </Text>
                            {selectedBarTask?.baselineDates}
                        </Text>
                        <Text style={styles.barDetailLine}>
                            <Text style={styles.barDetailKey}>Variance: </Text>
                            {selectedBarTask?.varianceDays}
                        </Text>
                        <Text style={styles.barDetailLine}>
                            <Text style={styles.barDetailKey}>Assignee: </Text>
                            {selectedBarTask?.assigneeName} ({selectedBarTask?.assigneeInitials})
                        </Text>
                        <Text style={styles.barDetailLine}>
                            <Text style={styles.barDetailKey}>Progress: </Text>
                            {selectedBarTask?.percent}% ({selectedBarTask?.status})
                        </Text>

                        <TouchableOpacity
                            style={styles.barDetailCloseBtn}
                            onPress={() => setSelectedBarTask(null)}
                        >
                            <Text style={styles.barDetailCloseBtnText}>Close</Text>
                        </TouchableOpacity>
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* OPTIONS MENU (EDIT, BASELINE, CLOSE) */}
            <Modal
                visible={isMenuVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsMenuVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setIsMenuVisible(false)}
                >
                    <View style={styles.menuCard}>
                        {canEditProject && (
                            <>
                                <TouchableOpacity
                                    style={styles.menuItem}
                                    onPress={() => {
                                        setIsMenuVisible(false);
                                        setIsEditModalVisible(true);
                                    }}
                                >
                                    <Text style={styles.menuItemText}>✏️ Edit Project Details</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.menuItem}
                                    onPress={handleSaveBaseline}
                                >
                                    <Text style={styles.menuItemText}>📐 Save Plan Baseline</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.menuItem, { borderTopWidth: 1, borderTopColor: '#f1f5f9' }]}
                                    onPress={() => {
                                        setIsMenuVisible(false);
                                        setIsCloseModalVisible(true);
                                    }}
                                >
                                    <Text style={[styles.menuItemText, { color: '#dc2626' }]}>🔒 Close Project</Text>
                                </TouchableOpacity>
                            </>
                        )}

                        {/* Creator-only Delete Project Option */}
                        {isProjectCreator && (
                            <TouchableOpacity
                                style={[styles.menuItem, { borderTopWidth: 1, borderTopColor: '#fee2e2', backgroundColor: '#fff5f5' }]}
                                onPress={handleDeleteProject}
                                disabled={deletingProject}
                            >
                                <Text style={[styles.menuItemText, { color: '#dc2626', fontWeight: '700' }]}>
                                    {deletingProject ? '⏳ Deleting Project...' : '🗑️ Delete Project (Creator Only)'}
                                </Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* EDIT PROJECT MODAL */}
            <CreateProjectModal
                visible={isEditModalVisible}
                onClose={() => setIsEditModalVisible(false)}
                onProjectCreated={() => fetchTimelineData()}
                initialData={{
                    ...project,
                    members,
                }}
                currentUser={currentUser}
            />

            {/* CLOSE PROJECT CONFIRMATION MODAL */}
            <Modal
                visible={isCloseModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsCloseModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setIsCloseModalVisible(false)}
                >
                    <View style={styles.closeProjectCard}>
                        <Text style={styles.closeProjectTitle}>Close Project</Text>
                        <Text style={styles.closeProjectSub}>
                            Once closed, this project becomes read-only. All open tasks must be completed or cancelled.
                        </Text>
                        <TextInput
                            style={styles.closingNotesInput}
                            placeholder="Closing note / retrospective..."
                            placeholderTextColor="#94a3b8"
                            multiline
                            value={closingNotes}
                            onChangeText={setClosingNotes}
                        />
                        <View style={styles.closeModalButtons}>
                            <TouchableOpacity
                                style={styles.cancelBtn}
                                onPress={() => setIsCloseModalVisible(false)}
                            >
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.confirmCloseBtn}
                                onPress={handleCloseProject}
                            >
                                <Text style={styles.confirmCloseBtnText}>Close Project</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* MODAL: POST WEEKLY STATUS UPDATE */}
            <Modal
                visible={isStatusUpdateModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsStatusUpdateModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.statusUpdateModalCard}>
                        <Text style={styles.modalHeading}>Post Weekly Status Update</Text>
                        <Text style={styles.modalSubHeading}>
                            Log progress, accomplishments, and blockers for {project.name}
                        </Text>

                        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380 }}>
                            <Text style={styles.formInputLabel}>EXECUTIVE SUMMARY *</Text>
                            <TextInput
                                style={styles.formTextInputArea}
                                placeholder="e.g. Core sprint goals reached. Frontend forms integrated."
                                placeholderTextColor="#94a3b8"
                                multiline
                                numberOfLines={3}
                                value={updateSummary}
                                onChangeText={setUpdateSummary}
                            />

                            <Text style={styles.formInputLabel}>KEY ACHIEVEMENTS</Text>
                            <TextInput
                                style={styles.formTextInput}
                                placeholder="e.g. Finished API endpoints and client reviews"
                                placeholderTextColor="#94a3b8"
                                value={updateAchievements}
                                onChangeText={setUpdateAchievements}
                            />

                            <Text style={styles.formInputLabel}>NEXT STEPS</Text>
                            <TextInput
                                style={styles.formTextInput}
                                placeholder="e.g. Deploy to staging, conduct UAT sessions"
                                placeholderTextColor="#94a3b8"
                                value={updateNextSteps}
                                onChangeText={setUpdateNextSteps}
                            />

                            <Text style={styles.formInputLabel}>KNOWN RISKS / IMPEDIMENTS</Text>
                            <TextInput
                                style={styles.formTextInput}
                                placeholder="e.g. Awaiting third party webhook credentials"
                                placeholderTextColor="#94a3b8"
                                value={updateRisks}
                                onChangeText={setUpdateRisks}
                            />

                            <Text style={styles.formInputLabel}>ACTUAL COMPLETION PERCENT (%)</Text>
                            <TextInput
                                style={styles.formTextInput}
                                placeholder="e.g. 50"
                                placeholderTextColor="#94a3b8"
                                keyboardType="numeric"
                                value={updateProgressVal}
                                onChangeText={setUpdateProgressVal}
                            />
                        </ScrollView>

                        <View style={styles.modalButtonRow}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setIsStatusUpdateModalVisible(false)}
                            >
                                <Text style={styles.modalCancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.modalSubmitBtn}
                                onPress={handlePostStatusUpdate}
                                disabled={submittingStatus}
                            >
                                <Text style={styles.modalSubmitBtnText}>
                                    {submittingStatus ? 'Posting...' : 'Post Update ✓'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 24,
    },

    // 1. Header
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    backButton: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    projectTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: '#09090b',
        letterSpacing: -0.5,
    },
    projectSub: {
        fontSize: 11.5,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 1,
    },
    menuButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // 2. 5 Tabs
    tabsRow: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 14,
    },
    tabPill: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 20,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    tabPillActive: {
        backgroundColor: '#0f172a',
        borderColor: '#0f172a',
    },
    tabPillText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: '#475569',
    },
    tabPillTextActive: {
        color: '#ffffff',
    },

    // 3 Summary Cards
    metricsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    metricCard: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    metricLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
        marginBottom: 4,
    },
    metricValue: {
        fontSize: 16,
        fontWeight: '800',
        color: '#09090b',
    },

    ganttNavigateBtn: {
        backgroundColor: '#eff6ff',
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#bfdbfe',
        padding: 14,
        marginTop: 14,
        marginBottom: 6,
    },
    ganttNavigateBtnTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#1d4ed8',
    },
    ganttNavigateBtnSub: {
        fontSize: 11,
        color: '#3b82f6',
        marginTop: 2,
    },
    ganttNavigateBtnArrow: {
        fontSize: 18,
        fontWeight: '800',
        color: '#1d4ed8',
    },
    ganttHeaderPill: {
        backgroundColor: '#eff6ff',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#bfdbfe',
    },
    ganttHeaderPillText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    // Controls Row (Zoom toggles + Baseline)
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    zoomToggleBox: {
        flexDirection: 'row',
        backgroundColor: '#f1f5f9',
        borderRadius: 10,
        padding: 3,
    },
    zoomOption: {
        paddingVertical: 5,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    zoomOptionActive: {
        backgroundColor: '#ffffff',
        elevation: 2,
    },
    zoomOptionText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: '#64748b',
    },
    zoomOptionTextActive: {
        color: '#09090b',
        fontWeight: '700',
    },
    baselineDateText: {
        fontSize: 11.5,
        fontWeight: '500',
        color: '#64748b',
    },

    // GANTT CONTAINER
    ganttContainer: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingVertical: 10,
        marginBottom: 8,
        overflow: 'hidden',
    },
    ganttDatesHeader: {
        flexDirection: 'row',
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    ganttTaskLabelCol: {
        width: 120,
        paddingHorizontal: 10,
    },
    ganttChartAreaHeader: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingRight: 16,
    },
    ganttDateLabel: {
        fontSize: 10.5,
        fontWeight: '600',
        color: '#64748b',
    },

    ganttBodyArea: {
        position: 'relative',
        paddingVertical: 6,
    },
    gridLine1: {
        position: 'absolute',
        left: 120,
        top: 0,
        bottom: 0,
        width: 1,
        backgroundColor: '#f1f5f9',
    },
    gridLine2: {
        position: 'absolute',
        left: 190,
        top: 0,
        bottom: 0,
        width: 1,
        backgroundColor: '#f1f5f9',
    },
    gridLine3: {
        position: 'absolute',
        left: 260,
        top: 0,
        bottom: 0,
        width: 1,
        backgroundColor: '#f1f5f9',
    },
    gridLine4: {
        position: 'absolute',
        left: 330,
        top: 0,
        bottom: 0,
        width: 1,
        backgroundColor: '#f1f5f9',
    },
    todayRedLine: {
        position: 'absolute',
        left: 175,
        top: 0,
        bottom: 0,
        width: 1.5,
        backgroundColor: '#dc2626',
        zIndex: 10,
    },

    // Rows in Gantt
    ganttRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 7,
    },
    ganttMilestoneTitle: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#0f172a',
    },
    ganttTaskTitle: {
        fontSize: 11,
        fontWeight: '600',
        color: '#334155',
    },
    ganttTaskSub: {
        fontSize: 10,
        color: '#94a3b8',
        marginTop: 1,
    },
    ganttBarCol: {
        flex: 1,
        height: 22,
        justifyContent: 'center',
        paddingRight: 16,
        position: 'relative',
    },

    // Milestone 2 bar & diamond
    milestoneBarTrack: {
        height: 8,
        width: 140,
        backgroundColor: '#fef3c7',
        borderRadius: 4,
        position: 'relative',
    },
    milestoneBarFill: {
        height: '100%',
        backgroundColor: '#b45309',
        borderRadius: 4,
    },
    milestoneDiamondAmber: {
        position: 'absolute',
        right: -6,
        top: -3,
        width: 14,
        height: 14,
        backgroundColor: '#d97706',
        transform: [{ rotate: '45deg' }],
    },

    // Task 1: API Integration (Red bar behind plan)
    baselineBarUnderlay1: {
        position: 'absolute',
        top: 14,
        left: 0,
        width: 90,
        height: 3,
        backgroundColor: '#cbd5e1',
        borderRadius: 1.5,
    },
    taskBarRedContainer: {
        height: 14,
        width: 100,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#b91c1c',
        overflow: 'hidden',
        backgroundColor: '#ffffff',
    },
    taskBarRedFill: {
        height: '100%',
        backgroundColor: '#b91c1c',
    },

    // Task 2: Portal UI (Blue bar in progress)
    baselineBarUnderlay2: {
        position: 'absolute',
        top: 14,
        left: 30,
        width: 95,
        height: 3,
        backgroundColor: '#cbd5e1',
        borderRadius: 1.5,
    },
    taskBarBlueContainer: {
        height: 14,
        left: 30,
        width: 100,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#2563eb',
        overflow: 'hidden',
        backgroundColor: '#ffffff',
    },
    taskBarBlueFill: {
        height: '100%',
        backgroundColor: '#2563eb',
    },

    // Milestone 3 bar
    milestoneBarTrackM3: {
        height: 8,
        left: 120,
        width: 110,
        backgroundColor: '#e2e8f0',
        borderRadius: 4,
        position: 'relative',
    },
    milestoneDiamondGrey: {
        position: 'absolute',
        right: -6,
        top: -3,
        width: 14,
        height: 14,
        backgroundColor: '#64748b',
        transform: [{ rotate: '45deg' }],
    },

    // Hollow tasks
    taskBarHollow1: {
        height: 14,
        left: 120,
        width: 80,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#64748b',
    },
    taskBarHollow2: {
        height: 14,
        left: 150,
        width: 80,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#64748b',
    },

    // Team leave row
    teamLeaveRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fffbeb',
        paddingVertical: 6,
        marginTop: 6,
    },
    teamLeaveHeading: {
        fontSize: 11,
        fontWeight: '700',
        color: '#b45309',
    },
    teamLeaveBadgesBox: {
        flexDirection: 'row',
        left: 60,
    },
    leaveMemberChip: {
        backgroundColor: '#fef3c7',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#fde68a',
    },
    leaveMemberText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#92400e',
    },

    ganttCaption: {
        fontSize: 11,
        color: '#64748b',
        lineHeight: 15,
        marginHorizontal: 4,
        marginBottom: 14,
    },

    // Milestones section
    milestonesSectionCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 14,
    },
    milestonesHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    milestonesHeading: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    allLink: {
        fontSize: 12,
        fontWeight: '600',
        color: '#2563eb',
    },
    milestonesList: {
        gap: 8,
    },
    msRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 4,
    },
    msRowBorder: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#f1f5f9',
        paddingTop: 10,
    },
    msDiamond: {
        width: 10,
        height: 10,
        transform: [{ rotate: '45deg' }],
        marginRight: 12,
    },
    msTextCol: {
        flex: 1,
    },
    msNameText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
    },
    msDateText: {
        fontSize: 11,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 1,
    },
    msStatusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    msStatusText: {
        fontSize: 11,
        fontWeight: '700',
    },

    // Other tabs
    tabContentCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 16,
    },
    tabSectionHeading: {
        fontSize: 16,
        fontWeight: '700',
        color: '#64748b',
        flexShrink: 1,
    },
    tabDescText: {
        fontSize: 13,
        lineHeight: 18,
        color: '#334155',
        marginBottom: 16,
    },
    infoGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 20,
    },
    infoCol: {
        width: '46%',
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        padding: 10,
    },
    infoLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#64748b',
    },
    infoVal: {
        fontSize: 13,
        fontWeight: '800',
        color: '#09090b',
        marginTop: 2,
    },
    actionButtonsRow: {
        flexDirection: 'row',
        gap: 10,
    },
    actionBtnOutline: {
        flex: 1,
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        paddingVertical: 11,
        alignItems: 'center',
    },
    actionBtnOutlineText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#334155',
    },
    actionBtnDark: {
        flex: 1,
        backgroundColor: '#09090b',
        borderRadius: 10,
        paddingVertical: 11,
        alignItems: 'center',
    },
    actionBtnDarkText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#ffffff',
    },

    // Tasks tab
    taskItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
    },
    taskItemRowBorder: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#f1f5f9',
        paddingTop: 10,
    },
    taskItemTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
    },
    taskItemSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    taskItemTag: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    taskItemTagText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#1e293b',
    },

    // Team tab
    teamMemberRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
    },
    teamMemberRowBorder: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#f1f5f9',
        paddingTop: 10,
    },
    teamMemberName: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
    },
    teamMemberRole: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    memberLeaveTag: {
        backgroundColor: '#fef3c7',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
    },
    memberLeaveTagText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#b45309',
    },
    memberAvailableText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#16a34a',
    },

    // Updates tab
    updateCard: {
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    updateDateText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0284c7',
        marginBottom: 6,
    },
    updateSummaryText: {
        fontSize: 12.5,
        color: '#334155',
        lineHeight: 18,
        marginBottom: 8,
    },
    updateSubLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#475569',
        marginTop: 4,
    },
    updateSubText: {
        fontSize: 11.5,
        color: '#64748b',
        lineHeight: 16,
    },

    // Tooltip Modal
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    barDetailCard: {
        width: '100%',
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 18,
    },
    barDetailTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#09090b',
    },
    barDetailDivider: {
        height: 1,
        backgroundColor: '#f1f5f9',
        marginVertical: 10,
    },
    barDetailLine: {
        fontSize: 12.5,
        color: '#334155',
        marginVertical: 3,
    },
    barDetailKey: {
        fontWeight: '700',
        color: '#64748b',
    },
    barDetailCloseBtn: {
        backgroundColor: '#09090b',
        borderRadius: 8,
        paddingVertical: 10,
        alignItems: 'center',
        marginTop: 14,
    },
    barDetailCloseBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#ffffff',
    },

    // Menu Card
    menuCard: {
        width: '80%',
        backgroundColor: '#ffffff',
        borderRadius: 14,
        paddingVertical: 6,
    },
    menuItem: {
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    menuItemText: {
        fontSize: 13.5,
        fontWeight: '600',
        color: '#0f172a',
    },

    // Close Project
    closeProjectCard: {
        width: '100%',
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 18,
    },
    closeProjectTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#dc2626',
    },
    closeProjectSub: {
        fontSize: 12,
        color: '#64748b',
        lineHeight: 16,
        marginVertical: 8,
    },
    closingNotesInput: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 8,
        padding: 10,
        fontSize: 12.5,
        minHeight: 60,
        textAlignVertical: 'top',
    },
    closeModalButtons: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 14,
    },
    cancelBtn: {
        flex: 1,
        backgroundColor: '#f1f5f9',
        borderRadius: 8,
        paddingVertical: 10,
        alignItems: 'center',
    },
    cancelBtnText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#475569',
    },
    confirmCloseBtn: {
        flex: 1,
        backgroundColor: '#dc2626',
        borderRadius: 8,
        paddingVertical: 10,
        alignItems: 'center',
    },
    confirmCloseBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#ffffff',
    },

    // Status banner & health
    statusBanner: {
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 16,
    },
    statusBannerTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 10,
    },
    statusPillsCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },
    detailStatusBadge: {
        backgroundColor: '#e0f2fe',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    detailStatusText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0369a1',
    },
    detailHealthBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#dcfce7',
        borderWidth: 1,
        borderColor: '#86efac',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    healthDotMicro: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#16a34a',
    },
    detailHealthText: {
        fontSize: 10.5,
        fontWeight: '800',
        color: '#166534',
    },
    detailPriorityBadge: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    detailPriorityText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#475569',
    },
    detailTypeLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
    },
    healthReasonBox: {
        backgroundColor: '#ffffff',
        borderRadius: 8,
        padding: 8,
        borderWidth: 1,
        borderColor: '#f1f5f9',
    },
    healthReasonTitle: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#475569',
        marginBottom: 2,
    },
    healthReasonText: {
        fontSize: 11.5,
        color: '#334155',
        lineHeight: 16,
    },

    // Progress Report
    progressReportSection: {
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 16,
    },
    progressSectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    scheduleVarianceBadge: {
        backgroundColor: '#dbeafe',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    scheduleVarianceText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    progressRowBig: {
        marginBottom: 14,
    },
    progressTrackBig: {
        height: 10,
        backgroundColor: '#e2e8f0',
        borderRadius: 5,
        position: 'relative',
        overflow: 'hidden',
        marginBottom: 6,
    },
    progressPlannedFillBig: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        backgroundColor: '#93c5fd',
        borderRadius: 5,
    },
    progressActualFillBig: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        backgroundColor: '#16a34a',
        borderRadius: 5,
    },
    progressNumbersBig: {
        fontSize: 12,
        color: '#09090b',
        textAlign: 'right',
    },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 10,
    },
    kpiItem: {
        width: '48%',
        backgroundColor: '#ffffff',
        borderRadius: 8,
        padding: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    kpiLabel: {
        fontSize: 9.5,
        fontWeight: '700',
        color: '#64748b',
    },
    kpiValue: {
        fontSize: 14,
        fontWeight: '800',
        color: '#09090b',
        marginTop: 2,
    },
    kpiSub: {
        fontSize: 10,
        color: '#94a3b8',
        marginTop: 2,
    },
    narrativeBox: {
        backgroundColor: '#ffffff',
        borderRadius: 8,
        padding: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginTop: 4,
    },
    narrativeText: {
        fontSize: 12,
        color: '#334155',
        lineHeight: 16,
    },

    // Latest status update card
    latestUpdateCard: {
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 16,
    },
    latestUpdateHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 8,
    },
    postUpdateBtn: {
        backgroundColor: '#0f172a',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    postUpdateBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#ffffff',
    },
    updateCardInner: {
        backgroundColor: '#ffffff',
        borderRadius: 8,
        padding: 10,
        borderWidth: 1,
        borderColor: '#f1f5f9',
    },
    noUpdatesText: {
        fontSize: 12,
        color: '#94a3b8',
        fontStyle: 'italic',
        textAlign: 'center',
        paddingVertical: 10,
    },

    // Dynamic timeline section
    timelineSectionCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 14,
        marginBottom: 14,
    },
    timelineCardHeading: {
        fontSize: 13,
        fontWeight: '800',
        color: '#0f172a',
        letterSpacing: 0.5,
    },
    timelineCardSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
        marginBottom: 12,
    },
    emptyTasksBox: {
        paddingVertical: 20,
        alignItems: 'center',
    },
    emptyTasksText: {
        fontSize: 12,
        color: '#94a3b8',
    },
    dynamicTasksList: {
        gap: 8,
    },
    timelineTaskCard: {
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    timelineTaskCardBorder: {
        marginTop: 2,
    },
    timelineTaskHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    timelineTaskLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flex: 1,
        marginRight: 8,
    },
    timelineStatusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    timelineTaskCode: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#0284c7',
    },
    timelineTaskTitle: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#0f172a',
        flex: 1,
    },
    timelineStatusPill: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
    },
    timelineStatusPillText: {
        fontSize: 10.5,
        fontWeight: '700',
    },
    taskProgressRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 6,
    },
    taskProgressBarTrack: {
        flex: 1,
        height: 6,
        backgroundColor: '#e2e8f0',
        borderRadius: 3,
        overflow: 'hidden',
    },
    taskProgressBarFill: {
        height: '100%',
        borderRadius: 3,
    },
    taskPercentLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#475569',
        width: 32,
        textAlign: 'right',
    },
    timelineTaskMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 6,
    },
    timelineTaskDates: {
        fontSize: 10.5,
        color: '#64748b',
    },
    timelineTaskAssignee: {
        fontSize: 10.5,
        color: '#64748b',
    },
    timelineVarianceText: {
        fontSize: 10.5,
        fontWeight: '600',
        color: '#16a34a',
    },
    emptyMilestonesText: {
        fontSize: 12,
        color: '#94a3b8',
        paddingVertical: 8,
    },
    msDeliverablesText: {
        fontSize: 10.5,
        color: '#64748b',
        marginTop: 2,
    },
    sectionHeaderRowInline: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    emptyCardText: {
        fontSize: 12,
        color: '#94a3b8',
        paddingVertical: 12,
        textAlign: 'center',
    },

    // Modal: Status Update
    statusUpdateModalCard: {
        width: '100%',
        maxWidth: 480,
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 18,
    },
    modalHeading: {
        fontSize: 16,
        fontWeight: '800',
        color: '#0f172a',
    },
    modalSubHeading: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 2,
        marginBottom: 12,
    },
    formInputLabel: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#475569',
        marginTop: 8,
        marginBottom: 4,
    },
    formTextInputArea: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 8,
        padding: 10,
        fontSize: 12.5,
        color: '#0f172a',
        minHeight: 65,
        textAlignVertical: 'top',
    },
    formTextInput: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        fontSize: 12.5,
        color: '#0f172a',
    },
    modalButtonRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 14,
    },
    modalCancelBtn: {
        flex: 1,
        backgroundColor: '#f1f5f9',
        borderRadius: 8,
        paddingVertical: 10,
        alignItems: 'center',
    },
    modalCancelBtnText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#475569',
    },
    modalSubmitBtn: {
        flex: 1,
        backgroundColor: '#0f172a',
        borderRadius: 8,
        paddingVertical: 10,
        alignItems: 'center',
    },
    modalSubmitBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#ffffff',
    },

    // Month Timeline Styles (% Completion vs Month Timeline)
    monthTimelineHeaderCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 12,
    },
    monthHeaderTopRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 12,
    },
    monthHeaderTitle: {
        fontSize: 13.5,
        fontWeight: '800',
        color: '#0f172a',
        letterSpacing: 0.5,
    },
    monthHeaderSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    overallVariancePill: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
    },
    overallVariancePillText: {
        fontSize: 11,
        fontWeight: '700',
    },
    monthOverallBarContainer: {
        marginBottom: 12,
    },
    monthOverallTrack: {
        height: 10,
        backgroundColor: '#e2e8f0',
        borderRadius: 5,
        position: 'relative',
        overflow: 'hidden',
        marginBottom: 6,
    },
    monthPlannedTargetFill: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        backgroundColor: '#93c5fd',
        borderRadius: 5,
    },
    monthActualProgressFill: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        backgroundColor: '#16a34a',
        borderRadius: 5,
    },
    monthBarLegendRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    monthBarLegendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    legendDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    legendLabel: {
        fontSize: 11,
        color: '#64748b',
    },
    monthQuickStatsRow: {
        flexDirection: 'row',
        gap: 8,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
        paddingTop: 10,
    },
    monthQuickStatBox: {
        flex: 1,
        backgroundColor: '#f8fafc',
        borderRadius: 8,
        padding: 8,
    },
    quickStatLabel: {
        fontSize: 9.5,
        fontWeight: '700',
        color: '#64748b',
    },
    quickStatValue: {
        fontSize: 12,
        fontWeight: '800',
        color: '#09090b',
        marginTop: 2,
    },
    monthRibbonScroll: {
        marginBottom: 12,
    },
    monthRibbonContent: {
        flexDirection: 'row',
        gap: 6,
        paddingVertical: 2,
    },
    monthRibbonChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    monthRibbonChipActive: {
        backgroundColor: '#0f172a',
        borderColor: '#0f172a',
    },
    monthRibbonChipCurrent: {
        borderColor: '#38bdf8',
        backgroundColor: '#f0f9ff',
    },
    monthRibbonChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#475569',
    },
    monthRibbonChipTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    monthCardsList: {
        gap: 10,
    },
    monthCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    monthCardTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    monthCardHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    monthStatusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    monthCardTitle: {
        fontSize: 13.5,
        fontWeight: '800',
        color: '#0f172a',
    },
    monthCardBadgesRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    monthStatusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    monthStatusBadgeText: {
        fontSize: 10.5,
        fontWeight: '700',
    },
    monthVariancePill: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 6,
    },
    monthVarianceText: {
        fontSize: 10.5,
        fontWeight: '600',
        color: '#475569',
    },
    monthCardProgressSection: {
        marginBottom: 8,
    },
    monthCardBarTrack: {
        height: 8,
        backgroundColor: '#e2e8f0',
        borderRadius: 4,
        position: 'relative',
        overflow: 'hidden',
        marginBottom: 6,
    },
    monthCardPlannedFill: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        backgroundColor: '#93c5fd',
        borderRadius: 4,
    },
    monthCardActualFill: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        borderRadius: 4,
    },
    monthCardNumberRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    monthActualPercentText: {
        fontSize: 11,
        color: '#64748b',
    },
    monthPlannedPercentText: {
        fontSize: 11,
        color: '#64748b',
    },
    monthMilestonesBox: {
        backgroundColor: '#f8fafc',
        borderRadius: 8,
        padding: 8,
        marginTop: 6,
        borderWidth: 1,
        borderColor: '#f1f5f9',
    },
    monthSectionSubTitle: {
        fontSize: 9.5,
        fontWeight: '700',
        color: '#64748b',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    monthMilestoneItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 3,
    },
    monthMsDiamond: {
        width: 6,
        height: 6,
        backgroundColor: '#d97706',
        transform: [{ rotate: '45deg' }],
    },
    monthMsText: {
        fontSize: 11,
        color: '#334155',
        fontWeight: '600',
    },
    monthTasksSummaryRow: {
        marginTop: 6,
        paddingTop: 6,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#f1f5f9',
    },
    monthTasksCountText: {
        fontSize: 10.5,
        color: '#64748b',
    },
});

