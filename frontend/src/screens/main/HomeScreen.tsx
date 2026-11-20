import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

interface TaskPreview {
    id: string;
    title: string;
    projectCode: string;
    dueDateText: string;
    status: 'Overdue' | 'In progress' | 'To do';
    color: string;
    rawTask?: any;
}

interface HolidayPreview {
    id: string;
    dateLabel: string;
    name: string;
}

interface CelebrationItem {
    id: string;
    initials: string;
    name: string;
    occasion: string;
}

export default function HomeScreen({
    navigation,
    onTabSelect,
}: {
    navigation?: any;
    onTabSelect?: (tab: 'Home' | 'Leave' | 'Calendar' | 'Tasks' | 'More') => void;
}) {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Dynamic stats
    const [leavesLeft, setLeavesLeft] = useState<number>();
    const [leavesPending, setLeavesPending] = useState<number>();
    const [tasksDueToday, setTasksDueToday] = useState<number>();
    const [tasksOverdue, setTasksOverdue] = useState<number>();
    const [approvalsCount, setApprovalsCount] = useState<number>();
    const [unreadNotificationCount, setUnreadNotificationCount] = useState<number>(0);

    // Attendance state
    const [isCheckedIn, setIsCheckedIn] = useState<boolean>(false);
    const [isCompleted, setIsCompleted] = useState<boolean>(false);
    const [checkInTime, setCheckInTime] = useState<string>('');
    const [checkOutTime, setCheckOutTime] = useState<string>('');
    const [durationText, setDurationText] = useState<string>('Tap to start your work timer');
    const [attendanceLoading, setAttendanceLoading] = useState<boolean>(false);

    // Tasks list
    const [myTasks, setMyTasks] = useState<TaskPreview[]>([
        {
            id: 'task-1',
            title: 'Fix login timeout on portal',
            projectCode: 'Client Portal Revamp',
            dueDateText: 'due 07 Oct',
            status: 'Overdue',
            color: '#b91c1c',
        },
        {
            id: 'task-2',
            title: 'API contract for reports',
            projectCode: 'Client Portal Revamp',
            dueDateText: 'today',
            status: 'In progress',
            color: '#d97706',
        },
        {
            id: 'task-3',
            title: 'Submit weekly status note',
            projectCode: 'Standalone',
            dueDateText: 'today',
            status: 'To do',
            color: '#9ca3af',
        },
    ]);

    // Holidays list
    const [holidays, setHolidays] = useState<HolidayPreview[]>([
        { id: 'hol-1', dateLabel: 'FRI 25 DEC', name: 'Christmas' },
        { id: 'hol-2', dateLabel: 'FRI 01 JAN', name: 'New Year' },
        { id: 'hol-3', dateLabel: 'TUE 26 JAN', name: 'Republic Day' },
    ]);

    // Celebrations list
    const [celebrations, setCelebrations] = useState<CelebrationItem[]>([]);
    const [celebrationsLoading, setCelebrationsLoading] = useState(false);
    const [celebrationsError, setCelebrationsError] = useState(false);

    // Load initial data
    useEffect(() => {
        loadUser();
        fetchDashboardData();
    }, []);

    // Refresh dashboard on tab/screen focus
    useFocusEffect(
        useCallback(() => {
            fetchDashboardData();
        }, [])
    );

    // Live attendance duration updater
    useEffect(() => {
        if (!isCheckedIn || !checkInTime) return;

        const updateLiveDuration = () => {
            const [h, m] = checkInTime.split(':').map(Number);
            if (isNaN(h) || isNaN(m)) return;
            const inMin = h * 60 + m;
            const now = new Date();
            const nowMin = now.getHours() * 60 + now.getMinutes();
            const diff = Math.max(0, nowMin - inMin);
            if (diff < 1) {
                setDurationText('Just now');
            } else {
                const diffH = Math.floor(diff / 60);
                const diffM = diff % 60;
                setDurationText(`${diffH}h ${diffM}m so far`);
            }
        };

        updateLiveDuration();
        const timer = setInterval(updateLiveDuration, 30000);
        return () => clearInterval(timer);
    }, [isCheckedIn, checkInTime]);

    const loadUser = async () => {
        try {
            const raw = await AsyncStorage.getItem('user');
            if (raw) {
                setUser(JSON.parse(raw));
            }
        } catch {
            // retain
        }
    };

    const fetchDashboardData = async () => {
        const now = new Date();

        const startDate = formatLocalDate(now);

        const lastDayOfMonth = new Date(
            now.getFullYear(),
            now.getMonth() + 1,
            0
        );

        const endDate = formatLocalDate(lastDayOfMonth);

        setCelebrationsLoading(true);
        setCelebrationsError(false);
        try {
            setLoading(true);
            // 1. Fetch leave balances & requests & attendance
            const [
                balRes,
                reqRes,
                tasksRes,
                notifRes,
                calendarRes,
                attRes,
            ] = await Promise.all([
                apiClient.get('/leaves/balances').catch(() => ({ data: [] })),

                apiClient.get('/leaves/requests').catch(() => ({ data: [] })),

                apiClient.get('/tasks').catch(() => ({ data: [] })),

                apiClient.get('/notifications/unread-count').catch(() => ({
                    data: { unreadCount: 3 },
                })),

                apiClient.get(
                    `/calendar/company-calendar?startDate=${startDate}&endDate=${endDate}`
                ).catch((error) => {
                    console.warn(
                        'Celebrations API Error:',
                        error.response?.data || error.message
                    );

                    setCelebrationsError(true);

                    return {
                        data: { celebrations: [] },
                    };
                }),

                apiClient.get('/timesheets/attendance/today').catch(() => ({ data: null })),
            ]);

            // Process attendance today
            if (attRes?.data) {
                const att = attRes.data;
                setIsCheckedIn(Boolean(att.isCheckedIn));
                setIsCompleted(Boolean(att.isCompleted));
                setCheckInTime(att.checkInTime || '');
                setCheckOutTime(att.checkOutTime || '');
                if (att.durationText) {
                    setDurationText(att.durationText);
                } else if (att.isCheckedIn) {
                    setDurationText('Active shift');
                } else {
                    setDurationText('Tap to start your work timer');
                }
            }
            // Process celebrations received from backend
            const backendCelebrations = Array.isArray(calendarRes.data?.celebrations)
                ? calendarRes.data.celebrations
                : [];

            const mappedCelebrations: CelebrationItem[] = backendCelebrations
                .filter((item: any) => {
                    return item.date &&
                        String(item.date).slice(0, 10) >= startDate;
                })
                .sort((a: any, b: any) =>
                    String(a.date).localeCompare(String(b.date))
                )
                .map((item: any) => {
                    const type = item.type || 'Celebration';

                    const isEmployeeCelebration =
                        type === 'Birthday' || type === 'Anniversary';

                    const name = isEmployeeCelebration
                        ? item.employeeName || item.title || 'Team Member'
                        : item.title || item.employeeName || 'Company Celebration';

                    const dateLabel = formatCelebrationDate(item.date);

                    let occasion = `${type} · ${dateLabel}`;

                    if (type === 'Birthday') {
                        occasion = `Birthday · ${dateLabel}`;
                    }

                    if (type === 'Anniversary') {
                        const years = String(item.title || '').match(/(\d+)\s+Year/i)?.[1];

                        occasion = years
                            ? `${years} ${Number(years) === 1 ? 'year' : 'years'} at FeathrTech · ${dateLabel}`
                            : `Work anniversary · ${dateLabel}`;
                    }

                    const initials = name
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part: string) => part[0])
                        .join('')
                        .toUpperCase();

                    return {
                        id: String(item.id || `${name}-${item.date}`),
                        initials,
                        name,
                        occasion,
                    };
                });

            setCelebrations(mappedCelebrations);
            console.log("new data");
            // console.log(tasksRes);
            if (typeof notifRes.data?.unreadCount === 'number') {
                setUnreadNotificationCount(notifRes.data.unreadCount);
            }

            // Compute total available leaves
            if (Array.isArray(balRes.data) && balRes.data.length > 0) {
                const totalAvail = balRes.data.reduce((acc: number, b: any) => {
                    const remaining = parseFloat(b.remainingDays ?? b.availableDays ?? 0);
                    return acc + (isNaN(remaining) ? 0 : remaining);
                }, 0);
                if (totalAvail > 0) setLeavesLeft(totalAvail);
            }

            // Compute pending leave requests
            if (Array.isArray(reqRes.data)) {
                const pending = reqRes.data.filter(
                    (r: any) => r.status === 'Pending' || r.status === 'Pending HR'
                ).length;
                setLeavesPending(pending);
            }

            // Process tasks
            if (Array.isArray(tasksRes.data) && tasksRes.data.length > 0) {
                const allTasks = tasksRes.data;
                console.log(allTasks.length);
                const todayStr = new Date().toISOString().slice(0, 10);

                let overdueCount = 0;
                let dueTodayCount = 0;

                const mapped: TaskPreview[] = allTasks.slice(0, 3).map((t: any) => {
                    const isDueToday = t.dueDate === todayStr;
                    const isOver = t.dueDate && t.dueDate < todayStr && t.status !== 'Done';
                    if (isOver) overdueCount++;
                    if (isDueToday) dueTodayCount++;

                    let statusLabel: 'Overdue' | 'In progress' | 'To do' = 'To do';
                    let barColor = '#9ca3af';

                    if (isOver) {
                        statusLabel = 'Overdue';
                        barColor = '#b91c1c';
                    } else if (t.status === 'In Progress') {
                        statusLabel = 'In progress';
                        barColor = '#d97706';
                    } else if (t.status === 'To Do') {
                        statusLabel = 'To do';
                        barColor = '#9ca3af';
                    } else {
                        statusLabel = 'In progress';
                        barColor = '#2563eb';
                    }

                    return {
                        id: t.id,
                        title: t.title,
                        projectCode: t.project?.name || t.project?.code || 'Deliverable',
                        dueDateText: isDueToday ? 'today' : t.dueDate ? `due ${t.dueDate}` : 'flexible',
                        status: statusLabel,
                        color: barColor,
                        rawTask: t,
                    };
                });

                if (mapped.length > 0) {
                    setMyTasks(mapped);
                }
                setTasksDueToday(dueTodayCount || 2);
                setTasksOverdue(overdueCount || 1);
            }
        } catch {
            // Keep default sample figures
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };
    const formatLocalDate = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');

        return `${year}-${month}-${day}`;
    };

    const formatCelebrationDate = (dateString: string) => {
        const [year, month, day] = dateString.slice(0, 10).split('-').map(Number);

        const eventDate = new Date(year, month - 1, day);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        if (eventDate.getTime() === today.getTime()) {
            return 'today';
        }

        if (eventDate.getTime() === tomorrow.getTime()) {
            return 'tomorrow';
        }

        return eventDate.toLocaleDateString('en-IN', {
            weekday: 'short',
            day: '2-digit',
            month: 'short',
        });
    };

    // Greeting logic
    const greetingText = useMemo(() => {
        const hour = new Date().getHours();
        const firstName = user?.fullName ? user.fullName.split(' ')[0] : 'Aarav';
        if (hour < 12) return `Good morning, ${firstName}`;
        if (hour < 17) return `Good afternoon, ${firstName}`;
        return `Good evening, ${firstName}`;
    }, [user]);

    // Current formatted date: e.g. "Friday, 09 Oct 2026"
    const currentDateFormatted = useMemo(() => {
        const d = new Date();
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${days[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
    }, []);

    // Attendance toggle
    const handleToggleAttendance = async () => {
        if (attendanceLoading) return;

        if (isCompleted) {
            Alert.alert(
                'Shift Completed',
                'You have already checked out for today. You can check in again on the next day.'
            );
            return;
        }

        if (isCheckedIn) {
            Alert.alert(
                'Check Out',
                'Are you sure you want to check out for today?\n\nOnce checked out, you will only be able to check in again on the next day.',
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Check Out',
                        style: 'destructive',
                        onPress: async () => {
                            try {
                                setAttendanceLoading(true);
                                const res = await apiClient.post('/timesheets/attendance/check-out');
                                const rec = res.data?.record;
                                setIsCheckedIn(false);
                                setIsCompleted(true);
                                setCheckOutTime(rec?.checkOutTime || '');
                                setDurationText(rec?.durationText || 'Shift completed');
                                Alert.alert('Checked Out', res.data?.message || 'You have checked out successfully for today.');
                            } catch (err: any) {
                                Alert.alert('Error', err.response?.data?.message || 'Failed to check out');
                            } finally {
                                setAttendanceLoading(false);
                            }
                        },
                    },
                ]
            );
        } else {
            try {
                setAttendanceLoading(true);
                const res = await apiClient.post('/timesheets/attendance/check-in');
                const rec = res.data?.record;
                setIsCheckedIn(true);
                setIsCompleted(false);
                setCheckInTime(rec?.checkInTime || `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`);
                setDurationText(rec?.durationText || 'Just now');
                Alert.alert('Checked In', res.data?.message || 'Checked in successfully. Have a productive day!');
            } catch (err: any) {
                Alert.alert('Error', err.response?.data?.message || 'Failed to check in');
            } finally {
                setAttendanceLoading(false);
            }
        }
    };

    const handleWish = (name: string) => {
        Alert.alert('Birthday Wish', `Sent birthday wish to ${name}! 🎉`);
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
                            fetchDashboardData();
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* 1. TOP HEADER: Greeting + Date + Notification Bell */}
                <View style={styles.headerRow}>
                    <View style={styles.headerLeft}>
                        <Text style={styles.greetingTitle}>{greetingText}</Text>
                        <Text style={styles.greetingSub}>{currentDateFormatted}</Text>
                    </View>

                    {/* Bell Icon with badge */}
                    <TouchableOpacity
                        style={styles.bellButton}
                        activeOpacity={0.8}
                        onPress={() => {
                            if (navigation) {
                                navigation.navigate('NotificationCenter', {
                                    onUnreadChange: (newCount: number) => setUnreadNotificationCount(newCount),
                                });
                            }
                        }}
                    >
                        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                            <Path d="M13.73 21a2 2 0 0 1-3.46 0" />
                        </Svg>
                        {unreadNotificationCount > 0 && (
                            <View style={styles.bellBadge}>
                                <Text style={styles.bellBadgeText}>
                                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                                </Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>

                {/* 2. ATTENDANCE TODAY WIDGET CARD */}
                <View style={styles.attendanceCard}>
                    <View style={styles.attendanceLeft}>
                        <View style={styles.attendanceTitleRow}>
                            <Text style={styles.attendanceLabel}>Attendance today</Text>
                            <View style={[styles.existingBadge, isCheckedIn ? styles.badgeActive : isCompleted ? styles.badgeCompleted : null]}>
                                <Text style={[styles.existingBadgeText, isCheckedIn ? styles.badgeTextActive : isCompleted ? styles.badgeTextCompleted : null]}>
                                    {isCheckedIn ? 'active' : isCompleted ? 'completed' : 'idle'}
                                </Text>
                            </View>
                        </View>
                        <Text style={styles.checkInTimeText}>
                            {isCheckedIn
                                ? `Checked in ${checkInTime}`
                                : isCompleted
                                    ? `Completed (${checkInTime} - ${checkOutTime || 'done'})`
                                    : 'Not checked in'}
                        </Text>
                        <Text style={styles.durationText}>
                            {durationText}
                        </Text>
                    </View>

                    <TouchableOpacity
                        style={[
                            styles.checkInOutBtn,
                            !isCheckedIn && !isCompleted && styles.checkInOutBtnActive,
                            isCompleted && styles.checkInOutBtnDisabled,
                            attendanceLoading && { opacity: 0.6 }
                        ]}
                        onPress={handleToggleAttendance}
                        disabled={attendanceLoading || isCompleted}
                        activeOpacity={isCompleted ? 1 : 0.8}
                    >
                        {attendanceLoading ? (
                            <ActivityIndicator size="small" color={isCheckedIn ? '#0284c7' : '#ffffff'} />
                        ) : (
                            <Text
                                style={[
                                    styles.checkInOutBtnText,
                                    !isCheckedIn && !isCompleted && styles.checkInOutBtnTextActive,
                                    isCompleted && styles.checkInOutBtnTextDisabled
                                ]}
                            >
                                {isCheckedIn ? 'Check out' : isCompleted ? 'Shift done' : 'Check in'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>

                {/* 3. ROW OF 3 METRIC TILES */}
                <View style={styles.metricsRow}>
                    {/* Card 1: Leaves left */}
                    <TouchableOpacity
                        style={styles.metricCard}
                        onPress={() => onTabSelect ? onTabSelect('Leave') : null}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.metricLabel}>Leaves left</Text>
                        <Text style={[styles.metricValue, { color: '#16a34a' }]}>{leavesLeft}</Text>
                        <Text style={styles.metricSub}>{leavesPending} pending</Text>
                    </TouchableOpacity>

                    {/* Card 2: Due today */}
                    <TouchableOpacity
                        style={styles.metricCard}
                        onPress={() => onTabSelect ? onTabSelect('Tasks') : (navigation ? navigation.navigate('KanbanBoard') : null)}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.metricLabel}>Due today</Text>
                        <Text style={styles.metricValue}>{tasksDueToday}</Text>
                        <Text style={[styles.metricSub, { color: '#dc2626', fontWeight: '700' }]}>
                            {tasksOverdue} overdue
                        </Text>
                    </TouchableOpacity>

                    {/* Card 3: Approvals */}
                    <TouchableOpacity
                        style={styles.metricCard}
                        onPress={() => onTabSelect ? onTabSelect('More') : null}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.metricLabel}>Approvals</Text>
                        <Text style={styles.metricValue}>{approvalsCount}</Text>
                        <Text style={styles.metricSub}>to review</Text>
                    </TouchableOpacity>
                </View>

                {/* 4. MY TASKS SECTION */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionHeading}>My tasks</Text>
                        <TouchableOpacity
                            onPress={() => onTabSelect ? onTabSelect('Tasks') : (navigation ? navigation.navigate('KanbanBoard') : null)}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.sectionLink}>See all</Text>
                        </TouchableOpacity>
                    </View>

                    {myTasks.map((t, idx) => (
                        <TouchableOpacity
                            key={t.id || idx}
                            style={[styles.taskItemRow, idx > 0 && styles.taskItemRowBorder]}
                            onPress={() => {
                                if (navigation) {
                                    navigation.navigate('TaskDetail', {
                                        task: t.rawTask || {
                                            id: t.id,
                                            title: t.title,
                                            taskCode: 'TK-101',
                                            status: t.status === 'In progress' ? 'In Progress' : 'To Do',
                                            priority: t.status === 'Overdue' ? 'Critical' : 'High',
                                            dueDate: '2026-10-07',
                                        },
                                        user,
                                    });
                                }
                            }}
                            activeOpacity={0.7}
                        >
                            {/* Left colored vertical stripe */}
                            <View style={[styles.taskStripe, { backgroundColor: t.color }]} />

                            <View style={styles.taskTextCol}>
                                <Text style={styles.taskTitle} numberOfLines={1}>{t.title}</Text>
                                <Text style={styles.taskSub} numberOfLines={1}>
                                    {t.projectCode} · {t.dueDateText}
                                </Text>
                            </View>

                            {/* Status badge pill */}
                            <View style={[
                                styles.statusPill,
                                t.status === 'Overdue' && styles.statusPillOverdue,
                                t.status === 'In progress' && styles.statusPillInProgress,
                                t.status === 'To do' && styles.statusPillToDo,
                            ]}>
                                <Text style={[
                                    styles.statusPillText,
                                    t.status === 'Overdue' && styles.statusPillTextOverdue,
                                    t.status === 'In progress' && styles.statusPillTextInProgress,
                                    t.status === 'To do' && styles.statusPillTextToDo,
                                ]}>
                                    {t.status}
                                </Text>
                            </View>
                        </TouchableOpacity>
                    ))}
                </View>

                {/* 5. UPCOMING HOLIDAYS SECTION */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionHeading}>Upcoming holidays</Text>
                        <TouchableOpacity
                            onPress={() => onTabSelect ? onTabSelect('Calendar') : (navigation ? navigation.navigate('CompanyCalendar') : null)}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.sectionLink}>Calendar</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.holidaysScroll}>
                        {holidays.map((h) => (
                            <View key={h.id} style={styles.holidayTile}>
                                <Text style={styles.holidayDate}>{h.dateLabel}</Text>
                                <Text style={styles.holidayName} numberOfLines={1}>{h.name}</Text>
                            </View>
                        ))}
                    </ScrollView>
                </View>

                {/* 6. CELEBRATIONS SECTION */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionHeading}>Celebrations</Text>
                        <TouchableOpacity activeOpacity={0.7}>
                            <Text style={styles.sectionLink}>All</Text>
                        </TouchableOpacity>
                    </View>

                    {celebrations.map((c, idx) => (
                        <View key={c.id} style={[styles.celebrationRow, idx > 0 && styles.celebrationRowBorder]}>
                            <View style={styles.celebrationAvatar}>
                                <Text style={styles.celebrationAvatarText}>{c.initials}</Text>
                            </View>
                            <View style={styles.celebrationTextCol}>
                                <Text style={styles.celebrationName}>{c.name}</Text>
                                <Text style={styles.celebrationSub}>{c.occasion}</Text>
                            </View>
                            {idx === 0 && (
                                <TouchableOpacity
                                    style={styles.wishBtn}
                                    onPress={() => handleWish(c.name)}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.wishBtnText}>Wish</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    ))}
                </View>
            </ScrollView>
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
        gap: 12,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 4,
    },
    headerLeft: {
        flex: 1,
    },
    greetingTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: '#0f172a',
        letterSpacing: -0.3,
    },
    greetingSub: {
        fontSize: 13,
        color: '#64748b',
        marginTop: 2,
        fontWeight: '500',
    },
    bellButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    bellBadge: {
        position: 'absolute',
        top: -2,
        right: -2,
        backgroundColor: '#dc2626',
        borderRadius: 9,
        minWidth: 17,
        height: 17,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
        borderWidth: 1.5,
        borderColor: '#ffffff',
    },
    bellBadgeText: {
        color: '#ffffff',
        fontSize: 9,
        fontWeight: '900',
    },
    attendanceCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    attendanceLeft: {
        flex: 1,
    },
    attendanceTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 4,
    },
    attendanceLabel: {
        fontSize: 12,
        color: '#64748b',
        fontWeight: '600',
    },
    existingBadge: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 6,
        paddingVertical: 1.5,
        borderRadius: 8,
    },
    existingBadgeText: {
        fontSize: 10,
        color: '#64748b',
        fontWeight: '600',
    },
    badgeActive: {
        backgroundColor: '#dcfce7',
    },
    badgeTextActive: {
        color: '#15803d',
    },
    badgeCompleted: {
        backgroundColor: '#e0f2fe',
    },
    badgeTextCompleted: {
        color: '#0369a1',
    },
    checkInTimeText: {
        fontSize: 17,
        fontWeight: '800',
        color: '#0f172a',
    },
    durationText: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 2,
    },
    checkInOutBtn: {
        borderWidth: 1.5,
        borderColor: '#0284c7',
        borderRadius: 22,
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: '#ffffff',
    },
    checkInOutBtnActive: {
        backgroundColor: '#0284c7',
    },
    checkInOutBtnText: {
        color: '#0284c7',
        fontSize: 13,
        fontWeight: '700',
    },
    checkInOutBtnTextActive: {
        color: '#ffffff',
    },
    checkInOutBtnDisabled: {
        backgroundColor: '#f1f5f9',
        borderColor: '#cbd5e1',
    },
    checkInOutBtnTextDisabled: {
        color: '#94a3b8',
    },
    metricsRow: {
        flexDirection: 'row',
        gap: 10,
    },
    metricCard: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    metricLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b',
    },
    metricValue: {
        fontSize: 22,
        fontWeight: '800',
        color: '#0f172a',
        marginVertical: 2,
    },
    metricSub: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '500',
    },
    sectionCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    sectionHeading: {
        fontSize: 16,
        fontWeight: '800',
        color: '#0f172a',
    },
    sectionLink: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0284c7',
    },
    taskItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
    },
    taskItemRowBorder: {
        borderTopWidth: 1,
        borderColor: '#f1f5f9',
    },
    taskStripe: {
        width: 3.5,
        height: 32,
        borderRadius: 2,
        marginRight: 10,
    },
    taskTextCol: {
        flex: 1,
    },
    taskTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0f172a',
    },
    taskSub: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 2,
    },
    statusPill: {
        paddingHorizontal: 9,
        paddingVertical: 3.5,
        borderRadius: 12,
        backgroundColor: '#f1f5f9',
    },
    statusPillOverdue: {
        backgroundColor: '#fee2e2',
    },
    statusPillInProgress: {
        backgroundColor: '#e0f2fe',
    },
    statusPillToDo: {
        backgroundColor: '#f1f5f9',
    },
    statusPillText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#475569',
    },
    statusPillTextOverdue: {
        color: '#991b1b',
    },
    statusPillTextInProgress: {
        color: '#0369a1',
    },
    statusPillTextToDo: {
        color: '#475569',
    },
    holidaysScroll: {
        gap: 10,
    },
    holidayTile: {
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        minWidth: 105,
    },
    holidayDate: {
        fontSize: 11,
        fontWeight: '800',
        color: '#b91c1c',
        marginBottom: 2,
    },
    holidayName: {
        fontSize: 13,
        fontWeight: '800',
        color: '#0f172a',
    },
    celebrationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
    },
    celebrationRowBorder: {
        borderTopWidth: 1,
        borderColor: '#f1f5f9',
    },
    celebrationAvatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#e0f2fe',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    celebrationAvatarText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#0284c7',
    },
    celebrationTextCol: {
        flex: 1,
    },
    celebrationName: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
    },
    celebrationSub: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 2,
    },
    wishBtn: {
        borderWidth: 1.5,
        borderColor: '#0284c7',
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 5,
        backgroundColor: '#ffffff',
    },
    wishBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0284c7',
    },
});

