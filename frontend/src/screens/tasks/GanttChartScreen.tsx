// frontend/src/screens/tasks/GanttChartScreen.tsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    Modal,
    Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Line, Rect } from 'react-native-svg';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

interface GanttTask {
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
    varianceDays?: string;
    estimatedHours?: number;
    loggedHours?: number;
    totalSubtasks?: number;
    completedSubtasks?: number;
    subtaskProgress?: string | null;
    subtasks?: any[];
}

interface ProjectSummary {
    id: string;
    name: string;
    code: string;
    health?: string;
    actualProgress?: number;
    plannedProgress?: number;
}

type FilterType = 'ALL' | 'BOTTLENECKS' | 'IN_PROGRESS' | 'DONE';
type ZoomLevel = 'Day' | 'Week' | 'Month';

export default function GanttChartScreen({
    navigation,
    route,
}: {
    navigation?: any;
    route?: any;
}) {
    const initialProjectId = route?.params?.projectId || '';
    const initialProjectName = route?.params?.projectName || 'Select Project';
    const initialProjectCode = route?.params?.projectCode || '';

    const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId);
    const [project, setProject] = useState<ProjectSummary>({
        id: initialProjectId,
        name: initialProjectName,
        code: initialProjectCode,
        health: 'GREEN',
        actualProgress: 0,
        plannedProgress: 0,
    });

    const [projectsList, setProjectsList] = useState<ProjectSummary[]>([]);
    const [isProjectPickerVisible, setIsProjectPickerVisible] = useState(false);

    const [tasks, setTasks] = useState<GanttTask[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeFilter, setActiveFilter] = useState<FilterType>('ALL');
    const [zoomLevel, setZoomLevel] = useState<ZoomLevel>('Day');
    const [selectedTask, setSelectedTask] = useState<GanttTask | null>(null);

    const horizontalScrollRef = useRef<any>(null);

    // Fetch projects for switcher
    useEffect(() => {
        apiClient.get('/projects/portfolio')
            .then((res) => {
                if (res.data && Array.isArray(res.data.projects)) {
                    const mapped: ProjectSummary[] = res.data.projects.map((p: any) => ({
                        id: p.id,
                        name: p.name,
                        code: p.code,
                        health: p.health,
                        actualProgress: p.actualProgress,
                        plannedProgress: p.plannedProgress,
                    }));
                    setProjectsList(mapped);

                    // If no project was passed in params, default to first project
                    if (!selectedProjectId && mapped.length > 0) {
                        setSelectedProjectId(mapped[0].id);
                        setProject(mapped[0]);
                    }
                }
            })
            .catch(() => { });
    }, [selectedProjectId]);

    // Fetch Gantt timeline tasks for active project
    const fetchGanttData = useCallback(async () => {
        if (!selectedProjectId) return;
        try {
            setLoading(true);
            const res = await apiClient.get(`/projects/${selectedProjectId}/timeline`);
            if (res.data) {
                if (res.data.project) {
                    setProject(res.data.project);
                }
                if (Array.isArray(res.data.tasks)) {
                    const mapped = res.data.tasks.map((t: any) => {
                        const totalSt = t.totalSubtasks ?? (t.subtasks?.length || 0);
                        const compSt = t.completedSubtasks ?? (t.subtasks?.filter((s: any) => s.isCompleted)?.length || 0);
                        const isDone = ['done', 'completed'].includes((t.status || '').trim().toLowerCase());
                        const percent = typeof t.percent === 'number'
                            ? t.percent
                            : (totalSt > 0 ? Math.round((compSt / totalSt) * 100) : (isDone ? 100 : 0));
                        return {
                            ...t,
                            percent,
                            totalSubtasks: totalSt,
                            completedSubtasks: compSt,
                            subtaskProgress: t.subtaskProgress || (totalSt > 0 ? `${compSt}/${totalSt}` : null),
                        };
                    });
                    setTasks(mapped);
                }
            }
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to load Gantt chart data.');
        } finally {
            setLoading(false);
        }
    }, [selectedProjectId]);

    useEffect(() => {
        fetchGanttData();
    }, [fetchGanttData]);

    const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

    // Helper: Days difference
    const diffDays = useCallback((dateStr1: string, dateStr2: string) => {
        const d1 = new Date(dateStr1);
        const d2 = new Date(dateStr2);
        return Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
    }, []);

    // Identify bottlenecks holding back the project
    const taskBottleneckMap = useMemo(() => {
        const map: Record<string, { isBottleneck: boolean; reason: string; severity: 'CRITICAL' | 'WARNING' | 'NONE' }> = {};

        tasks.forEach((t) => {
            const isDone = t.status === 'Done';
            const isOverdue = t.dueDate && t.dueDate < todayStr && !isDone;
            const isBlocked = t.status === 'Blocked';
            const daysLate = isOverdue ? diffDays(t.dueDate, todayStr) : 0;

            if (isBlocked) {
                map[t.id] = {
                    isBottleneck: true,
                    reason: 'Task is explicitly marked as Blocked, holding back dependent deliverables.',
                    severity: 'CRITICAL',
                };
            } else if (isOverdue && daysLate >= 3) {
                map[t.id] = {
                    isBottleneck: true,
                    reason: `Critical delay: Task is ${daysLate} days past its due date (${t.dueDate}) and still incomplete.`,
                    severity: 'CRITICAL',
                };
            } else if (isOverdue) {
                map[t.id] = {
                    isBottleneck: true,
                    reason: `Overdue by ${daysLate} day(s) (${t.dueDate}). Needs immediate attention.`,
                    severity: 'WARNING',
                };
            } else {
                map[t.id] = {
                    isBottleneck: false,
                    reason: 'On schedule according to current baseline.',
                    severity: 'NONE',
                };
            }
        });

        return map;
    }, [tasks, todayStr, diffDays]);

    const bottleneckTasks = useMemo(() => {
        return tasks.filter((t) => taskBottleneckMap[t.id]?.isBottleneck);
    }, [tasks, taskBottleneckMap]);

    const filteredTasks = useMemo(() => {
        if (activeFilter === 'BOTTLENECKS') {
            return bottleneckTasks;
        }
        if (activeFilter === 'IN_PROGRESS') {
            return tasks.filter((t) => t.status === 'In Progress');
        }
        if (activeFilter === 'DONE') {
            return tasks.filter((t) => t.status === 'Done');
        }
        return tasks;
    }, [tasks, activeFilter, bottleneckTasks]);

    // Timeline Date Bounds Calculation
    const { timelineStartDate, timelineEndDate, totalTimelineDays, dateHeaders } = useMemo(() => {
        if (tasks.length === 0) {
            const now = new Date();
            const start = new Date(now.getFullYear(), now.getMonth(), 1);
            const end = new Date(now.getFullYear(), now.getMonth() + 1, 15);
            return {
                timelineStartDate: start,
                timelineEndDate: end,
                totalTimelineDays: 45,
                dateHeaders: [],
            };
        }

        let earliest = new Date(todayStr);
        let latest = new Date(todayStr);

        tasks.forEach((t) => {
            if (t.startDate) {
                const s = new Date(t.startDate);
                if (s < earliest) earliest = s;
            }
            if (t.dueDate) {
                const d = new Date(t.dueDate);
                if (d > latest) latest = d;
            }
        });

        // Add 3 days buffer on left and 7 days on right for smooth scrolling
        const start = new Date(earliest);
        start.setDate(start.getDate() - 3);

        const end = new Date(latest);
        end.setDate(end.getDate() + 7);

        const totalDays = Math.max(15, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));

        // Generate headers
        const headers: Array<{ dateStr: string; label: string; isToday: boolean; dayOfWeek: string }> = [];
        for (let i = 0; i <= totalDays; i++) {
            const curr = new Date(start);
            curr.setDate(curr.getDate() + i);
            const y = curr.getFullYear();
            const m = String(curr.getMonth() + 1).padStart(2, '0');
            const d = String(curr.getDate()).padStart(2, '0');
            const dStr = `${y}-${m}-${d}`;
            const dayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

            headers.push({
                dateStr: dStr,
                label: `${curr.getDate()} ${curr.toLocaleString('default', { month: 'short' })}`,
                isToday: dStr === todayStr,
                dayOfWeek: dayNames[curr.getDay()],
            });
        }

        return {
            timelineStartDate: start,
            timelineEndDate: end,
            totalTimelineDays: totalDays,
            dateHeaders: headers,
        };
    }, [tasks, todayStr]);

    // Column pixel width based on zoom level
    const columnWidth = useMemo(() => {
        switch (zoomLevel) {
            case 'Day': return 48;
            case 'Week': return 28;
            case 'Month': return 14;
        }
    }, [zoomLevel]);

    const timelineTotalWidth = useMemo(() => {
        return Math.max(dateHeaders.length * columnWidth, Dimensions.get('window').width - 150);
    }, [dateHeaders.length, columnWidth]);

    // Scroll to today marker on mount or change
    useEffect(() => {
        if (dateHeaders.length > 0 && horizontalScrollRef.current) {
            const todayIdx = dateHeaders.findIndex((h) => h.isToday);
            if (todayIdx > 0) {
                const scrollX = Math.max(0, (todayIdx - 2) * columnWidth);
                setTimeout(() => {
                    horizontalScrollRef.current?.scrollTo({ x: scrollX, animated: true });
                }, 300);
            }
        }
    }, [dateHeaders, columnWidth]);

    // Calculate Bar Offset & Width
    const getTaskBarLayout = useCallback((t: GanttTask) => {
        const start = t.startDate ? new Date(t.startDate) : timelineStartDate;
        const due = t.dueDate ? new Date(t.dueDate) : start;

        const leftDays = Math.max(0, Math.round((start.getTime() - timelineStartDate.getTime()) / (1000 * 60 * 60 * 24)));
        const durationDays = Math.max(1, Math.round((due.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);

        const leftPx = leftDays * columnWidth;
        const widthPx = Math.max(34, durationDays * columnWidth);

        return { leftPx, widthPx };
    }, [timelineStartDate, columnWidth]);

    const completionStats = useMemo(() => {
        const total = tasks.length;

        if (total === 0) {
            return {
                percent: 0,
                done: 0,
                inProgress: 0,
                bottlenecks: 0
            };
        }

        const done = tasks.filter(
            (t) => ['done', 'completed'].includes(
                (t.status || '').trim().toLowerCase()
            )
        ).length;

        const inProgress = tasks.filter(
            (t) => t.status?.toLowerCase() === 'in progress'
        ).length;

        const bottlenecks = bottleneckTasks.length;

        // Calculate average progress across all tasks
        const totalProgress = tasks.reduce(
            (sum, t) => sum + (Number(t.percent) || 0),
            0
        );

        const percent = Math.round(totalProgress / total);

        console.log('Total Tasks:', total);
        console.log('Done Tasks:', done);
        console.log('Average Progress:', percent);

        return {
            percent,
            done,
            inProgress,
            bottlenecks
        };
    }, [tasks, bottleneckTasks]);

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* 1. TOP HEADER & PROJECT SELECTOR */}
            <View style={styles.header}>
                <View style={styles.headerTopRow}>
                    <TouchableOpacity
                        style={styles.backButton}
                        onPress={() => navigation?.goBack()}
                        activeOpacity={0.7}
                    >
                        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M19 12H5M12 19l-7-7 7-7" />
                        </Svg>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.projectPickerTrigger}
                        onPress={() => setIsProjectPickerVisible(true)}
                        activeOpacity={0.8}
                    >
                        <View style={{ flex: 1 }}>
                            <Text style={styles.headerTitle} numberOfLines={1}>
                                {project.name || 'Gantt Timeline'}
                            </Text>
                            <Text style={styles.headerSub}>
                                {project.code ? `${project.code} · ` : ''}Task Completion & Critical Path ▼
                            </Text>
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.refreshIconBtn}
                        onPress={fetchGanttData}
                        activeOpacity={0.7}
                    >
                        <Text style={{ fontSize: 16 }}>🔄</Text>
                    </TouchableOpacity>
                </View>

                {/* 2. PROGRESS & BOTTLENECK KPI SUMMARY */}
                <View style={styles.kpiRow}>
                    <View style={styles.kpiCard}>
                        <Text style={styles.kpiLabel}>COMPLETION</Text>
                        <Text style={styles.kpiValueMain}>{completionStats.percent}%</Text>
                        <View style={styles.kpiProgressBar}>
                            <View style={[styles.kpiProgressFill, { width: `${completionStats.percent}%` }]} />
                        </View>
                    </View>

                    <TouchableOpacity
                        style={[
                            styles.kpiCard,
                            completionStats.bottlenecks > 0 ? styles.kpiCardBottleneck : styles.kpiCardNeutral,
                        ]}
                        onPress={() => setActiveFilter(activeFilter === 'BOTTLENECKS' ? 'ALL' : 'BOTTLENECKS')}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.kpiLabel, completionStats.bottlenecks > 0 && { color: '#b91c1c' }]}>
                            HOLDING BACK
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Text style={{ fontSize: 16 }}>{completionStats.bottlenecks > 0 ? '🚨' : '🟢'}</Text>
                            <Text style={[styles.kpiValueMain, completionStats.bottlenecks > 0 && { color: '#dc2626' }]}>
                                {completionStats.bottlenecks} {completionStats.bottlenecks === 1 ? 'Task' : 'Tasks'}
                            </Text>
                        </View>
                        <Text style={styles.kpiSubText}>
                            {completionStats.bottlenecks > 0 ? 'Tap to view bottlenecks' : 'All tasks on schedule'}
                        </Text>
                    </TouchableOpacity>

                    <View style={styles.kpiCard}>
                        <Text style={styles.kpiLabel}>ACTIVE SPRINT</Text>
                        <Text style={styles.kpiValueMain}>{completionStats.inProgress} Active</Text>
                        <Text style={styles.kpiSubText}>{completionStats.done} Completed</Text>
                    </View>
                </View>
            </View>

            {/* 3. BOTTLENECK WARNING BANNER (When Bottlenecks Exist) */}
            {bottleneckTasks.length > 0 && (
                <View style={styles.bottleneckBanner}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {/* <Text style={{ fontSize: 16 }}>⚠️</Text> */}
                        <Text style={styles.bottleneckBannerTitle}>
                            {bottleneckTasks.length} {bottleneckTasks.length === 1 ? 'task is' : 'tasks are'} delaying project delivery:
                        </Text>
                    </View>
                    <Text style={styles.bottleneckBannerSub} numberOfLines={1}>
                        {bottleneckTasks.map((t) => `[${t.taskCode}] ${t.title}`).join(' · ')}
                    </Text>
                </View>
            )}

            {/* 4. CONTROLS: FILTERS & ZOOM */}
            <View style={styles.controlsRow}>
                {/* <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'ALL' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('ALL')}
                    >
                        <Text style={[styles.filterChipText, activeFilter === 'ALL' && styles.filterChipTextActive]}>
                            All ({tasks.length})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'BOTTLENECKS' && styles.filterChipActiveAlert]}
                        onPress={() => setActiveFilter('BOTTLENECKS')}
                    >
                        <Text style={[styles.filterChipText, activeFilter === 'BOTTLENECKS' && styles.filterChipTextAlert]}>
                            🚨 Bottlenecks ({bottleneckTasks.length})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'IN_PROGRESS' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('IN_PROGRESS')}
                    >
                        <Text style={[styles.filterChipText, activeFilter === 'IN_PROGRESS' && styles.filterChipTextActive]}>
                            In Progress ({completionStats.inProgress})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'DONE' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('DONE')}
                    >
                        <Text style={[styles.filterChipText, activeFilter === 'DONE' && styles.filterChipTextActive]}>
                            Done ({completionStats.done})
                        </Text>
                    </TouchableOpacity>
                </ScrollView> */}

                {/* <View style={styles.zoomButtonsRow}>
                    {(['Day', 'Week', 'Month'] as const).map((z) => (
                        <TouchableOpacity
                            key={z}
                            style={[styles.zoomBtn, zoomLevel === z && styles.zoomBtnActive]}
                            onPress={() => setZoomLevel(z)}
                        >
                            <Text style={[styles.zoomBtnText, zoomLevel === z && styles.zoomBtnTextActive]}>
                                {z[0]}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View> */}
            </View>

            {/* 5. GANTT CHART SPLIT CONTAINER */}
            {loading ? (
                <View style={styles.loadingCenter}>
                    <ActivityIndicator size="large" color="#09090b" />
                    <Text style={styles.loadingText}>Generating Gantt timeline & critical path...</Text>
                </View>
            ) : filteredTasks.length === 0 ? (
                <View style={styles.emptyCenter}>
                    <Text style={{ fontSize: 36, marginBottom: 8 }}>📊</Text>
                    <Text style={styles.emptyTitle}>
                        {activeFilter === 'BOTTLENECKS' ? 'No Critical Bottlenecks!' : 'No Tasks Found'}
                    </Text>
                    <Text style={styles.emptySub}>
                        {activeFilter === 'BOTTLENECKS'
                            ? 'All deliverables in this project are progressing on or ahead of schedule.'
                            : 'Tasks added to this project will automatically map onto the Gantt timeline.'}
                    </Text>
                </View>
            ) : (
                <View style={styles.ganttMainContainer}>
                    {/* LEFT FIXED COLUMN: Task Names & Completion */}
                    <View style={styles.leftFixedColumn}>
                        {/* Left Header */}
                        <View style={styles.leftHeaderBox}>
                            <Text style={styles.gridHeaderTitle}>TASK DELIVERABLE</Text>
                            <Text style={styles.gridHeaderSub}>DONE %</Text>
                        </View>

                        {/* Left Task Rows */}
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }}>
                            {filteredTasks.map((t) => {
                                const bottleneckInfo = taskBottleneckMap[t.id];
                                const isSelected = selectedTask?.id === t.id;

                                return (
                                    <TouchableOpacity
                                        key={t.id}
                                        style={[
                                            styles.leftTaskRow,
                                            bottleneckInfo?.isBottleneck && styles.leftTaskRowBottleneck,
                                            isSelected && styles.leftTaskRowSelected,
                                        ]}
                                        onPress={() => setSelectedTask(t)}
                                        activeOpacity={0.8}
                                    >
                                        <View style={{ flex: 1, marginRight: 6 }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                                <Text style={[
                                                    styles.taskCodeText,
                                                    bottleneckInfo?.isBottleneck && { color: '#dc2626' }
                                                ]}>
                                                    {t.taskCode}
                                                </Text>
                                                {bottleneckInfo?.isBottleneck && (
                                                    <Text style={{ fontSize: 10 }}></Text>
                                                )}
                                            </View>
                                            <Text style={styles.taskTitleText} numberOfLines={1}>
                                                {t.title}
                                            </Text>
                                            <Text style={styles.taskMetaText}>
                                                👤 {t.assigneeName || 'Unassigned'}
                                            </Text>
                                        </View>

                                        {/* Completion Badge */}
                                        <View style={[
                                            styles.completionPill,
                                            t.status === 'Done' ? styles.completionPillDone :
                                                bottleneckInfo?.isBottleneck ? styles.completionPillAlert : styles.completionPillNormal
                                        ]}>
                                            <Text style={[
                                                styles.completionPillText,
                                                t.status === 'Done' ? styles.completionPillTextDone :
                                                    bottleneckInfo?.isBottleneck ? styles.completionPillTextAlert : styles.completionPillTextNormal
                                            ]}>
                                                {t.percent}%
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>
                    </View>

                    {/* RIGHT SCROLLABLE COLUMN: Timeline Canvas */}
                    <ScrollView
                        ref={horizontalScrollRef}
                        horizontal
                        showsHorizontalScrollIndicator={true}
                        style={styles.rightTimelineScroll}
                    >
                        <View style={{ width: timelineTotalWidth }}>
                            {/* Dates Header Row */}
                            <View style={styles.datesHeaderRow}>
                                {dateHeaders.map((dh) => (
                                    <View
                                        key={dh.dateStr}
                                        style={[
                                            styles.dateColumnHeader,
                                            { width: columnWidth },
                                            dh.isToday && styles.dateColumnHeaderToday,
                                        ]}
                                    >
                                        <Text style={[styles.dayOfWeekText, dh.isToday && styles.dayOfWeekTodayText]}>
                                            {dh.dayOfWeek}
                                        </Text>
                                        <Text style={[styles.dayDateText, dh.isToday && styles.dayDateTodayText]}>
                                            {dh.label.split(' ')[0]}
                                        </Text>
                                    </View>
                                ))}
                            </View>

                            {/* Timeline Bars Canvas */}
                            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }}>
                                {filteredTasks.map((t) => {
                                    const { leftPx, widthPx } = getTaskBarLayout(t);
                                    const bottleneckInfo = taskBottleneckMap[t.id];
                                    const isSelected = selectedTask?.id === t.id;

                                    return (
                                        <TouchableOpacity
                                            key={t.id}
                                            style={[
                                                styles.timelineRowCanvas,
                                                isSelected && styles.timelineRowCanvasSelected,
                                            ]}
                                            onPress={() => setSelectedTask(t)}
                                            activeOpacity={0.8}
                                        >
                                            {/* Background Grid Lines */}
                                            <View style={StyleSheet.absoluteFill} pointerEvents="none">
                                                <View style={{ flexDirection: 'row', height: '100%' }}>
                                                    {dateHeaders.map((dh) => (
                                                        <View
                                                            key={dh.dateStr}
                                                            style={[
                                                                styles.gridVerticalLine,
                                                                { width: columnWidth },
                                                                dh.isToday && styles.gridVerticalLineToday,
                                                            ]}
                                                        />
                                                    ))}
                                                </View>
                                            </View>

                                            {/* Task Gantt Bar */}
                                            <View
                                                style={[
                                                    styles.ganttBar,
                                                    {
                                                        left: leftPx,
                                                        width: widthPx,
                                                        backgroundColor: bottleneckInfo?.isBottleneck
                                                            ? '#fee2e2'
                                                            : t.status === 'Done'
                                                                ? '#dcfce7'
                                                                : t.status === 'In Progress'
                                                                    ? '#dbeafe'
                                                                    : '#f1f5f9',
                                                        borderColor: bottleneckInfo?.isBottleneck
                                                            ? '#ef4444'
                                                            : t.status === 'Done'
                                                                ? '#16a34a'
                                                                : t.status === 'In Progress'
                                                                    ? '#2563eb'
                                                                    : '#94a3b8',
                                                    },
                                                ]}
                                            >
                                                {/* Internal Progress Fill */}
                                                <View
                                                    style={[
                                                        styles.ganttBarProgressFill,
                                                        {
                                                            width: `${t.percent}%`,
                                                            backgroundColor: bottleneckInfo?.isBottleneck
                                                                ? '#dc2626'
                                                                : t.status === 'Done'
                                                                    ? '#16a34a'
                                                                    : t.status === 'In Progress'
                                                                        ? '#2563eb'
                                                                        : '#64748b',
                                                        },
                                                    ]}
                                                />

                                                {/* Bar Label */}
                                                <Text
                                                    style={[
                                                        styles.ganttBarLabel,
                                                        {
                                                            color: bottleneckInfo?.isBottleneck
                                                                ? '#991b1b'
                                                                : t.status === 'Done'
                                                                    ? '#14532d'
                                                                    : t.status === 'In Progress'
                                                                        ? '#1e3a8a'
                                                                        : '#334155',
                                                        },
                                                    ]}
                                                    numberOfLines={1}
                                                >
                                                    {bottleneckInfo?.isBottleneck ? `🚨 Due ${t.dueDate || 'Late'}` : `Due ${t.dueDate || 'TBD'}`}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>
                    </ScrollView>
                </View>
            )}

            {/* 6. TASK BOTTLENECK DETAIL DRAWER (BOTTOM) */}
            {selectedTask && (
                <View style={styles.detailDrawer}>
                    <View style={styles.detailDrawerHeader}>
                        <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Text style={styles.drawerTaskCode}>{selectedTask.taskCode}</Text>
                                <View style={[
                                    styles.drawerStatusBadge,
                                    selectedTask.status === 'Done' ? styles.statusBadgeDone :
                                        taskBottleneckMap[selectedTask.id]?.isBottleneck ? styles.statusBadgeAlert : styles.statusBadgeNormal
                                ]}>
                                    <Text style={styles.drawerStatusText}>
                                        {taskBottleneckMap[selectedTask.id]?.isBottleneck ? '⚠️ HOLDING BACK PROJECT' : selectedTask.status.toUpperCase()}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.drawerTaskTitle} numberOfLines={2}>
                                {selectedTask.title}
                            </Text>
                        </View>

                        <TouchableOpacity
                            style={styles.drawerCloseBtn}
                            onPress={() => setSelectedTask(null)}
                        >
                            <Text style={{ fontSize: 16, color: '#71717a' }}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Bottleneck Analysis Callout */}
                    {taskBottleneckMap[selectedTask.id]?.isBottleneck && (
                        <View style={styles.drawerBottleneckNotice}>
                            <Text style={styles.drawerBottleneckNoticeTitle}>CRITICAL DELAY ROOT CAUSE:</Text>
                            <Text style={styles.drawerBottleneckNoticeText}>
                                {taskBottleneckMap[selectedTask.id]?.reason}
                            </Text>
                        </View>
                    )}

                    {/* Task Attributes Row */}
                    <View style={styles.drawerGridRow}>
                        <View style={styles.drawerGridCol}>
                            <Text style={styles.drawerGridLabel}>ASSIGNEE</Text>
                            <Text style={styles.drawerGridVal}>👤 {selectedTask.assigneeName || 'Unassigned'}</Text>
                        </View>
                        <View style={styles.drawerGridCol}>
                            <Text style={styles.drawerGridLabel}>DUE DATE</Text>
                            <Text style={[styles.drawerGridVal, taskBottleneckMap[selectedTask.id]?.isBottleneck && { color: '#dc2626', fontWeight: '800' }]}>
                                📅 {selectedTask.dueDate || 'No Date'}
                            </Text>
                        </View>
                        <View style={styles.drawerGridCol}>
                            <Text style={styles.drawerGridLabel}>COMPLETION</Text>
                            <Text style={styles.drawerGridVal}>
                                📈 {selectedTask.percent}% Done {selectedTask.subtaskProgress ? `(${selectedTask.subtaskProgress})` : ''}
                            </Text>
                        </View>
                    </View>

                    {/* Actions */}
                    <View style={styles.drawerActionRow}>
                        <TouchableOpacity
                            style={styles.openDetailBtn}
                            onPress={() => {
                                const t = selectedTask;
                                setSelectedTask(null);
                                navigation?.navigate('TaskDetail', { task: t });
                            }}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.openDetailBtnText}>Open Full Task & Checklists →</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* 7. PROJECT SELECTOR MODAL */}
            <Modal
                visible={isProjectPickerVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsProjectPickerVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setIsProjectPickerVisible(false)}
                >
                    <View style={styles.pickerModalBox}>
                        <Text style={styles.pickerModalTitle}>Select Project for Gantt Timeline</Text>
                        <Text style={styles.pickerModalSub}>Review task progress and blockers across projects</Text>

                        <ScrollView style={{ maxHeight: 340 }}>
                            {projectsList.map((p) => {
                                const isCurrent = p.id === selectedProjectId;
                                return (
                                    <TouchableOpacity
                                        key={p.id}
                                        style={[styles.pickerProjectRow, isCurrent && styles.pickerProjectRowActive]}
                                        onPress={() => {
                                            setSelectedProjectId(p.id);
                                            setProject(p);
                                            setIsProjectPickerVisible(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <View style={{ flex: 1 }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                <Text style={styles.pickerProjectCode}>{p.code}</Text>
                                                <Text style={styles.pickerProjectName} numberOfLines={1}>{p.name}</Text>
                                            </View>
                                            <Text style={styles.pickerProjectProgress}>
                                                Progress: {p.actualProgress || 0}% · Health: {p.health || 'GREEN'}
                                            </Text>
                                        </View>
                                        {isCurrent && <Text style={{ color: '#2563eb', fontWeight: '800' }}>✓</Text>}
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>

                        <TouchableOpacity
                            style={styles.pickerCloseBtn}
                            onPress={() => setIsProjectPickerVisible(false)}
                        >
                            <Text style={styles.pickerCloseBtnText}>Close</Text>
                        </TouchableOpacity>
                    </View>
                </TouchableOpacity>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 12,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    headerTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    backButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#f4f4f5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    projectPickerTrigger: {
        flex: 1,
        paddingVertical: 2,
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: '#09090b',
    },
    headerSub: {
        fontSize: 12,
        fontWeight: '600',
        color: '#2563eb',
        marginTop: 1,
    },
    refreshIconBtn: {
        padding: 6,
    },
    kpiRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 12,
    },
    kpiCard: {
        flex: 1,
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 10,
    },
    kpiCardBottleneck: {
        backgroundColor: '#fef2f2',
        borderColor: '#fca5a5',
    },
    kpiCardNeutral: {
        backgroundColor: '#f8fafc',
        borderColor: '#e2e8f0',
    },
    kpiLabel: {
        fontSize: 9,
        fontWeight: '800',
        color: '#64748b',
        letterSpacing: 0.5,
    },
    kpiValueMain: {
        fontSize: 14,
        fontWeight: '800',
        color: '#0f172a',
        marginTop: 2,
    },
    kpiSubText: {
        fontSize: 10,
        color: '#64748b',
        marginTop: 2,
    },
    kpiProgressBar: {
        height: 4,
        backgroundColor: '#e2e8f0',
        borderRadius: 2,
        marginTop: 5,
        overflow: 'hidden',
    },
    kpiProgressFill: {
        height: '100%',
        backgroundColor: '#2563eb',
    },
    bottleneckBanner: {
        backgroundColor: '#fff1f2',
        borderBottomWidth: 1,
        borderColor: '#fecdd3',
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    bottleneckBannerTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#9f1239',
    },
    bottleneckBannerSub: {
        fontSize: 11,
        color: '#be123c',
        marginTop: 2,
    },
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderColor: '#e2e8f0',
    },
    filterChip: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 14,
        backgroundColor: '#f1f5f9',
    },
    filterChipActive: {
        backgroundColor: '#09090b',
    },
    filterChipActiveAlert: {
        backgroundColor: '#dc2626',
    },
    filterChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
    },
    filterChipTextActive: {
        color: '#ffffff',
    },
    filterChipTextAlert: {
        color: '#ffffff',
        fontWeight: '700',
    },
    zoomButtonsRow: {
        flexDirection: 'row',
        backgroundColor: '#f1f5f9',
        borderRadius: 8,
        padding: 2,
        marginLeft: 8,
    },
    zoomBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    zoomBtnActive: {
        backgroundColor: '#ffffff',
    },
    zoomBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b',
    },
    zoomBtnTextActive: {
        color: '#09090b',
    },
    ganttMainContainer: {
        flex: 1,
        flexDirection: 'row',
        backgroundColor: '#ffffff',
    },
    leftFixedColumn: {
        width: 175,
        borderRightWidth: 1.5,
        borderColor: '#e2e8f0',
        backgroundColor: '#ffffff',
        zIndex: 10,
    },
    leftHeaderBox: {
        height: 48,
        paddingHorizontal: 10,
        justifyContent: 'center',
        borderBottomWidth: 1,
        borderColor: '#e2e8f0',
        backgroundColor: '#f8fafc',
    },
    gridHeaderTitle: {
        fontSize: 10,
        fontWeight: '800',
        color: '#64748b',
        letterSpacing: 0.6,
    },
    gridHeaderSub: {
        fontSize: 9,
        fontWeight: '700',
        color: '#94a3b8',
    },
    leftTaskRow: {
        height: 52,
        paddingHorizontal: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: 1,
        borderColor: '#f1f5f9',
        backgroundColor: '#ffffff',
    },
    leftTaskRowBottleneck: {
        backgroundColor: '#fff5f5',
        borderLeftWidth: 3,
        borderLeftColor: '#dc2626',
    },
    leftTaskRowSelected: {
        backgroundColor: '#f0fdf4',
    },
    taskCodeText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#2563eb',
    },
    taskTitleText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0f172a',
        marginTop: 1,
    },
    taskMetaText: {
        fontSize: 10,
        color: '#64748b',
        marginTop: 1,
    },
    completionPill: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    completionPillNormal: {
        backgroundColor: '#f1f5f9',
    },
    completionPillDone: {
        backgroundColor: '#dcfce7',
    },
    completionPillAlert: {
        backgroundColor: '#fee2e2',
    },
    completionPillText: {
        fontSize: 10,
        fontWeight: '800',
    },
    completionPillTextNormal: {
        color: '#475569',
    },
    completionPillTextDone: {
        color: '#15803d',
    },
    completionPillTextAlert: {
        color: '#b91c1c',
    },
    rightTimelineScroll: {
        flex: 1,
        backgroundColor: '#ffffff',
    },
    datesHeaderRow: {
        height: 48,
        flexDirection: 'row',
        borderBottomWidth: 1,
        borderColor: '#e2e8f0',
        backgroundColor: '#f8fafc',
    },
    dateColumnHeader: {
        alignItems: 'center',
        justifyContent: 'center',
        borderRightWidth: 1,
        borderColor: '#f1f5f9',
    },
    dateColumnHeaderToday: {
        backgroundColor: '#eff6ff',
        borderRightColor: '#bfdbfe',
    },
    dayOfWeekText: {
        fontSize: 9,
        fontWeight: '700',
        color: '#94a3b8',
    },
    dayOfWeekTodayText: {
        color: '#2563eb',
    },
    dayDateText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#334155',
    },
    dayDateTodayText: {
        color: '#1d4ed8',
        fontWeight: '800',
    },
    timelineRowCanvas: {
        height: 52,
        borderBottomWidth: 1,
        borderColor: '#f1f5f9',
        justifyContent: 'center',
        position: 'relative',
    },
    timelineRowCanvasSelected: {
        backgroundColor: '#f0fdf4',
    },
    gridVerticalLine: {
        height: '100%',
        borderRightWidth: 1,
        borderColor: '#f8fafc',
    },
    gridVerticalLineToday: {
        backgroundColor: 'rgba(59, 130, 246, 0.04)',
        borderRightColor: '#93c5fd',
        borderRightWidth: 1.5,
    },
    ganttBar: {
        height: 28,
        borderRadius: 6,
        borderWidth: 1.5,
        justifyContent: 'center',
        position: 'absolute',
        overflow: 'hidden',
    },
    ganttBarProgressFill: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        opacity: 0.25,
    },
    ganttBarLabel: {
        fontSize: 10,
        fontWeight: '800',
        paddingHorizontal: 8,
        zIndex: 2,
    },
    detailDrawer: {
        backgroundColor: '#ffffff',
        borderTopWidth: 1.5,
        borderColor: '#e2e8f0',
        padding: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.1,
        shadowRadius: 5,
        elevation: 8,
    },
    detailDrawerHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
    },
    drawerTaskCode: {
        fontSize: 12,
        fontWeight: '800',
        color: '#2563eb',
    },
    drawerStatusBadge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    statusBadgeNormal: {
        backgroundColor: '#f1f5f9',
    },
    statusBadgeDone: {
        backgroundColor: '#dcfce7',
    },
    statusBadgeAlert: {
        backgroundColor: '#fee2e2',
    },
    drawerStatusText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#09090b',
    },
    drawerTaskTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#0f172a',
        marginTop: 3,
    },
    drawerCloseBtn: {
        padding: 4,
    },
    drawerBottleneckNotice: {
        backgroundColor: '#fff1f2',
        borderWidth: 1,
        borderColor: '#fecdd3',
        borderRadius: 8,
        padding: 10,
        marginTop: 10,
    },
    drawerBottleneckNoticeTitle: {
        fontSize: 10,
        fontWeight: '800',
        color: '#9f1239',
        letterSpacing: 0.5,
    },
    drawerBottleneckNoticeText: {
        fontSize: 12,
        color: '#be123c',
        marginTop: 2,
        lineHeight: 16,
    },
    drawerGridRow: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 12,
    },
    drawerGridCol: {
        flex: 1,
        backgroundColor: '#f8fafc',
        padding: 8,
        borderRadius: 8,
    },
    drawerGridLabel: {
        fontSize: 9,
        fontWeight: '800',
        color: '#64748b',
    },
    drawerGridVal: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0f172a',
        marginTop: 2,
    },
    drawerActionRow: {
        marginTop: 12,
    },
    openDetailBtn: {
        backgroundColor: '#09090b',
        borderRadius: 8,
        paddingVertical: 10,
        alignItems: 'center',
    },
    openDetailBtnText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    pickerModalBox: {
        width: '100%',
        maxWidth: 420,
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 20,
    },
    pickerModalTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#09090b',
    },
    pickerModalSub: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 2,
        marginBottom: 12,
    },
    pickerProjectRow: {
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderBottomWidth: 1,
        borderColor: '#f1f5f9',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    pickerProjectRowActive: {
        backgroundColor: '#eff6ff',
    },
    pickerProjectCode: {
        fontSize: 11,
        fontWeight: '800',
        color: '#2563eb',
    },
    pickerProjectName: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
    },
    pickerProjectProgress: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    pickerCloseBtn: {
        marginTop: 12,
        paddingVertical: 10,
        borderRadius: 8,
        backgroundColor: '#f4f4f5',
        alignItems: 'center',
    },
    pickerCloseBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#52525b',
    },
    loadingCenter: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 30,
    },
    loadingText: {
        fontSize: 13,
        color: '#64748b',
        marginTop: 10,
    },
    emptyCenter: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 40,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#09090b',
    },
    emptySub: {
        fontSize: 12,
        color: '#64748b',
        textAlign: 'center',
        marginTop: 4,
        lineHeight: 18,
    },
});
