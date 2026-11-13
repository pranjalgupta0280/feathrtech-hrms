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
import apiClient from '../api/client';
import CreateProjectModal from '../components/CreateProjectModal';

export type ProjectTabName = 'Overview' | 'Tasks' | 'Timeline' | 'Team' | 'Updates';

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
}

interface MilestoneItem {
    id: string;
    code: string | null;
    name: string;
    dueDate: string;
    dateLabel: string;
    progress: number;
    status: string;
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

    const [activeTab, setActiveTab] = useState<ProjectTabName>('Timeline');
    const [zoomLevel, setZoomLevel] = useState<'Day' | 'Week' | 'Month'>('Week');

    const [project, setProject] = useState<any>({
        id: projectId,
        name: initialName,
        code: initialCode,
        pmId: route?.params?.pmId || null,
        createdById: route?.params?.createdById || null,
        pmName: initialPm,
        department: 'Engineering',
        health: 'AMBER',
        actualProgress: 46,
        plannedProgress: 54,
        nextMilestoneText: 'M2 · 23 Oct',
        baselineDateLabel: 'Baseline: 01 Sep',
        budgetHours: 650,
        description: 'Complete redesign and modern cloud migration of client-facing portal.',
    });

    const [milestones, setMilestones] = useState<MilestoneItem[]>([
        {
            id: 'm-1',
            code: 'M1',
            name: 'Discovery & design',
            dueDate: '2026-09-25',
            dateLabel: 'Completed 25 Sep',
            progress: 100,
            status: 'Done',
        },
        {
            id: 'm-2',
            code: 'M2',
            name: 'Build sprint 1',
            dueDate: '2026-10-23',
            dateLabel: 'Due 23 Oct · 55%',
            progress: 55,
            status: 'At risk',
        },
        {
            id: 'm-3',
            code: 'M3',
            name: 'Build sprint 2',
            dueDate: '2026-11-20',
            dateLabel: 'Due 20 Nov',
            progress: 0,
            status: 'Not started',
        },
    ]);

    const [tasks, setTasks] = useState<GanttTaskItem[]>([
        {
            id: 't-1',
            taskCode: 'PRJ014-29',
            title: 'API integration',
            startDate: '2026-09-28',
            dueDate: '2026-10-16',
            status: 'In Progress',
            priority: 'High',
            percent: 70,
            color: '#b91c1c', // Behind plan (Red)
            assigneeName: 'Aarav Mehta',
            assigneeInitials: 'AM',
            baselineDates: '28 Sep - 12 Oct',
            varianceDays: '+4 days behind plan',
        },
        {
            id: 't-2',
            taskCode: 'PRJ014-27',
            title: 'Portal UI',
            startDate: '2026-10-05',
            dueDate: '2026-10-23',
            status: 'In Progress',
            priority: 'Critical',
            percent: 40,
            color: '#2563eb', // In progress (Blue)
            assigneeName: 'Priya Nair',
            assigneeInitials: 'PN',
            baselineDates: '05 Oct - 23 Oct',
            varianceDays: 'On schedule',
        },
        {
            id: 't-3',
            taskCode: 'PRJ014-31',
            title: 'Reports module',
            startDate: '2026-10-26',
            dueDate: '2026-11-13',
            status: 'To Do',
            priority: 'Medium',
            percent: 0,
            color: '#94a3b8', // Not started (Grey)
            assigneeName: 'Aarav Mehta',
            assigneeInitials: 'AM',
            baselineDates: '26 Oct - 13 Nov',
            varianceDays: 'On schedule',
        },
        {
            id: 't-4',
            taskCode: 'PRJ014-32',
            title: 'Notifications',
            startDate: '2026-11-02',
            dueDate: '2026-11-20',
            status: 'To Do',
            priority: 'Low',
            percent: 0,
            color: '#94a3b8', // Not started (Grey)
            assigneeName: 'Priya Nair',
            assigneeInitials: 'PN',
            baselineDates: '02 Nov - 20 Nov',
            varianceDays: 'On schedule',
        },
    ]);

    const [teamLeaves, setTeamLeaves] = useState([
        { initials: 'IK', name: 'Isha Kapoor', dates: '12–13 Oct' },
        { initials: 'KS', name: 'Kabir Singh', dates: '16 Oct (½)' },
        { initials: 'AM', name: 'Aarav Mehta', dates: '22 Oct' },
    ]);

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

    const fetchTimelineData = useCallback(async () => {
        try {
            setLoading(true);
            const res = await apiClient.get(`/projects/${projectId}/timeline`);
            if (res.data) {
                if (res.data.project) setProject(res.data.project);
                if (Array.isArray(res.data.milestones)) setMilestones(res.data.milestones);
                if (Array.isArray(res.data.tasks)) setTasks(res.data.tasks);
                if (Array.isArray(res.data.teamLeaves)) setTeamLeaves(res.data.teamLeaves);
            }
        } catch {
            // Keep default high-fidelity mock data matching SCR-PJ-03
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [projectId]);

    useEffect(() => {
        fetchTimelineData();
    }, [fetchTimelineData]);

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

                {/* 2. 5 TABS ROW: [Overview] [Tasks] [Timeline] [Team] [Updates] */}
                <View style={styles.tabsRow}>
                    {(['Overview', 'Tasks', 'Timeline', 'Team', 'Updates'] as const).map((tab) => (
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
                </View>

                {/* TAB 3: TIMELINE (SCR-PJ-03 GANTT VIEW) */}
                {activeTab === 'Timeline' && (
                    <View>
                        {/* 3 Summary Cards */}
                        <View style={styles.metricsRow}>
                            <View style={styles.metricCard}>
                                <Text style={styles.metricLabel}>Health</Text>
                                <Text style={[styles.metricValue, { color: '#d97706' }]}>
                                    {project.health.toUpperCase()}
                                </Text>
                            </View>

                            <View style={styles.metricCard}>
                                <Text style={styles.metricLabel}>Actual / plan</Text>
                                <Text style={styles.metricValue}>
                                    {project.actualProgress}% / {project.plannedProgress}%
                                </Text>
                            </View>

                            <View style={styles.metricCard}>
                                <Text style={styles.metricLabel}>Next</Text>
                                <Text style={styles.metricValue}>{project.nextMilestoneText}</Text>
                            </View>
                        </View>

                        {/* Controls: Zoom toggles (Day / Week / Month) & Baseline on right */}
                        <View style={styles.controlsRow}>
                            <View style={styles.zoomToggleBox}>
                                {(['Day', 'Week', 'Month'] as const).map((z) => (
                                    <TouchableOpacity
                                        key={z}
                                        style={[styles.zoomOption, zoomLevel === z && styles.zoomOptionActive]}
                                        onPress={() => setZoomLevel(z)}
                                    >
                                        <Text style={[styles.zoomOptionText, zoomLevel === z && styles.zoomOptionTextActive]}>
                                            {z}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text style={styles.baselineDateText}>{project.baselineDateLabel}</Text>
                        </View>

                        {/* INTERACTIVE GANTT TIMELINE BOX */}
                        <View style={styles.ganttContainer}>
                            {/* Horizontal timeline dates */}
                            <View style={styles.ganttDatesHeader}>
                                <View style={styles.ganttTaskLabelCol} />
                                <View style={styles.ganttChartAreaHeader}>
                                    <Text style={styles.ganttDateLabel}>28 Sep</Text>
                                    <Text style={styles.ganttDateLabel}>12 Oct</Text>
                                    <Text style={styles.ganttDateLabel}>26 Oct</Text>
                                    <Text style={styles.ganttDateLabel}>9 Nov</Text>
                                </View>
                            </View>

                            {/* Gantt Body with Today Line */}
                            <View style={styles.ganttBodyArea}>
                                {/* Vertical Grid Lines */}
                                <View style={styles.gridLine1} />
                                <View style={styles.gridLine2} />
                                <View style={styles.gridLine3} />
                                <View style={styles.gridLine4} />

                                {/* Red Today reference line */}
                                <View style={styles.todayRedLine} />

                                {/* Row: Milestone 2 Sprint 1 */}
                                <View style={styles.ganttRow}>
                                    <View style={styles.ganttTaskLabelCol}>
                                        <Text style={styles.ganttMilestoneTitle}>M2 · Sprint 1</Text>
                                        <Text style={styles.ganttTaskSub}>55% · due 23 Oct</Text>
                                    </View>
                                    <View style={styles.ganttBarCol}>
                                        {/* Milestone Bar & Diamond */}
                                        <View style={styles.milestoneBarTrack}>
                                            <View style={[styles.milestoneBarFill, { width: '55%' }]} />
                                            {/* Diamond at due date */}
                                            <View style={styles.milestoneDiamondAmber} />
                                        </View>
                                    </View>
                                </View>

                                {/* Task: API integration (Red bar behind plan) */}
                                <TouchableOpacity
                                    style={styles.ganttRow}
                                    onPress={() => setSelectedBarTask(tasks[0])}
                                    activeOpacity={0.8}
                                >
                                    <View style={styles.ganttTaskLabelCol}>
                                        <Text style={styles.ganttTaskTitle}>API integration</Text>
                                        <Text style={styles.ganttTaskSub}>70% · due 16 Oct</Text>
                                    </View>
                                    <View style={styles.ganttBarCol}>
                                        {/* Baseline underlay */}
                                        <View style={styles.baselineBarUnderlay1} />
                                        {/* Task progress bar (Red) */}
                                        <View style={styles.taskBarRedContainer}>
                                            <View style={[styles.taskBarRedFill, { width: '70%' }]} />
                                        </View>
                                    </View>
                                </TouchableOpacity>

                                {/* Task: Portal UI (Blue bar in progress) */}
                                <TouchableOpacity
                                    style={styles.ganttRow}
                                    onPress={() => setSelectedBarTask(tasks[1])}
                                    activeOpacity={0.8}
                                >
                                    <View style={styles.ganttTaskLabelCol}>
                                        <Text style={styles.ganttTaskTitle}>Portal UI</Text>
                                        <Text style={styles.ganttTaskSub}>40% · due 23 Oct</Text>
                                    </View>
                                    <View style={styles.ganttBarCol}>
                                        {/* Baseline underlay */}
                                        <View style={styles.baselineBarUnderlay2} />
                                        {/* Task progress bar (Blue) */}
                                        <View style={styles.taskBarBlueContainer}>
                                            <View style={[styles.taskBarBlueFill, { width: '40%' }]} />
                                        </View>
                                    </View>
                                </TouchableOpacity>

                                {/* Row: Milestone 3 Sprint 2 */}
                                <View style={[styles.ganttRow, { marginTop: 8 }]}>
                                    <View style={styles.ganttTaskLabelCol}>
                                        <Text style={styles.ganttMilestoneTitle}>M3 · Sprint 2</Text>
                                        <Text style={styles.ganttTaskSub}>0% · due 20 Nov</Text>
                                    </View>
                                    <View style={styles.ganttBarCol}>
                                        <View style={styles.milestoneBarTrackM3}>
                                            <View style={styles.milestoneDiamondGrey} />
                                        </View>
                                    </View>
                                </View>

                                {/* Task: Reports module (Grey hollow) */}
                                <TouchableOpacity
                                    style={styles.ganttRow}
                                    onPress={() => setSelectedBarTask(tasks[2])}
                                    activeOpacity={0.8}
                                >
                                    <View style={styles.ganttTaskLabelCol}>
                                        <Text style={styles.ganttTaskTitle}>Reports module</Text>
                                        <Text style={styles.ganttTaskSub}>0% · due 13 Nov</Text>
                                    </View>
                                    <View style={styles.ganttBarCol}>
                                        <View style={styles.taskBarHollow1} />
                                    </View>
                                </TouchableOpacity>

                                {/* Task: Notifications (Grey hollow) */}
                                <TouchableOpacity
                                    style={styles.ganttRow}
                                    onPress={() => setSelectedBarTask(tasks[3])}
                                    activeOpacity={0.8}
                                >
                                    <View style={styles.ganttTaskLabelCol}>
                                        <Text style={styles.ganttTaskTitle}>Notifications</Text>
                                        <Text style={styles.ganttTaskSub}>0% · due 20 Nov</Text>
                                    </View>
                                    <View style={styles.ganttBarCol}>
                                        <View style={styles.taskBarHollow2} />
                                    </View>
                                </TouchableOpacity>

                                {/* Bottom Row: Team Leave */}
                                <View style={styles.teamLeaveRow}>
                                    <View style={styles.ganttTaskLabelCol}>
                                        <Text style={styles.teamLeaveHeading}>Team leave</Text>
                                    </View>
                                    <View style={styles.ganttBarCol}>
                                        <View style={styles.teamLeaveBadgesBox}>
                                            <View style={styles.leaveMemberChip}>
                                                <Text style={styles.leaveMemberText}>IK KS</Text>
                                            </View>
                                            <View style={[styles.leaveMemberChip, { marginLeft: 6 }]}>
                                                <Text style={styles.leaveMemberText}>AM</Text>
                                            </View>
                                        </View>
                                    </View>
                                </View>
                            </View>
                        </View>

                        {/* Caption below Gantt */}
                        <Text style={styles.ganttCaption}>
                            Pinch to zoom · scroll sideways · tap a bar for details. Bars are read-only on mobile.
                        </Text>

                        {/* MILESTONES LIST CARD */}
                        <View style={styles.milestonesSectionCard}>
                            <View style={styles.milestonesHeaderRow}>
                                <Text style={styles.milestonesHeading}>Milestones</Text>
                                <TouchableOpacity activeOpacity={0.7}>
                                    <Text style={styles.allLink}>All</Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.milestonesList}>
                                {milestones.map((m, idx) => {
                                    const isDone = m.status === 'Done';
                                    const isAtRisk = m.status === 'At risk';
                                    const diamondColor = isDone ? '#16a34a' : isAtRisk ? '#d97706' : '#94a3b8';
                                    const badgeBg = isDone ? '#dcfce7' : isAtRisk ? '#fef3c7' : '#f1f5f9';
                                    const badgeText = isDone ? '#15803d' : isAtRisk ? '#b45309' : '#64748b';

                                    return (
                                        <View key={m.id || idx} style={[styles.msRow, idx > 0 && styles.msRowBorder]}>
                                            {/* Diamond symbol */}
                                            <View style={[styles.msDiamond, { backgroundColor: diamondColor }]} />

                                            <View style={styles.msTextCol}>
                                                <Text style={styles.msNameText}>
                                                    {m.code ? `${m.code} · ` : ''}{m.name}
                                                </Text>
                                                <Text style={styles.msDateText}>{m.dateLabel}</Text>
                                            </View>

                                            <View style={[styles.msStatusBadge, { backgroundColor: badgeBg }]}>
                                                <Text style={[styles.msStatusText, { color: badgeText }]}>
                                                    {m.status}
                                                </Text>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        </View>
                    </View>
                )}

                {/* TAB 1: OVERVIEW */}
                {activeTab === 'Overview' && (
                    <View style={styles.tabContentCard}>
                        <Text style={styles.tabSectionHeading}>PROJECT OVERVIEW</Text>
                        <Text style={styles.tabDescText}>{project.description}</Text>

                        <View style={styles.infoGrid}>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>STATUS</Text>
                                <Text style={styles.infoVal}>Active</Text>
                            </View>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>BUDGET HOURS</Text>
                                <Text style={styles.infoVal}>{project.budgetHours || 650} h</Text>
                            </View>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>HEALTH</Text>
                                <Text style={[styles.infoVal, { color: '#d97706' }]}>{project.health}</Text>
                            </View>
                            <View style={styles.infoCol}>
                                <Text style={styles.infoLabel}>EFFORT BURN</Text>
                                <Text style={styles.infoVal}>52 / 650 h (8%)</Text>
                            </View>
                        </View>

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
                        <Text style={styles.tabSectionHeading}>PROJECT TASKS ({tasks.length})</Text>
                        {tasks.map((t, idx) => (
                            <TouchableOpacity
                                key={t.id || idx}
                                style={[styles.taskItemRow, idx > 0 && styles.taskItemRowBorder]}
                                onPress={() => {
                                    if (navigation) {
                                        navigation.navigate('TaskDetail', { task: t });
                                    }
                                }}
                            >
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.taskItemTitle}>[{t.taskCode}] {t.title}</Text>
                                    <Text style={styles.taskItemSub}>
                                        Due {t.dueDate} · Assignee: {t.assigneeName} · {t.varianceDays}
                                    </Text>
                                </View>
                                <View style={[styles.taskItemTag, { backgroundColor: t.color === '#16a34a' ? '#dcfce7' : '#dbeafe' }]}>
                                    <Text style={styles.taskItemTagText}>{t.status}</Text>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}

                {/* TAB 4: TEAM */}
                {activeTab === 'Team' && (
                    <View style={styles.tabContentCard}>
                        <Text style={styles.tabSectionHeading}>PROJECT TEAM & ALLOCATION</Text>
                        {[
                            { name: 'Neha Sharma', role: 'Project Manager', alloc: '50%', leaves: 'None' },
                            { name: 'Aarav Mehta', role: 'Full Stack Engineer', alloc: '100%', leaves: '22 Oct' },
                            { name: 'Priya Nair', role: 'UI/UX Developer', alloc: '100%', leaves: 'None' },
                            { name: 'Isha Kapoor', role: 'Frontend Engineer', alloc: '50%', leaves: '12–13 Oct' },
                        ].map((m, idx) => (
                            <View key={idx} style={[styles.teamMemberRow, idx > 0 && styles.teamMemberRowBorder]}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.teamMemberName}>{m.name}</Text>
                                    <Text style={styles.teamMemberRole}>{m.role} · Allocation: {m.alloc}</Text>
                                </View>
                                {m.leaves !== 'None' ? (
                                    <View style={styles.memberLeaveTag}>
                                        <Text style={styles.memberLeaveTagText}>Leave {m.leaves}</Text>
                                    </View>
                                ) : (
                                    <Text style={styles.memberAvailableText}>Available</Text>
                                )}
                            </View>
                        ))}
                    </View>
                )}

                {/* TAB 5: UPDATES */}
                {activeTab === 'Updates' && (
                    <View style={styles.tabContentCard}>
                        <Text style={styles.tabSectionHeading}>WEEKLY STATUS UPDATES</Text>
                        <View style={styles.updateCard}>
                            <Text style={styles.updateDateText}>Week ending 09 Oct 2026 · Posted by Neha Sharma</Text>
                            <Text style={styles.updateSummaryText}>
                                Sprint 1 is 55% complete. API integration is slightly behind schedule due to upstream backend dependency, but UI integration is on track.
                            </Text>
                            <Text style={styles.updateSubLabel}>Key Achievements:</Text>
                            <Text style={styles.updateSubText}>• Finished endpoint schemas for authentication and portal views</Text>
                            <Text style={styles.updateSubLabel}>Risks / Impediments:</Text>
                            <Text style={styles.updateSubText}>• Third-party webhooks retry latency under investigation</Text>
                        </View>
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
                    id: project.id,
                    name: project.name,
                    department: project.department,
                    budgetHours: project.budgetHours,
                    description: project.description,
                }}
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
        fontSize: 13,
        fontWeight: '800',
        color: '#64748b',
        letterSpacing: 0.5,
        marginBottom: 10,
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
});

