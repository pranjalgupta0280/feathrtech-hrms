// frontend/src/screens/TimesheetScreen.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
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
        <SafeAreaView style={styles.safeArea}>
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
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
                <View style={styles.header}>
                    {navigation?.canGoBack() && (
                        <TouchableOpacity
                            style={styles.backButton}
                            onPress={() => navigation.goBack()}
                            activeOpacity={0.7}
                        >
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M19 12H5M12 19l-7-7 7-7" />
                            </Svg>
                        </TouchableOpacity>
                    )}
                    <Text style={styles.headerTitle}>Timesheet</Text>
                </View>

                {/* 2. WEEK SELECTOR: < 05 - 11 Oct 2026 > */}
                <View style={styles.weekSelectorCard}>
                    <TouchableOpacity
                        style={styles.arrowButton}
                        onPress={handlePrevWeek}
                        activeOpacity={0.7}
                    >
                        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M15 18l-6-6 6-6" />
                        </Svg>
                    </TouchableOpacity>

                    <View style={styles.weekLabelBox}>
                        <Text style={styles.weekLabelMain}>{weekLabel}</Text>
                        <Text style={styles.weekLabelSub}>{isCurrentWeek ? 'This week' : 'Selected week'}</Text>
                    </View>

                    <TouchableOpacity
                        style={styles.arrowButton}
                        onPress={handleNextWeek}
                        activeOpacity={0.7}
                    >
                        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M9 18l6-6-6-6" />
                        </Svg>
                    </TouchableOpacity>
                </View>

                {/* 3. ROW OF 3 SUMMARY CARDS */}
                <View style={styles.summaryRow}>
                    {/* Card 1: Logged */}
                    <View style={styles.summaryCard}>
                        <Text style={styles.summaryLabel}>Logged</Text>
                        <Text style={styles.summaryValue}>{totalLogged} h</Text>
                    </View>

                    {/* Card 2: Attended */}
                    <View style={styles.summaryCard}>
                        <Text style={styles.summaryLabel}>Attended</Text>
                        <Text style={styles.summaryValue}>{totalAttended} h</Text>
                    </View>

                    {/* Card 3: Week locks */}
                    <View style={styles.summaryCard}>
                        <Text style={styles.summaryLabel}>Week locks</Text>
                        <Text style={styles.summaryValue}>{weekLocksLabel}</Text>
                    </View>
                </View>

                {/* 4. TIMESHEET MATRIX TABLE (SCR-TK-06) */}
                <View style={styles.tableCard}>
                    {/* Table Header Row */}
                    <View style={styles.tableHeaderRow}>
                        <View style={styles.taskColHeader}>
                            <Text style={styles.tableHeaderLabel}>Task</Text>
                        </View>
                        {days.map((d, idx) => (
                            <View key={d.date || idx} style={styles.dayColHeader}>
                                <Text style={styles.dayInitialText}>{d.dayShort}</Text>
                                <Text style={styles.dayNumText}>{d.dayNumber}</Text>
                            </View>
                        ))}
                    </View>

                    {/* Task Rows */}
                    {taskRows.length === 0 ? (
                        <View style={styles.emptyTaskRowsBox}>
                            <Text style={styles.emptyTaskRowsText}>
                                No task hours logged for this week
                            </Text>
                        </View>
                    ) : (
                        taskRows.map((row, rIdx) => (
                            <View key={row.id || rIdx} style={styles.tableDataRow}>
                                <View style={styles.taskColData}>
                                    <Text style={styles.taskRowTitle} numberOfLines={2}>
                                        {row.code ? `${row.code} ` : ''}
                                        {row.title}
                                    </Text>
                                </View>
                                {row.hours.map((val, hIdx) => (
                                    <View key={hIdx} style={styles.dayColData}>
                                        <Text style={styles.cellHourText}>{formatCell(val)}</Text>
                                    </View>
                                ))}
                            </View>
                        ))
                    )}

                    {/* Non-Task Category Rows (Meetings, Training) */}
                    {categoryRows.map((cat, cIdx) => (
                        <View key={`cat-${cIdx}`} style={styles.tableDataRow}>
                            <View style={styles.taskColData}>
                                <Text style={styles.categoryRowTitle}>{cat.title}</Text>
                            </View>
                            {cat.hours.map((val, hIdx) => (
                                <View key={hIdx} style={styles.dayColData}>
                                    <Text style={styles.cellHourText}>{formatCell(val)}</Text>
                                </View>
                            ))}
                        </View>
                    ))}

                    {/* Divider before Totals */}
                    <View style={styles.tableDivider} />

                    {/* Summary Row 1: Logged */}
                    <View style={styles.totalDataRow}>
                        <View style={styles.taskColData}>
                            <Text style={styles.totalRowLabel}>Logged</Text>
                        </View>
                        {dailyLoggedTotals.map((tot, idx) => {
                            const isOver = days[idx]?.isOverAttended;
                            return (
                                <View key={idx} style={styles.dayColData}>
                                    {isOver ? (
                                        <View style={styles.overAttendedCapsule}>
                                            <Text style={styles.overAttendedText}>{tot}</Text>
                                        </View>
                                    ) : (
                                        <Text style={styles.loggedTotalText}>{tot > 0 ? tot : ''}</Text>
                                    )}
                                </View>
                            );
                        })}
                    </View>

                    {/* Summary Row 2: Attended */}
                    <View style={styles.attendedDataRow}>
                        <View style={styles.taskColData}>
                            <Text style={styles.attendedRowLabel}>Attended</Text>
                        </View>
                        {dailyAttendedTotals.map((att, idx) => (
                            <View key={idx} style={styles.dayColData}>
                                <Text style={styles.attendedTotalText}>{att > 0 ? att : ''}</Text>
                            </View>
                        ))}
                    </View>
                </View>

                {/* 5. WARNING BANNER (SCR-TK-06 Peach Highlight Box) */}
                {warnings.length > 0 && (
                    <View style={styles.warningContainer}>
                        {warnings.map((msg, wIdx) => (
                            <Text key={wIdx} style={styles.warningText}>
                                {msg}
                            </Text>
                        ))}
                    </View>
                )}

                <View style={{ height: 90 }} />
            </ScrollView>

            {/* 6. BOTTOM FLOATING ACTION BUTTON (+ Log time) */}
            <View style={styles.bottomBarContainer}>
                <TouchableOpacity
                    style={[styles.logTimeFab, isLocked && { backgroundColor: '#94a3b8' }]}
                    activeOpacity={0.85}
                    onPress={handleOpenLogModal}
                >
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                        <Path d="M12 5v14M5 12h14" />
                    </Svg>
                    <Text style={styles.logTimeFabText}>{isLocked ? 'Week Locked' : 'Log time'}</Text>
                </TouchableOpacity>
            </View>

            {/* 7. MODAL: LOG TIME ON TASK OR CATEGORY */}
            <Modal
                visible={isLogModalVisible}
                animationType="slide"
                transparent
                onRequestClose={() => setIsLogModalVisible(false)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        {/* Modal Header */}
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Log Time</Text>
                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                onPress={() => setIsLogModalVisible(false)}
                            >
                                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#71717a" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                    <Path d="M18 6L6 18M6 6l12 12" />
                                </Svg>
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false}>
                            {/* Type Selector (Task vs Non-task) */}
                            <Text style={styles.inputLabel}>CATEGORY</Text>
                            <View style={styles.categoryToggleRow}>
                                {(['Task', 'Meetings', 'Training'] as const).map((cat) => (
                                    <TouchableOpacity
                                        key={cat}
                                        style={[
                                            styles.categoryChip,
                                            logCategory === cat && styles.categoryChipActive,
                                        ]}
                                        onPress={() => setLogCategory(cat)}
                                    >
                                        <Text
                                            style={[
                                                styles.categoryChipText,
                                                logCategory === cat && styles.categoryChipTextActive,
                                            ]}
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
                                        <Text style={styles.inputLabel}>ASSIGNED TASK</Text>
                                        <Text style={{ fontSize: 11, color: '#64748b' }}>
                                            {activeTasks.length} {activeTasks.length === 1 ? 'task' : 'tasks'} assigned
                                        </Text>
                                    </View>

                                    {activeTasks.length === 0 ? (
                                        <View style={styles.noTasksBox}>
                                            <Text style={styles.noTasksIcon}>📋</Text>
                                            <Text style={styles.noTasksTitle}>No tasks assigned to you</Text>
                                            <Text style={styles.noTasksDesc}>
                                                You can only log time for tasks assigned to you. Contact your PM to assign tasks, or switch to Meetings / Training above.
                                            </Text>
                                        </View>
                                    ) : (
                                        <View style={styles.taskList}>
                                            {activeTasks.map((t) => {
                                                const isSel = selectedTaskId === t.id;
                                                return (
                                                    <TouchableOpacity
                                                        key={t.id}
                                                        style={[styles.taskOptionCard, isSel && styles.taskOptionCardActive]}
                                                        onPress={() => setSelectedTaskId(t.id)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <View style={styles.taskOptionLeft}>
                                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                                <Text style={[styles.taskOptionCode, isSel && styles.taskOptionCodeActive]}>
                                                                    {t.taskCode}
                                                                </Text>
                                                                {t.project && (
                                                                    <View style={styles.taskProjectTag}>
                                                                        <Text style={styles.taskProjectTagText} numberOfLines={1}>
                                                                            {t.project.name}
                                                                        </Text>
                                                                    </View>
                                                                )}
                                                            </View>
                                                            <Text style={styles.taskOptionTitle} numberOfLines={2}>
                                                                {t.title}
                                                            </Text>
                                                        </View>
                                                        <View style={[styles.statusBadgeSmall, { backgroundColor: isSel ? '#0284c7' : '#f1f5f9' }]}>
                                                            <Text style={[styles.statusBadgeSmallText, { color: isSel ? '#ffffff' : '#475569' }]}>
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
                                <Text style={styles.inputLabel}>DATE</Text>
                                <Text style={styles.todayHintText}>
                                    {selectedDate === getTodayDateString() ? 'Today (13 Nov 2026)' : selectedDate}
                                </Text>
                            </View>
                            <View style={styles.dayPillsRow}>
                                {days.map((d) => {
                                    const isSel = selectedDate === d.date;
                                    const isToday = d.date === getTodayDateString();
                                    return (
                                        <TouchableOpacity
                                            key={d.date}
                                            style={[
                                                styles.dayPill,
                                                isSel && styles.dayPillActive,
                                                isToday && !isSel && styles.dayPillToday,
                                            ]}
                                            onPress={() => setSelectedDate(d.date)}
                                        >
                                            <Text style={[styles.dayPillDay, isSel && styles.dayPillTextActive, isToday && !isSel && styles.dayPillDayToday]}>
                                                {d.dayShort}
                                            </Text>
                                            <Text style={[styles.dayPillNum, isSel && styles.dayPillTextActive, isToday && !isSel && styles.dayPillNumToday]}>
                                                {d.dayNumber}
                                            </Text>
                                            {isToday && (
                                                <Text style={[styles.todayTinyBadge, isSel && { color: '#ffffff' }]}>
                                                    Today
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* Hours Input (Quarter Hours) */}
                            <Text style={[styles.inputLabel, { marginTop: 14 }]}>
                                DURATION (IN QUARTER HOURS)
                            </Text>
                            <View style={styles.hoursRow}>
                                <TextInput
                                    style={styles.hoursInput}
                                    keyboardType="decimal-pad"
                                    value={hoursInput}
                                    onChangeText={setHoursInput}
                                    placeholder="e.g. 1.5"
                                    placeholderTextColor="#94a3b8"
                                />
                                <Text style={styles.hoursSuffix}>hours</Text>
                            </View>

                            {/* Quick Increment Chips */}
                            <View style={styles.quickHoursRow}>
                                {[0.5, 1.0, 1.5, 2.0, 3.0, 4.0].map((h) => (
                                    <TouchableOpacity
                                        key={h}
                                        style={styles.quickHourChip}
                                        onPress={() => setHoursInput(String(h))}
                                    >
                                        <Text style={styles.quickHourText}>+{h}h</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Optional Notes */}
                            <Text style={[styles.inputLabel, { marginTop: 14 }]}>NOTE (OPTIONAL)</Text>
                            <TextInput
                                style={styles.notesInput}
                                placeholder="Summary of work completed..."
                                placeholderTextColor="#94a3b8"
                                multiline
                                numberOfLines={2}
                                value={notesInput}
                                onChangeText={setNotesInput}
                            />

                            {/* Submit Button */}
                            <TouchableOpacity
                                style={[
                                    styles.submitBtn,
                                    (submitting || (logCategory === 'Task' && activeTasks.length === 0)) && { opacity: 0.5 },
                                ]}
                                onPress={handleSubmitTime}
                                disabled={submitting || (logCategory === 'Task' && activeTasks.length === 0)}
                                activeOpacity={0.8}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#ffffff" />
                                ) : (
                                    <Text style={styles.submitBtnText}>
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
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 12,
    },
    backButton: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: '#09090b',
        letterSpacing: -0.5,
    },

    // 2. Week Selector
    weekSelectorCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 12,
    },
    arrowButton: {
        width: 34,
        height: 34,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f1f5f9',
    },
    weekLabelBox: {
        alignItems: 'center',
    },
    weekLabelMain: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0f172a',
    },
    weekLabelSub: {
        fontSize: 11,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 1,
    },

    // 3. Summary 3-Card Row
    summaryRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 14,
    },
    summaryCard: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    summaryLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
        marginBottom: 4,
    },
    summaryValue: {
        fontSize: 16,
        fontWeight: '800',
        color: '#09090b',
    },

    // 4. Matrix Table
    tableCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingVertical: 10,
        paddingHorizontal: 10,
        marginBottom: 12,
    },
    tableHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    taskColHeader: {
        flex: 2.4,
        paddingRight: 6,
    },
    tableHeaderLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#64748b',
    },
    dayColHeader: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dayInitialText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#64748b',
    },
    dayNumText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#94a3b8',
        marginTop: 1,
    },

    // Data rows
    tableDataRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#f1f5f9',
    },
    taskColData: {
        flex: 2.4,
        paddingRight: 6,
    },
    taskRowTitle: {
        fontSize: 11,
        fontWeight: '600',
        color: '#1e293b',
        lineHeight: 14,
    },
    categoryRowTitle: {
        fontSize: 11,
        fontWeight: '600',
        color: '#475569',
    },
    dayColData: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cellHourText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#0f172a',
    },

    tableDivider: {
        height: 1,
        backgroundColor: '#e2e8f0',
        marginVertical: 4,
    },

    // Summary totals rows
    totalDataRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 7,
    },
    totalRowLabel: {
        fontSize: 12,
        fontWeight: '800',
        color: '#09090b',
    },
    loggedTotalText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#09090b',
    },
    overAttendedCapsule: {
        backgroundColor: '#fee2e2',
        paddingHorizontal: 5,
        paddingVertical: 2,
        borderRadius: 5,
    },
    overAttendedText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#dc2626',
    },

    attendedDataRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 4,
    },
    attendedRowLabel: {
        fontSize: 11,
        fontWeight: '500',
        color: '#64748b',
    },
    attendedTotalText: {
        fontSize: 11,
        fontWeight: '500',
        color: '#64748b',
    },

    // 5. Warning container
    warningContainer: {
        backgroundColor: '#fff7ed',
        borderWidth: 1,
        borderColor: '#fed7aa',
        borderRadius: 10,
        paddingVertical: 9,
        paddingHorizontal: 12,
        marginBottom: 16,
    },
    warningText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: '#c2410c',
        lineHeight: 16,
    },

    // 6. Bottom Floating Button
    bottomBarContainer: {
        position: 'absolute',
        bottom: 20,
        right: 20,
    },
    logTimeFab: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#0284c7',
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 24,
        shadowColor: '#0284c7',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    logTimeFabText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#ffffff',
    },

    // 7. Modal Styles
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: '#ffffff',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 20,
        paddingTop: 18,
        paddingBottom: Platform.OS === 'ios' ? 40 : 24,
        maxHeight: '88%',
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#09090b',
    },
    modalCloseBtn: {
        padding: 4,
    },
    inputLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b',
        letterSpacing: 0.5,
        marginBottom: 6,
    },
    categoryToggleRow: {
        flexDirection: 'row',
        gap: 8,
    },
    categoryChip: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f1f5f9',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    categoryChipActive: {
        backgroundColor: '#0f172a',
        borderColor: '#0f172a',
    },
    categoryChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
    },
    categoryChipTextActive: {
        color: '#ffffff',
    },

    // Task list options
    taskList: {
        gap: 6,
    },
    taskOptionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 9,
        paddingHorizontal: 12,
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    taskOptionCardActive: {
        backgroundColor: '#f0f9ff',
        borderColor: '#0284c7',
    },
    taskOptionLeft: {
        flex: 1,
        marginRight: 8,
    },
    taskOptionCode: {
        fontSize: 11,
        fontWeight: '800',
        color: '#64748b',
    },
    taskOptionCodeActive: {
        color: '#0284c7',
    },
    taskOptionTitle: {
        fontSize: 12,
        fontWeight: '600',
        color: '#0f172a',
        marginTop: 1,
    },
    statusBadgeSmall: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    statusBadgeSmallText: {
        fontSize: 10,
        fontWeight: '700',
    },

    // Day pills
    dayPillsRow: {
        flexDirection: 'row',
        gap: 6,
    },
    dayPill: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
        backgroundColor: '#f8fafc',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    dayPillActive: {
        backgroundColor: '#0284c7',
        borderColor: '#0284c7',
    },
    dayPillDay: {
        fontSize: 10,
        fontWeight: '700',
        color: '#64748b',
    },
    dayPillNum: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0f172a',
        marginTop: 2,
    },
    dayPillTextActive: {
        color: '#ffffff',
    },

    // Hours
    hoursRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    hoursInput: {
        width: 100,
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 15,
        fontWeight: '700',
        color: '#09090b',
    },
    hoursSuffix: {
        fontSize: 13,
        fontWeight: '600',
        color: '#64748b',
    },
    quickHoursRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 8,
    },
    quickHourChip: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        backgroundColor: '#f1f5f9',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    quickHourText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#334155',
    },

    // Notes
    notesInput: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 13,
        color: '#09090b',
        minHeight: 50,
        textAlignVertical: 'top',
    },

    // Submit
    submitBtn: {
        backgroundColor: '#09090b',
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 20,
    },
    submitBtnText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#ffffff',
    },
    todayHintText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0284c7',
    },
    dayPillToday: {
        borderColor: '#38bdf8',
        backgroundColor: '#f0f9ff',
    },
    dayPillDayToday: {
        color: '#0284c7',
        fontWeight: '700',
    },
    dayPillNumToday: {
        color: '#0284c7',
        fontWeight: '800',
    },
    todayTinyBadge: {
        fontSize: 8,
        fontWeight: '800',
        color: '#0284c7',
        marginTop: 1,
    },
    noTasksBox: {
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        padding: 14,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginTop: 6,
    },
    noTasksIcon: {
        fontSize: 22,
        marginBottom: 4,
    },
    noTasksTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
        marginBottom: 2,
    },
    noTasksDesc: {
        fontSize: 11,
        color: '#64748b',
        textAlign: 'center',
        lineHeight: 16,
    },
    taskProjectTag: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    taskProjectTagText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#475569',
    },
    emptyTaskRowsBox: {
        paddingVertical: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyTaskRowsText: {
        fontSize: 12,
        color: '#94a3b8',
        fontStyle: 'italic',
    },
});

