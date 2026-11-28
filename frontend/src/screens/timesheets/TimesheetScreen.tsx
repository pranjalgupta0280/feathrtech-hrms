// frontend/src/screens/TimesheetScreen.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    Modal,
    TextInput,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import apiClient from '../../api/client';

interface DayHeader {
    date: string;
    dayShort: string;
    dayNumber: string;
    fullDay: string;
    logged: number;
    attended: number;
    isOverAttended: boolean;
    isOnLeave?: boolean;
    isHoliday?: boolean;
}

interface TimesheetRowItem {
    id?: string;
    code?: string;
    title: string;
    hours: number[]; // 7 elements
    isCategory?: boolean;
}

interface ActiveTask {
    id: string;
    taskCode: string;
    title: string;
    status: string;
    project?: { name: string };
}

const getTodayDateString = (): string => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const getMondayOfDate = (dateObj: Date): Date => {
    const date = new Date(dateObj);
    const day = date.getDay();
    const diff = date.getDate() - day + (day === 0 ? -6 : 1);
    const mon = new Date(date.setDate(diff));
    mon.setHours(12, 0, 0, 0);
    return mon;
};

const formatDateToYMD = (d: Date): string => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const parseDateYMDLocal = (dateStr: string): Date => {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
        return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
    }
    return new Date();
};

const generateWeekDays = (mondayDate: Date): DayHeader[] => {
    const dayShorts = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const fullDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const result: DayHeader[] = [];
    for (let i = 0; i < 7; i++) {
        const cur = new Date(mondayDate);
        cur.setDate(mondayDate.getDate() + i);
        result.push({
            date: formatDateToYMD(cur),
            dayShort: dayShorts[i],
            dayNumber: String(cur.getDate()).padStart(2, '0'),
            fullDay: fullDays[i],
            logged: 0,
            attended: 0,
            isOverAttended: false,
        });
    }
    return result;
};

const generateWeekLabel = (mondayDate: Date): string => {
    const sunday = new Date(mondayDate);
    sunday.setDate(mondayDate.getDate() + 6);
    const startDay = String(mondayDate.getDate()).padStart(2, '0');
    const endDay = String(sunday.getDate()).padStart(2, '0');
    const month = mondayDate.toLocaleString('en-US', { month: 'short' });
    const year = mondayDate.getFullYear();
    return `${startDay} - ${endDay} ${month} ${year}`;
};

export default function TimesheetScreen({ navigation }: { navigation?: any }) {
    const initialMonday = useMemo(() => getMondayOfDate(new Date()), []);
    const initialMondayStr = useMemo(() => formatDateToYMD(initialMonday), [initialMonday]);

    const [currentWeekDate, setCurrentWeekDate] = useState<string>(initialMondayStr);
    const [weekLabel, setWeekLabel] = useState<string>(generateWeekLabel(initialMonday));
    const [isCurrentWeek, setIsCurrentWeek] = useState<boolean>(true);
    const [weekLocksLabel, setWeekLocksLabel] = useState<string>('Mon 16');
    const [isLocked, setIsLocked] = useState<boolean>(false);

    const [totalLogged, setTotalLogged] = useState<number>(0);
    const [totalAttended, setTotalAttended] = useState<number>(0);

    const [days, setDays] = useState<DayHeader[]>(generateWeekDays(initialMonday));

    const [taskRows, setTaskRows] = useState<TimesheetRowItem[]>([]);

    const [categoryRows, setCategoryRows] = useState<TimesheetRowItem[]>([
        {
            title: 'Meetings',
            hours: [0, 0, 0, 0, 0, 0, 0],
            isCategory: true,
        },
        {
            title: 'Training',
            hours: [0, 0, 0, 0, 0, 0, 0],
            isCategory: true,
        },
    ]);

    const [dailyLoggedTotals, setDailyLoggedTotals] = useState<number[]>([0, 0, 0, 0, 0, 0, 0]);
    const [dailyAttendedTotals, setDailyAttendedTotals] = useState<number[]>([0, 0, 0, 0, 0, 0, 0]);

    const [warnings, setWarnings] = useState<string[]>([]);

    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Modal state for + Log time
    const [isLogModalVisible, setIsLogModalVisible] = useState(false);
    const [activeTasks, setActiveTasks] = useState<ActiveTask[]>([]);
    const [selectedTaskId, setSelectedTaskId] = useState<string>('');
    const [logCategory, setLogCategory] = useState<'Task' | 'Meetings' | 'Training'>('Task');
    const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
    const [hoursInput, setHoursInput] = useState<string>('1.5');
    const [notesInput, setNotesInput] = useState<string>('');
    const [submitting, setSubmitting] = useState(false);

    // Fetch timesheet data from backend
    const fetchTimesheet = useCallback(async (weekDate: string) => {
        try {
            setLoading(true);
            const res = await apiClient.get('/timesheets/weekly', {
                params: { weekStartDate: weekDate },
            });

            if (res.data) {
                const d = res.data;
                if (d.weekLabel) setWeekLabel(d.weekLabel);
                setIsCurrentWeek(d.isCurrentWeek ?? true);
                if (d.weekLocksLabel) setWeekLocksLabel(d.weekLocksLabel);
                setIsLocked(d.isLocked || false);
                setTotalLogged(d.totalLogged ?? 0);
                setTotalAttended(d.totalAttended ?? 0);
                if (Array.isArray(d.days)) setDays(d.days);
                if (Array.isArray(d.taskRows)) {
                    setTaskRows(
                        d.taskRows.map((tr: any) => ({
                            id: tr.id,
                            code: tr.code,
                            title: tr.title,
                            hours: tr.hours || [0, 0, 0, 0, 0, 0, 0],
                        }))
                    );
                } else {
                    setTaskRows([]);
                }
                if (Array.isArray(d.categoryRows)) {
                    setCategoryRows(
                        d.categoryRows.map((cr: any) => ({
                            title: cr.category,
                            hours: cr.hours || [0, 0, 0, 0, 0, 0, 0],
                            isCategory: true,
                        }))
                    );
                }
                if (Array.isArray(d.dailyLoggedTotals)) setDailyLoggedTotals(d.dailyLoggedTotals);
                if (Array.isArray(d.dailyAttendedTotals)) setDailyAttendedTotals(d.dailyAttendedTotals);
                if (Array.isArray(d.warnings)) setWarnings(d.warnings);
            }
        } catch {
            // Keep current real data, do not overwrite with fake figures
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    // Load active tasks for logging dropdown (assigned to this employee only)
    const fetchActiveTasks = async () => {
        try {
            const res = await apiClient.get('/timesheets/active-tasks');
            if (Array.isArray(res.data) && res.data.length > 0) {
                setActiveTasks(res.data);
                setSelectedTaskId((prev) => (prev && res.data.some((t: any) => t.id === prev) ? prev : res.data[0].id));
            } else {
                setActiveTasks([]);
                setSelectedTaskId('');
            }
        } catch {
            setActiveTasks([]);
            setSelectedTaskId('');
        }
    };

    useEffect(() => {
        fetchTimesheet(currentWeekDate);
        fetchActiveTasks();
    }, [currentWeekDate, fetchTimesheet]);

    // Navigate to previous week
    const handlePrevWeek = () => {
        const cur = parseDateYMDLocal(currentWeekDate);
        cur.setDate(cur.getDate() - 7);
        setCurrentWeekDate(formatDateToYMD(cur));
    };

    // Navigate to next week
    const handleNextWeek = () => {
        const cur = parseDateYMDLocal(currentWeekDate);
        cur.setDate(cur.getDate() + 7);
        setCurrentWeekDate(formatDateToYMD(cur));
    };

    // Open modal with current day preselected
    const handleOpenLogModal = () => {
        if (isLocked) {
            Alert.alert('Week Locked', 'This week is locked. Past timesheets cannot be modified.');
            return;
        }
        const todayStr = getTodayDateString();
        const isTodayInWeek = days.some((d) => d.date === todayStr);
        if (isTodayInWeek) {
            setSelectedDate(todayStr);
        } else if (days.length > 0) {
            setSelectedDate(days[0].date);
        }
        setIsLogModalVisible(true);
    };

    // Submit logged time
    const handleSubmitTime = async () => {
        const hoursNum = parseFloat(hoursInput);
        if (isNaN(hoursNum) || hoursNum <= 0) {
            Alert.alert('Invalid Hours', 'Please enter a valid duration greater than 0.');
            return;
        }

        const remainder = Math.round((hoursNum % 0.25) * 100) / 100;
        if (remainder !== 0 && remainder !== 0.25) {
            Alert.alert(
                'Quarter Hours Required',
                'Hours must be in quarter-hour increments (e.g. 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0).'
            );
            return;
        }

        if (logCategory === 'Task') {
            if (!selectedTaskId) {
                Alert.alert(
                    'Task Required',
                    activeTasks.length === 0
                        ? 'You have no tasks assigned to you. You can only log time for tasks assigned to you, or log under Meetings / Training.'
                        : 'Please select a task assigned to you before saving.'
                );
                return;
            }
        }

        try {
            setSubmitting(true);
            const payload: any = {
                date: selectedDate,
                hours: hoursNum,
                category: logCategory,
                notes: notesInput.trim() || undefined,
            };

            if (logCategory === 'Task') {
                payload.taskId = selectedTaskId;
            }

            await apiClient.post('/timesheets/log', payload);
            Alert.alert('Success', `Logged ${hoursNum} h on ${selectedDate}.`);
            setIsLogModalVisible(false);
            setNotesInput('');
            fetchTimesheet(currentWeekDate);
        } catch (err: any) {
            const msg = err.response?.data?.message || err.message || 'Failed to log time';
            Alert.alert('Error', Array.isArray(msg) ? msg.join(', ') : msg);
        } finally {
            setSubmitting(false);
        }
    };

    // Format hour cell (e.g. 3 -> "3", 2.5 -> "2.5", 0 -> "")
    const formatCell = (val: number) => {
        if (!val || val === 0) return '';
        return String(val);
    };

    return (
        <SafeAreaView className="flex-1 bg-slate-50">
            <ScrollView
                className="flex-1"
                contentContainerClassName="px-4 pt-3 pb-6"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchTimesheet(currentWeekDate);
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* 1. TOP HEADER: Screen Title + Back Button */}
                <View className="flex-row items-center gap-3 mb-3">
                    {navigation?.canGoBack() && (
                        <TouchableOpacity
                            className="w-9 h-9 rounded-lg bg-slate-100 items-center justify-center"
                            onPress={() => navigation.goBack()}
                            activeOpacity={0.7}
                        >
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M19 12H5M12 19l-7-7 7-7" />
                            </Svg>
                        </TouchableOpacity>
                    )}
                    <Text className="text-2xl font-extrabold text-zinc-950 tracking-tight">Timesheet</Text>
                </View>

                {/* 2. WEEK SELECTOR: < 05 - 11 Oct 2026 > */}
                <View className="flex-row items-center justify-between bg-white rounded-[14px] py-2.5 px-3 border border-slate-200 mb-3 shadow-sm">
                    <TouchableOpacity
                        className="w-[34px] h-[34px] rounded-lg items-center justify-center bg-slate-100"
                        onPress={handlePrevWeek}
                        activeOpacity={0.7}
                    >
                        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M15 18l-6-6 6-6" />
                        </Svg>
                    </TouchableOpacity>

                    <View className="items-center">
                        <Text className="text-sm font-bold text-slate-900">{weekLabel}</Text>
                        <Text className="text-[11px] font-medium text-slate-500 mt-0.5">{isCurrentWeek ? 'This week' : 'Selected week'}</Text>
                    </View>

                    <TouchableOpacity
                        className="w-[34px] h-[34px] rounded-lg items-center justify-center bg-slate-100"
                        onPress={handleNextWeek}
                        activeOpacity={0.7}
                    >
                        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M9 18l6-6-6-6" />
                        </Svg>
                    </TouchableOpacity>
                </View>

                {/* 3. ROW OF 3 SUMMARY CARDS */}
                <View className="flex-row gap-2 mb-3.5">
                    {/* Card 1: Logged */}
                    <View className="flex-1 bg-white rounded-[14px] py-3 px-2.5 border border-slate-200 shadow-sm">
                        <Text className="text-[11px] font-semibold text-slate-500 mb-1">Logged</Text>
                        <Text className="text-base font-extrabold text-zinc-950">{totalLogged} h</Text>
                    </View>

                    {/* Card 2: Attended */}
                    <View className="flex-1 bg-white rounded-[14px] py-3 px-2.5 border border-slate-200 shadow-sm">
                        <Text className="text-[11px] font-semibold text-slate-500 mb-1">Attended</Text>
                        <Text className="text-base font-extrabold text-zinc-950">{totalAttended} h</Text>
                    </View>

                    {/* Card 3: Week locks */}
                    <View className="flex-1 bg-white rounded-[14px] py-3 px-2.5 border border-slate-200 shadow-sm">
                        <Text className="text-[11px] font-semibold text-slate-500 mb-1">Week locks</Text>
                        <Text className="text-base font-extrabold text-zinc-950">{weekLocksLabel}</Text>
                    </View>
                </View>

                {/* 4. TIMESHEET MATRIX TABLE (SCR-TK-06) */}
                <View className="bg-white rounded-[14px] border border-slate-200 py-2.5 px-2.5 mb-3 shadow-sm">
                    {/* Table Header Row */}
                    <View className="flex-row items-center pb-2 border-b border-slate-100">
                        <View className="flex-[2.4] pr-1.5">
                            <Text className="text-xs font-bold text-slate-500">Task</Text>
                        </View>
                        {days.map((d, idx) => (
                            <View key={d.date || idx} className="flex-1 items-center justify-center">
                                <Text className="text-[10px] font-bold text-slate-500">{d.dayShort}</Text>
                                <Text className="text-[11px] font-semibold text-slate-400 mt-0.5">{d.dayNumber}</Text>
                            </View>
                        ))}
                    </View>

                    {/* Task Rows */}
                    {taskRows.length === 0 ? (
                        <View className="py-4 items-center justify-center">
                            <Text className="text-xs text-slate-400 italic">
                                No task hours logged for this week
                            </Text>
                        </View>
                    ) : (
                        taskRows.map((row, rIdx) => (
                            <View key={row.id || rIdx} className="flex-row items-center py-2 border-b border-slate-100">
                                <View className="flex-[2.4] pr-1.5">
                                    <Text className="text-[11px] font-semibold text-slate-800 leading-[14px]" numberOfLines={2}>
                                        {row.code ? `${row.code} ` : ''}
                                        {row.title}
                                    </Text>
                                </View>
                                {row.hours.map((val, hIdx) => (
                                    <View key={hIdx} className="flex-1 items-center justify-center">
                                        <Text className="text-[11px] font-semibold text-slate-900">{formatCell(val)}</Text>
                                    </View>
                                ))}
                            </View>
                        ))
                    )}

                    {/* Non-Task Category Rows (Meetings, Training) */}
                    {categoryRows.map((cat, cIdx) => (
                        <View key={`cat-${cIdx}`} className="flex-row items-center py-2 border-b border-slate-100">
                            <View className="flex-[2.4] pr-1.5">
                                <Text className="text-[11px] font-semibold text-slate-600">{cat.title}</Text>
                            </View>
                            {cat.hours.map((val, hIdx) => (
                                <View key={hIdx} className="flex-1 items-center justify-center">
                                    <Text className="text-[11px] font-semibold text-slate-900">{formatCell(val)}</Text>
                                </View>
                            ))}
                        </View>
                    ))}

                    {/* Divider before Totals */}
                    <View className="h-[1px] bg-slate-200 my-1" />

                    {/* Summary Row 1: Logged */}
                    <View className="flex-row items-center py-1.5">
                        <View className="flex-[2.4] pr-1.5">
                            <Text className="text-xs font-extrabold text-zinc-950">Logged</Text>
                        </View>
                        {dailyLoggedTotals.map((tot, idx) => {
                            const isOver = days[idx]?.isOverAttended;
                            return (
                                <View key={idx} className="flex-1 items-center justify-center">
                                    {isOver ? (
                                        <View className="bg-red-100 px-1.5 py-0.5 rounded-[5px]">
                                            <Text className="text-xs font-extrabold text-red-600">{tot}</Text>
                                        </View>
                                    ) : (
                                        <Text className="text-xs font-extrabold text-zinc-950">{tot > 0 ? tot : ''}</Text>
                                    )}
                                </View>
                            );
                        })}
                    </View>

                    {/* Summary Row 2: Attended */}
                    <View className="flex-row items-center py-1">
                        <View className="flex-[2.4] pr-1.5">
                            <Text className="text-[11px] font-medium text-slate-500">Attended</Text>
                        </View>
                        {dailyAttendedTotals.map((att, idx) => (
                            <View key={idx} className="flex-1 items-center justify-center">
                                <Text className="text-[11px] font-medium text-slate-500">{att > 0 ? att : 0}</Text>
                            </View>
                        ))}
                    </View>
                </View>

                {/* 5. WARNING BANNER (SCR-TK-06 Peach Highlight Box) */}
                {warnings.length > 0 && (
                    <View className="bg-amber-50 border border-amber-200 rounded-[10px] py-2 px-3 mb-4">
                        {warnings.map((msg, wIdx) => (
                            <Text key={wIdx} className="text-[11.5px] font-semibold text-amber-700 leading-4">
                                {msg}
                            </Text>
                        ))}
                    </View>
                )}

                <View style={{ height: 90 }} />
            </ScrollView>

            {/* 6. BOTTOM FLOATING ACTION BUTTON (+ Log time) */}
            <View className="absolute bottom-5 right-5">
                <TouchableOpacity
                    className={`flex-row items-center gap-1.5 py-3 px-5 rounded-full shadow-lg ${isLocked ? 'bg-slate-400' : 'bg-sky-600 shadow-sky-600'}`}
                    activeOpacity={0.85}
                    onPress={handleOpenLogModal}
                >
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                        <Path d="M12 5v14M5 12h14" />
                    </Svg>
                    <Text className="text-sm font-bold text-white">{isLocked ? 'Week Locked' : 'Log time'}</Text>
                </TouchableOpacity>
            </View>

            {/* 7. MODAL: LOG TIME ON TASK OR CATEGORY */}
            <Modal
                visible={isLogModalVisible}
                animationType="slide"
                transparent
                onRequestClose={() => setIsLogModalVisible(false)}
            >
                <View className="flex-1 bg-black/50 justify-end">
                    <View className="bg-white rounded-t-[20px] px-5 pt-4.5 pb-6 max-h-[88%]">
                        {/* Modal Header */}
                        <View className="flex-row items-center justify-between pb-3.5 border-b border-slate-100">
                            <Text className="text-lg font-extrabold text-zinc-950">Log Time</Text>
                            <TouchableOpacity
                                className="p-1"
                                onPress={() => setIsLogModalVisible(false)}
                            >
                                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#71717a" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                    <Path d="M18 6L6 18M6 6l12 12" />
                                </Svg>
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false}>
                            {/* Type Selector (Task vs Non-task) */}
                            <Text className="text-[11px] font-bold text-slate-500 tracking-wider mb-1.5">CATEGORY</Text>
                            <View className="flex-row gap-2">
                                {(['Task', 'Meetings', 'Training'] as const).map((cat) => (
                                    <TouchableOpacity
                                        key={cat}
                                        className={`flex-1 py-2 items-center justify-center rounded-lg border ${logCategory === cat ? 'bg-slate-900 border-slate-900' : 'bg-slate-100 border-slate-200'}`}
                                        onPress={() => setLogCategory(cat)}
                                    >
                                        <Text
                                            className={`text-xs font-semibold ${logCategory === cat ? 'text-white' : 'text-slate-600'}`}
                                        >
                                            {cat}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Select Task if Category === Task (Assigned Tasks Only) */}
                            {logCategory === 'Task' && (
                                <View style={{ marginTop: 14 }}>
                                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <Text className="text-[11px] font-bold text-slate-500 tracking-wider mb-1.5">ASSIGNED TASK</Text>
                                        <Text style={{ fontSize: 11, color: '#64748b' }}>
                                            {activeTasks.length} {activeTasks.length === 1 ? 'task' : 'tasks'} assigned
                                        </Text>
                                    </View>

                                    {activeTasks.length === 0 ? (
                                        <View className="bg-slate-50 rounded-xl p-3.5 items-center border border-slate-200 mt-1.5">
                                            <Text className="text-[22px] mb-1">📋</Text>
                                            <Text className="text-xs font-bold text-slate-900 mb-0.5">No tasks assigned to you</Text>
                                            <Text className="text-[11px] text-slate-500 text-center leading-4">
                                                You can only log time for tasks assigned to you. Contact your PM to assign tasks, or switch to Meetings / Training above.
                                            </Text>
                                        </View>
                                    ) : (
                                        <View className="gap-1.5">
                                            {activeTasks.map((t) => {
                                                const isSel = selectedTaskId === t.id;
                                                return (
                                                    <TouchableOpacity
                                                        key={t.id}
                                                        className={`flex-row items-center justify-between py-2 px-3 rounded-[10px] border ${isSel ? 'bg-sky-50 border-sky-600' : 'bg-slate-50 border-slate-200'}`}
                                                        onPress={() => setSelectedTaskId(t.id)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <View className="flex-1 mr-2">
                                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                                <Text className={`text-[11px] font-extrabold ${isSel ? 'text-sky-600' : 'text-slate-500'}`}>
                                                                    {t.taskCode}
                                                                </Text>
                                                                {t.project && (
                                                                    <View className="bg-slate-100 px-1.5 py-0.5 rounded">
                                                                        <Text className="text-[10px] font-semibold text-slate-600" numberOfLines={1}>
                                                                            {t.project.name}
                                                                        </Text>
                                                                    </View>
                                                                )}
                                                            </View>
                                                            <Text className="text-xs font-semibold text-slate-900 mt-0.5" numberOfLines={2}>
                                                                {t.title}
                                                            </Text>
                                                        </View>
                                                        <View className={`px-1.5 py-0.5 rounded-[6px] ${isSel ? 'bg-sky-600' : 'bg-slate-100'}`}>
                                                            <Text className={`text-[10px] font-bold ${isSel ? 'text-white' : 'text-slate-600'}`}>
                                                                {t.status}
                                                            </Text>
                                                        </View>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    )}
                                </View>
                            )}

                            {/* Target Date in Week */}
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
                                <Text className="text-[11px] font-bold text-slate-500 tracking-wider mb-1.5">DATE</Text>
                                <Text className="text-[11px] font-bold text-sky-600">
                                    {selectedDate === getTodayDateString() ? 'Today (13 Nov 2026)' : selectedDate}
                                </Text>
                            </View>
                            <View className="flex-row gap-1.5">
                                {days.map((d) => {
                                    const isSel = selectedDate === d.date;
                                    const isToday = d.date === getTodayDateString();
                                    return (
                                        <TouchableOpacity
                                            key={d.date}
                                            className={`flex-1 items-center justify-center py-2 rounded-lg border ${isSel ? 'bg-sky-600 border-sky-600' : isToday ? 'border-sky-400 bg-sky-50' : 'bg-slate-50 border-slate-200'}`}
                                            onPress={() => setSelectedDate(d.date)}
                                        >
                                            <Text className={`text-[10px] font-bold ${isSel ? 'text-white' : isToday ? 'text-sky-600' : 'text-slate-500'}`}>
                                                {d.dayShort}
                                            </Text>
                                            <Text className={`text-xs font-bold mt-0.5 ${isSel ? 'text-white' : isToday ? 'text-sky-600 font-extrabold' : 'text-slate-900'}`}>
                                                {d.dayNumber}
                                            </Text>
                                            {isToday && (
                                                <Text className={`text-[8px] font-extrabold mt-0.5 ${isSel ? 'text-white' : 'text-sky-600'}`}>
                                                    Today
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* Hours Input (Quarter Hours) */}
                            <Text className="text-[11px] font-bold text-slate-500 tracking-wider mb-1.5 mt-3.5">
                                DURATION (IN QUARTER HOURS)
                            </Text>
                            <View className="flex-row items-center gap-2.5">
                                <TextInput
                                    className="w-[100px] bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-[15px] font-bold text-zinc-950"
                                    keyboardType="decimal-pad"
                                    value={hoursInput}
                                    onChangeText={setHoursInput}
                                    placeholder="e.g. 1.5"
                                    placeholderTextColor="#94a3b8"
                                />
                                <Text className="text-xs font-semibold text-slate-500">hours</Text>
                            </View>

                            {/* Quick Increment Chips */}
                            <View className="flex-row flex-wrap gap-1.5 mt-2">
                                {[0.5, 1.0, 1.5, 2.0, 3.0, 4.0].map((h) => (
                                    <TouchableOpacity
                                        key={h}
                                        className="px-2.5 py-1 bg-slate-100 rounded-md border border-slate-200"
                                        onPress={() => setHoursInput(String(h))}
                                    >
                                        <Text className="text-[11px] font-semibold text-slate-700">+{h}h</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Optional Notes */}
                            <Text className="text-[11px] font-bold text-slate-500 tracking-wider mb-1.5 mt-3.5">NOTE (OPTIONAL)</Text>
                            <TextInput
                                className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-zinc-950 min-h-[50px]"
                                placeholder="Summary of work completed..."
                                placeholderTextColor="#94a3b8"
                                multiline
                                numberOfLines={2}
                                value={notesInput}
                                onChangeText={setNotesInput}
                            />

                            {/* Submit Button */}
                            <TouchableOpacity
                                className={`bg-zinc-950 rounded-[10px] py-3.5 items-center justify-center mt-5 ${(submitting || (logCategory === 'Task' && activeTasks.length === 0)) ? 'opacity-50' : ''}`}
                                onPress={handleSubmitTime}
                                disabled={submitting || (logCategory === 'Task' && activeTasks.length === 0)}
                                activeOpacity={0.8}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#ffffff" />
                                ) : (
                                    <Text className="text-sm font-bold text-white">
                                        {logCategory === 'Task' && activeTasks.length === 0
                                            ? 'No Task Assigned'
                                            : 'Save Time Entry'}
                                    </Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
