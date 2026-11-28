// frontend/src/screens/tasks/GanttChartScreen.tsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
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
        <SafeAreaView className="flex-1 bg-[#f4f4f5]" style={{ backgroundColor: colors.background }}>
            {/* 1. TOP HEADER & PROJECT SELECTOR */}
            <View className="px-[16px] pt-[8px] pb-[12px] bg-white border-b border-[#e4e4e7]">
                <View className="flex-row items-center gap-[10px]">
                    <TouchableOpacity
                        className="w-[36px] h-[36px] rounded-full bg-[#f4f4f5] items-center justify-center"
                        onPress={() => navigation?.goBack()}
                        activeOpacity={0.7}
                    >
                        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M19 12H5M12 19l-7-7 7-7" />
                        </Svg>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="flex-1 py-[2px]"
                        onPress={() => setIsProjectPickerVisible(true)}
                        activeOpacity={0.8}
                    >
                        <View className="flex-1">
                            <Text className="text-[17px] font-extrabold text-[#09090b]" numberOfLines={1}>
                                {project.name || 'Gantt Timeline'}
                            </Text>
                            <Text className="text-[12px] font-semibold text-[#2563eb] mt-[1px]">
                                {project.code ? `${project.code} · ` : ''}Task Completion & Critical Path ▼
                            </Text>
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="p-[6px]"
                        onPress={fetchGanttData}
                        activeOpacity={0.7}
                    >
                        <Text className="text-[16px]">🔄</Text>
                    </TouchableOpacity>
                </View>

                {/* 2. PROGRESS & BOTTLENECK KPI SUMMARY */}
                <View className="flex-row gap-[8px] mt-[12px]">
                    <View className="flex-1 bg-[#f8fafc] rounded-[10px] border border-[#e2e8f0] p-[10px]">
                        <Text className="text-[9px] font-extrabold text-[#64748b] tracking-wider">COMPLETION</Text>
                        <Text className="text-[14px] font-extrabold text-[#0f172a] mt-[2px]">{completionStats.percent}%</Text>
                        <View className="h-[4px] bg-[#e2e8f0] rounded-[2px] mt-[5px] overflow-hidden">
                            <View className="h-full bg-[#2563eb]" style={{ width: `${completionStats.percent}%` }} />
                        </View>
                    </View>

                    <TouchableOpacity
                        className={`flex-1 rounded-[10px] border p-[10px] ${
                            completionStats.bottlenecks > 0 ? 'bg-[#fef2f2] border-[#fca5a5]' : 'bg-[#f8fafc] border-[#e2e8f0]'
                        }`}
                        onPress={() => setActiveFilter(activeFilter === 'BOTTLENECKS' ? 'ALL' : 'BOTTLENECKS')}
                        activeOpacity={0.8}
                    >
                        <Text className={`text-[9px] font-extrabold tracking-wider ${completionStats.bottlenecks > 0 ? 'text-[#b91c1c]' : 'text-[#64748b]'}`}>
                            HOLDING BACK
                        </Text>
                        <View className="flex-row items-center gap-[4px]">
                            <Text className="text-[16px]">{completionStats.bottlenecks > 0 ? '🚨' : '🟢'}</Text>
                            <Text className={`text-[14px] font-extrabold mt-[2px] ${completionStats.bottlenecks > 0 ? 'text-[#dc2626]' : 'text-[#0f172a]'}`}>
                                {completionStats.bottlenecks} {completionStats.bottlenecks === 1 ? 'Task' : 'Tasks'}
                            </Text>
                        </View>
                        <Text className="text-[10px] text-[#64748b] mt-[2px]">
                            {completionStats.bottlenecks > 0 ? 'Tap to view bottlenecks' : 'All tasks on schedule'}
                        </Text>
                    </TouchableOpacity>

                    <View className="flex-1 bg-[#f8fafc] rounded-[10px] border border-[#e2e8f0] p-[10px]">
                        <Text className="text-[9px] font-extrabold text-[#64748b] tracking-wider">ACTIVE SPRINT</Text>
                        <Text className="text-[14px] font-extrabold text-[#0f172a] mt-[2px]">{completionStats.inProgress} Active</Text>
                        <Text className="text-[10px] text-[#64748b] mt-[2px]">{completionStats.done} Completed</Text>
                    </View>
                </View>
            </View>

            {/* 3. BOTTLENECK WARNING BANNER (When Bottlenecks Exist) */}
            {bottleneckTasks.length > 0 && (
                <View className="bg-[#fff1f2] border-b border-[#fecdd3] px-[16px] py-[8px]">
                    <View className="flex-row items-center gap-[6px]">
                        <Text className="text-[12px] font-bold text-[#9f1239]">
                            {bottleneckTasks.length} {bottleneckTasks.length === 1 ? 'task is' : 'tasks are'} delaying project delivery:
                        </Text>
                    </View>
                    <Text className="text-[11px] text-[#be123c] mt-[2px]" numberOfLines={1}>
                        {bottleneckTasks.map((t) => `[${t.taskCode}] ${t.title}`).join(' · ')}
                    </Text>
                </View>
            )}

            {/* 4. CONTROLS: FILTERS & ZOOM */}
            <View className="flex-row items-center justify-between px-[16px] py-[8px] bg-white border-b border-[#e2e8f0]">
            </View>

            {/* 5. GANTT CHART SPLIT CONTAINER */}
            {loading ? (
                <View className="flex-1 items-center justify-center p-[30px]">
                    <ActivityIndicator size="large" color="#09090b" />
                    <Text className="text-[13px] text-[#64748b] mt-[10px]">Generating Gantt timeline & critical path...</Text>
                </View>
            ) : filteredTasks.length === 0 ? (
                <View className="flex-1 items-center justify-center p-[40px]">
                    <Text className="text-[36px] mb-[8px]">📊</Text>
                    <Text className="text-[16px] font-extrabold text-[#09090b]">
                        {activeFilter === 'BOTTLENECKS' ? 'No Critical Bottlenecks!' : 'No Tasks Found'}
                    </Text>
                    <Text className="text-[12px] text-[#64748b] text-center mt-[4px] leading-[18px]">
                        {activeFilter === 'BOTTLENECKS'
                            ? 'All deliverables in this project are progressing on or ahead of schedule.'
                            : 'Tasks added to this project will automatically map onto the Gantt timeline.'}
                    </Text>
                </View>
            ) : (
                <View className="flex-1 flex-row bg-white">
                    {/* LEFT FIXED COLUMN: Task Names & Completion */}
                    <View className="w-[175px] border-r-[1.5px] border-[#e2e8f0] bg-white z-10">
                        {/* Left Header */}
                        <View className="h-[48px] px-[10px] justify-center border-b border-[#e2e8f0] bg-[#f8fafc]">
                            <Text className="text-[10px] font-extrabold text-[#64748b] tracking-wider">TASK DELIVERABLE</Text>
                            <Text className="text-[9px] font-bold text-[#94a3b8]">DONE %</Text>
                        </View>

                        {/* Left Task Rows */}
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }}>
                            {filteredTasks.map((t) => {
                                const bottleneckInfo = taskBottleneckMap[t.id];
                                const isSelected = selectedTask?.id === t.id;

                                return (
                                    <TouchableOpacity
                                        key={t.id}
                                        className={`h-[52px] px-[10px] flex-row items-center justify-between border-b border-[#f1f5f9] ${
                                            bottleneckInfo?.isBottleneck
                                                ? 'bg-[#fff5f5] border-l-[3px] border-l-[#dc2626]'
                                                : isSelected
                                                    ? 'bg-[#f0fdf4]'
                                                    : 'bg-white'
                                        }`}
                                        onPress={() => setSelectedTask(t)}
                                        activeOpacity={0.8}
                                    >
                                        <View className="flex-1 mr-[6px]">
                                            <View className="flex-row items-center gap-[4px]">
                                                <Text className={`text-[10px] font-extrabold ${
                                                    bottleneckInfo?.isBottleneck ? 'text-[#dc2626]' : 'text-[#2563eb]'
                                                }`}>
                                                    {t.taskCode}
                                                </Text>
                                            </View>
                                            <Text className="text-[12px] font-bold text-[#0f172a] mt-[1px]" numberOfLines={1}>
                                                {t.title}
                                            </Text>
                                            <Text className="text-[10px] text-[#64748b] mt-[1px]">
                                                👤 {t.assigneeName || 'Unassigned'}
                                            </Text>
                                        </View>

                                        {/* Completion Badge */}
                                        <View className={`px-[6px] py-[2px] rounded-[6px] ${
                                            t.status === 'Done'
                                                ? 'bg-[#dcfce7]'
                                                : bottleneckInfo?.isBottleneck
                                                    ? 'bg-[#fee2e2]'
                                                    : 'bg-[#f1f5f9]'
                                        }`}>
                                            <Text className={`text-[10px] font-extrabold ${
                                                t.status === 'Done'
                                                    ? 'text-[#15803d]'
                                                    : bottleneckInfo?.isBottleneck
                                                        ? 'text-[#b91c1c]'
                                                        : 'text-[#475569]'
                                            }`}>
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
                        className="flex-1 bg-white"
                    >
                        <View style={{ width: timelineTotalWidth }}>
                            {/* Dates Header Row */}
                            <View className="h-[48px] flex-row border-b border-[#e2e8f0] bg-[#f8fafc]">
                                {dateHeaders.map((dh) => (
                                    <View
                                        key={dh.dateStr}
                                        className={`items-center justify-center border-r ${
                                            dh.isToday ? 'bg-[#eff6ff] border-r-[#bfdbfe]' : 'border-r-[#f1f5f9]'
                                        }`}
                                        style={{ width: columnWidth }}
                                    >
                                        <Text className={`text-[9px] font-bold ${dh.isToday ? 'text-[#2563eb]' : 'text-[#94a3b8]'}`}>
                                            {dh.dayOfWeek}
                                        </Text>
                                        <Text className={`text-[11px] ${dh.isToday ? 'text-[#1d4ed8] font-extrabold' : 'text-[#334155] font-bold'}`}>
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
                                            className={`h-[52px] border-b border-[#f1f5f9] justify-center relative ${
                                                isSelected ? 'bg-[#f0fdf4]' : ''
                                            }`}
                                            onPress={() => setSelectedTask(t)}
                                            activeOpacity={0.8}
                                        >
                                            {/* Background Grid Lines */}
                                            <View className="absolute inset-0" pointerEvents="none">
                                                <View className="flex-row h-full">
                                                    {dateHeaders.map((dh) => (
                                                        <View
                                                            key={dh.dateStr}
                                                            className={`h-full border-r ${
                                                                dh.isToday
                                                                    ? 'bg-blue-500/5 border-r-[#93c5fd] border-r-[1.5px]'
                                                                    : 'border-r-[#f8fafc]'
                                                            }`}
                                                            style={{ width: columnWidth }}
                                                        />
                                                    ))}
                                                </View>
                                            </View>

                                            {/* Task Gantt Bar */}
                                            <View
                                                className="h-[28px] rounded-[6px] border-[1.5px] justify-center absolute overflow-hidden"
                                                style={{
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
                                                }}
                                            >
                                                {/* Internal Progress Fill */}
                                                <View
                                                    className="absolute left-0 top-0 bottom-0 opacity-25"
                                                    style={{
                                                        width: `${t.percent}%`,
                                                        backgroundColor: bottleneckInfo?.isBottleneck
                                                            ? '#dc2626'
                                                            : t.status === 'Done'
                                                                ? '#16a34a'
                                                                : t.status === 'In Progress'
                                                                    ? '#2563eb'
                                                                    : '#64748b',
                                                    }}
                                                />

                                                {/* Bar Label */}
                                                <Text
                                                    className="text-[10px] font-extrabold px-[8px] z-10"
                                                    style={{
                                                        color: bottleneckInfo?.isBottleneck
                                                            ? '#991b1b'
                                                            : t.status === 'Done'
                                                                ? '#14532d'
                                                                : t.status === 'In Progress'
                                                                    ? '#1e3a8a'
                                                                    : '#334155',
                                                    }}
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
                <View className="bg-white border-t-[1.5px] border-[#e2e8f0] p-[16px] shadow-lg">
                    <View className="flex-row items-start justify-between">
                        <View className="flex-1">
                            <View className="flex-row items-center gap-[6px]">
                                <Text className="text-[12px] font-extrabold text-[#2563eb]">{selectedTask.taskCode}</Text>
                                <View className={`px-[6px] py-[2px] rounded-[4px] ${
                                    selectedTask.status === 'Done'
                                        ? 'bg-[#dcfce7]'
                                        : taskBottleneckMap[selectedTask.id]?.isBottleneck
                                            ? 'bg-[#fee2e2]'
                                            : 'bg-[#f1f5f9]'
                                }`}>
                                    <Text className="text-[9px] font-extrabold text-[#09090b]">
                                        {taskBottleneckMap[selectedTask.id]?.isBottleneck ? '⚠️ HOLDING BACK PROJECT' : selectedTask.status.toUpperCase()}
                                    </Text>
                                </View>
                            </View>
                            <Text className="text-[15px] font-extrabold text-[#0f172a] mt-[3px]" numberOfLines={2}>
                                {selectedTask.title}
                            </Text>
                        </View>

                        <TouchableOpacity
                            className="p-[4px]"
                            onPress={() => setSelectedTask(null)}
                        >
                            <Text className="text-[16px] text-[#71717a]">✕</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Bottleneck Analysis Callout */}
                    {taskBottleneckMap[selectedTask.id]?.isBottleneck && (
                        <View className="bg-[#fff1f2] border border-[#fecdd3] rounded-[8px] p-[10px] mt-[10px]">
                            <Text className="text-[10px] font-extrabold text-[#9f1239] tracking-wider">CRITICAL DELAY ROOT CAUSE:</Text>
                            <Text className="text-[12px] text-[#be123c] mt-[2px] leading-[16px]">
                                {taskBottleneckMap[selectedTask.id]?.reason}
                            </Text>
                        </View>
                    )}

                    {/* Task Attributes Row */}
                    <View className="flex-row gap-[12px] mt-[12px]">
                        <View className="flex-1 bg-[#f8fafc] p-[8px] rounded-[8px]">
                            <Text className="text-[9px] font-extrabold text-[#64748b]">ASSIGNEE</Text>
                            <Text className="text-[12px] font-bold text-[#0f172a] mt-[2px]">👤 {selectedTask.assigneeName || 'Unassigned'}</Text>
                        </View>
                        <View className="flex-1 bg-[#f8fafc] p-[8px] rounded-[8px]">
                            <Text className="text-[9px] font-extrabold text-[#64748b]">DUE DATE</Text>
                            <Text
                                className={`text-[12px] font-bold mt-[2px] ${
                                    taskBottleneckMap[selectedTask.id]?.isBottleneck ? 'text-[#dc2626] font-extrabold' : 'text-[#0f172a]'
                                }`}
                            >
                                📅 {selectedTask.dueDate || 'No Date'}
                            </Text>
                        </View>
                        <View className="flex-1 bg-[#f8fafc] p-[8px] rounded-[8px]">
                            <Text className="text-[9px] font-extrabold text-[#64748b]">COMPLETION</Text>
                            <Text className="text-[12px] font-bold text-[#0f172a] mt-[2px]">
                                📈 {selectedTask.percent}% Done {selectedTask.subtaskProgress ? `(${selectedTask.subtaskProgress})` : ''}
                            </Text>
                        </View>
                    </View>

                    {/* Actions */}
                    <View className="mt-[12px]">
                        <TouchableOpacity
                            className="bg-[#09090b] rounded-[8px] py-[10px] items-center"
                            onPress={() => {
                                const t = selectedTask;
                                setSelectedTask(null);
                                navigation?.navigate('TaskDetail', { task: t });
                            }}
                            activeOpacity={0.8}
                        >
                            <Text className="text-white text-[13px] font-bold">Open Full Task & Checklists →</Text>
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
                    className="flex-1 bg-black/50 justify-center items-center p-[20px]"
                    activeOpacity={1}
                    onPress={() => setIsProjectPickerVisible(false)}
                >
                    <View className="w-full max-w-[420px] bg-white rounded-[16px] p-[20px]">
                        <Text className="text-[16px] font-extrabold text-[#09090b]">Select Project for Gantt Timeline</Text>
                        <Text className="text-[12px] text-[#71717a] mt-[2px] mb-[12px]">Review task progress and blockers across projects</Text>

                        <ScrollView style={{ maxHeight: 340 }}>
                            {projectsList.map((p) => {
                                const isCurrent = p.id === selectedProjectId;
                                return (
                                    <TouchableOpacity
                                        key={p.id}
                                        className={`py-[10px] px-[12px] rounded-[8px] border-b border-[#f1f5f9] flex-row items-center justify-between ${
                                            isCurrent ? 'bg-[#eff6ff]' : ''
                                        }`}
                                        onPress={() => {
                                            setSelectedProjectId(p.id);
                                            setProject(p);
                                            setIsProjectPickerVisible(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <View className="flex-1">
                                            <View className="flex-row items-center gap-[6px]">
                                                <Text className="text-[11px] font-extrabold text-[#2563eb]">{p.code}</Text>
                                                <Text className="text-[13px] font-bold text-[#0f172a]" numberOfLines={1}>{p.name}</Text>
                                            </View>
                                            <Text className="text-[11px] text-[#64748b] mt-[2px]">
                                                Progress: {p.actualProgress || 0}% · Health: {p.health || 'GREEN'}
                                            </Text>
                                        </View>
                                        {isCurrent && <Text className="text-[#2563eb] font-extrabold">✓</Text>}
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>

                        <TouchableOpacity
                            className="mt-[12px] py-[10px] rounded-[8px] bg-[#f4f4f5] items-center"
                            onPress={() => setIsProjectPickerVisible(false)}
                        >
                            <Text className="text-[13px] font-bold text-[#52525b]">Close</Text>
                        </TouchableOpacity>
                    </View>
                </TouchableOpacity>
            </Modal>
        </SafeAreaView>
    );
}
