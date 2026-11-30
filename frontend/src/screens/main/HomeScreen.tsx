import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
    KeyboardAvoidingView,
    Platform,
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

        // Fetch upcoming celebrations across next 90 days
        const upcomingWindow = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
        const endDate = formatLocalDate(upcomingWindow);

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
                inboxRes,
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

                apiClient.get('/attendance/today').catch(() => ({ data: null })),

                apiClient.get('/leaves/manager/inbox').catch(() => ({ data: [] })),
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

            // Enforce min(1) max(3) upcoming celebrations
            let finalCelebrations = mappedCelebrations.slice(0, 3);
            if (finalCelebrations.length === 0) {
                finalCelebrations = [
                    {
                        id: 'celeb-default-1',
                        initials: 'FT',
                        name: 'FeathrTech Foundation & Annual Meet',
                        occasion: 'Upcoming Milestone · Coming Soon',
                    },
                ];
            }

            setCelebrations(finalCelebrations);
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

            // Compute pending approvals for this manager/approver
            if (Array.isArray(inboxRes?.data)) {
                setApprovalsCount(inboxRes.data.length);
            }

            // Process tasks
            if (Array.isArray(tasksRes.data) && tasksRes.data.length > 0) {
                const allTasks = tasksRes.data;
                console.log(allTasks.length);
                const todayStr = new Date().toISOString().slice(0, 10);

                let overdueCount = 0;
                let dueTodayCount = 0;
                let isDueToday = false; let isOver = 0;
                allTasks.map((t: any) => {
                    isDueToday = t.dueDate === todayStr;
                    isOver = t.dueDate && t.dueDate < todayStr && t.status !== 'Done';
                    if (isOver) overdueCount++;
                    if (isDueToday) dueTodayCount++;
                })
                const mapped: TaskPreview[] = allTasks.slice(0, 3).map((t: any) => {

                    isDueToday = t.dueDate === todayStr;
                    isOver = t.dueDate && t.dueDate < todayStr && t.status !== 'Done';
                    // if (isOver) overdueCount++;
                    // if (isDueToday) dueTodayCount++;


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
                setTasksDueToday(dueTodayCount || 0);
                setTasksOverdue(overdueCount || 0);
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
    const handleToggleAttendance = () => {
        if (attendanceLoading) return;

        if (isCompleted) {
            Alert.alert(
                'Shift Completed',
                'You have already checked out for today. You can check in again on the next day.'
            );
            return;
        }

        navigation.navigate('AttendanceCheckIn', {
            mode: isCheckedIn ? 'checkout' : 'checkin',
            onSuccess: fetchDashboardData,
        });
    };

    const handleWish = (name: string) => {
        Alert.alert('Birthday Wish', `Sent birthday wish to ${name}! 🎉`);
    };

    return (
        <SafeAreaView className="flex-1 bg-slate-50">
            <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
                <ScrollView
                    className="flex-1"
                    contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32, gap: 12 }}
                    keyboardShouldPersistTaps="handled"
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
                    <View className="flex-row justify-between items-center py-1">
                        <View className="flex-1">
                            <Text className="text-xl font-extrabold text-slate-900 tracking-tight">{greetingText}</Text>
                            <Text className="text-[13px] text-slate-500 mt-0.5 font-medium">{currentDateFormatted}</Text>
                        </View>

                        {/* Bell Icon with badge */}
                        <TouchableOpacity
                            className="w-10 h-10 rounded-full bg-white border border-slate-200 items-center justify-center relative"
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
                                <View className="absolute -top-0.5 -right-0.5 bg-red-600 rounded-lg min-w-[17px] h-[17px] items-center justify-center px-1 border-[1.5px] border-white">
                                    <Text className="text-white text-[9px] font-black">
                                        {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                                    </Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    </View>

                    {/* 2. ATTENDANCE TODAY WIDGET CARD */}
                    <TouchableOpacity
                        className="bg-white rounded-2xl p-4 border border-slate-200 flex-row justify-between items-center"
                        activeOpacity={0.9}
                        onPress={() => navigation.navigate('AttendanceDetail')}
                    >
                        <View className="flex-1">
                            <View className="flex-row items-center gap-1.5 mb-1">
                                <Text className="text-xs text-slate-500 font-semibold">Attendance today</Text>
                                <View className={`rounded-lg px-1.5 py-0.5 ${isCheckedIn ? "bg-green-100" : isCompleted ? "bg-sky-100" : "bg-slate-100"}`}>
                                    <Text className={`text-[10px] font-semibold ${isCheckedIn ? "text-green-700" : isCompleted ? "text-sky-700" : "text-slate-500"}`}>
                                        {isCheckedIn ? 'active' : isCompleted ? 'completed' : 'idle'}
                                    </Text>
                                </View>
                                <Text className="text-[11px] text-sky-600 font-bold ml-1">Details ›</Text>
                            </View>
                            <Text className="text-[17px] font-extrabold text-slate-900">
                                {isCheckedIn
                                    ? `Checked in `
                                    : isCompleted
                                        ? `Completed (${checkInTime} - ${checkOutTime || 'done'})`
                                        : 'Not checked in'}
                            </Text>
                            <Text className="text-xs text-slate-500 mt-0.5">
                                {durationText}
                            </Text>
                        </View>

                        <TouchableOpacity
                            className={`border-[1.5px] rounded-full px-4 py-2 ${!isCheckedIn && !isCompleted ? "border-sky-600 bg-sky-600" : isCompleted ? "border-slate-300 bg-slate-100" : "border-sky-600 bg-white"}`} style={attendanceLoading ? { opacity: 0.6 } : undefined}
                            onPress={handleToggleAttendance}
                            disabled={attendanceLoading || isCompleted}
                            activeOpacity={isCompleted ? 1 : 0.8}
                        >
                            {attendanceLoading ? (
                                <ActivityIndicator size="small" color={isCheckedIn ? '#0284c7' : '#ffffff'} />
                            ) : (
                                <Text
                                    className={`text-[13px] font-bold ${!isCheckedIn && !isCompleted ? "text-white" : isCompleted ? "text-slate-400" : "text-sky-600"}`}
                                >
                                    {isCheckedIn ? 'Check out' : isCompleted ? 'Shift done' : 'Check in'}
                                </Text>
                            )}
                        </TouchableOpacity>
                    </TouchableOpacity>

                    {/* 3. ROW OF 3 METRIC TILES */}
                    <View className="flex-row gap-2.5">
                        {/* Card 1: Leaves left */}
                        <TouchableOpacity
                            className="flex-1 bg-white rounded-2xl p-3 border border-slate-200"
                            onPress={() => onTabSelect ? onTabSelect('Leave') : null}
                            activeOpacity={0.8}
                        >
                            <Text className="text-xs font-semibold text-slate-500">Leaves left</Text>
                            <Text className="text-[22px] font-extrabold my-0.5 text-green-600">{leavesLeft}</Text>
                            <Text className="text-[11px] text-slate-500 font-medium">{leavesPending} pending</Text>
                        </TouchableOpacity>

                        {/* Card 2: Due today */}
                        <TouchableOpacity
                            className="flex-1 bg-white rounded-2xl p-3 border border-slate-200"
                            onPress={() => onTabSelect ? onTabSelect('Tasks') : (navigation ? navigation.navigate('KanbanBoard') : null)}
                            activeOpacity={0.8}
                        >
                            <Text className="text-xs font-semibold text-slate-500">Due today</Text>
                            <Text className="text-[22px] font-extrabold text-slate-900 my-0.5">{tasksDueToday}</Text>
                            <Text className="text-[11px] font-bold text-red-600">
                                {tasksOverdue} overdue
                            </Text>
                        </TouchableOpacity>

                        {/* Card 3: Approvals */}
                        <TouchableOpacity
                            className="flex-1 bg-white rounded-2xl p-3 border border-slate-200"
                            onPress={() => navigation ? navigation.navigate('ManagerDashboard') : (onTabSelect ? onTabSelect('Leave') : null)}
                            activeOpacity={0.8}
                        >
                            <Text className="text-xs font-semibold text-slate-500">Approvals</Text>
                            <Text className="text-[22px] font-extrabold text-slate-900 my-0.5">{approvalsCount ?? 0}</Text>
                            <Text className="text-[11px] text-slate-500 font-medium">to review</Text>
                        </TouchableOpacity>
                    </View>

                    {/* 4. MY TASKS SECTION */}
                    <View className="bg-white rounded-2xl p-4 border border-slate-200">
                        <View className="flex-row justify-between items-center mb-3">
                            <Text className="text-base font-extrabold text-slate-900">My tasks</Text>
                            <TouchableOpacity
                                onPress={() => onTabSelect ? onTabSelect('Tasks') : (navigation ? navigation.navigate('KanbanBoard') : null)}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[13px] font-bold text-sky-600">See all</Text>
                            </TouchableOpacity>
                        </View>

                        {myTasks.map((t, idx) => (
                            <TouchableOpacity
                                key={t.id || idx}
                                className={`flex-row items-center py-2.5 ${idx > 0 ? "border-t border-slate-100" : ""}`}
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
                                <View className="w-1 h-8 rounded-sm mr-2.5" style={{ backgroundColor: t.color }} />

                                <View className="flex-1">
                                    <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>{t.title}</Text>
                                    <Text className="text-xs text-slate-500 mt-0.5" numberOfLines={1}>
                                        {t.projectCode} · {t.dueDateText}
                                    </Text>
                                </View>

                                {/* Status badge pill */}
                                <View className={`rounded-xl px-2.5 py-1 ${t.status === "Overdue" ? "bg-red-100" : t.status === "In progress" ? "bg-sky-100" : "bg-slate-100"}`}>
                                    <Text className={`text-[11px] font-bold ${t.status === "Overdue" ? "text-red-800" : t.status === "In progress" ? "text-sky-700" : "text-slate-600"}`}>
                                        {t.status}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>

                    {/* 5. UPCOMING HOLIDAYS SECTION */}
                    <View className="bg-white rounded-2xl p-4 border border-slate-200">
                        <View className="flex-row justify-between items-center mb-3">
                            <Text className="text-base font-extrabold text-slate-900">Upcoming holidays</Text>
                            <TouchableOpacity
                                onPress={() => onTabSelect ? onTabSelect('Calendar') : (navigation ? navigation.navigate('CompanyCalendar') : null)}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[13px] font-bold text-sky-600">Calendar</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                            {holidays.map((h) => (
                                <View key={h.id} className="bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-200 min-w-[105px]">
                                    <Text className="text-[11px] font-extrabold text-red-700 mb-0.5">{h.dateLabel}</Text>
                                    <Text className="text-[13px] font-extrabold text-slate-900" numberOfLines={1}>{h.name}</Text>
                                </View>
                            ))}
                        </ScrollView>
                    </View>

                    {/* 6. CELEBRATIONS SECTION */}
                    <View className="bg-white rounded-2xl p-4 border border-slate-200">
                        <View className="flex-row justify-between items-center mb-3">
                            <Text className="text-base font-extrabold text-slate-900">Celebrations</Text>
                            <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('CompanyCalendar')}>
                                <Text className="text-[13px] font-bold text-sky-600">All</Text>
                            </TouchableOpacity>
                        </View>

                        {celebrations.map((c, idx) => (
                            <View key={c.id} className={`flex-row items-center py-2.5 ${idx > 0 ? "border-t border-slate-100" : ""}`}>
                                <View className="w-9 h-9 rounded-full bg-sky-100 items-center justify-center mr-2.5">
                                    <Text className="text-xs font-extrabold text-sky-600">{c.initials}</Text>
                                </View>
                                <View className="flex-1">
                                    <Text className="text-[13px] font-bold text-slate-900">{c.name}</Text>
                                    <Text className="text-xs text-slate-500 mt-0.5">{c.occasion}</Text>
                                </View>
                                {idx === 0 && (
                                    <TouchableOpacity
                                        className="border-[1.5px] border-sky-600 rounded-2xl px-3.5 py-1 bg-white"
                                        onPress={() => handleWish(c.name)}
                                        activeOpacity={0.8}
                                    >
                                        <Text className="text-xs font-bold text-sky-600">Wish</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        ))}
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}
