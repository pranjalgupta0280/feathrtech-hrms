import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    ScrollView,
    SafeAreaView,
    Image,
    Modal,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import apiClient, { getFileUrl } from '../../api/client';

interface AttendanceDayRecord {
    date: string;
    status: string;
    checkInTime: string | null;
    checkOutTime: string | null;
    checkInPhoto: string | null;
    checkOutPhoto: string | null;
    lat: number | null;
    lng: number | null;
    isNightShift: boolean;
    isLate: boolean;
}

export default function AttendanceDetailScreen({ navigation }: { navigation: any }) {
    const [loading, setLoading] = useState<boolean>(true);
    const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());
    const [calendarDays, setCalendarDays] = useState<AttendanceDayRecord[]>([]);
    const [summary, setSummary] = useState<{
        daysWorked: number;
        lateDays: number;
        absents: number;
        status: string;
    }>({
        daysWorked: 0,
        lateDays: 0,
        absents: 0,
        status: 'NotMarked',
    });
    const [todayStatus, setTodayStatus] = useState<any>(null);
    const [selectedDay, setSelectedDay] = useState<AttendanceDayRecord | null>(null);
    const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

    const monthStr = useMemo(() => {
        const y = selectedMonth.getFullYear();
        const m = String(selectedMonth.getMonth() + 1).padStart(2, '0');
        return `${y}-${m}`;
    }, [selectedMonth]);

    const monthLabel = useMemo(() => {
        return selectedMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }, [selectedMonth]);

    const fetchAttendanceData = useCallback(async () => {
        setLoading(true);
        try {
            // Parallel fetch for today's status & monthly calendar
            const [todayRes, historyRes] = await Promise.all([
                apiClient.get('/attendance/today').catch(() => ({ data: null })),
                apiClient.get(`/attendance/my-history?month=${monthStr}`).catch(() => ({ data: [] })),
            ]);

            if (todayRes.data) {
                setTodayStatus(todayRes.data);
            }

            if (Array.isArray(historyRes.data)) {
                const days: AttendanceDayRecord[] = historyRes.data.map((item: any) => ({
                    date: item.attendanceDate,
                    status: item.status,
                    checkInTime: item.checkInTime ? new Date(item.checkInTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : null,
                    checkOutTime: item.checkOutTime ? new Date(item.checkOutTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : null,
                    checkInPhoto: item.checkInPhoto || null,
                    checkOutPhoto: item.checkOutPhoto || null,
                    lat: item.checkInLat ?? null,
                    lng: item.checkInLng ?? null,
                    isNightShift: !!item.isNightShift,
                    isLate: !!item.isLate,
                }));
                setCalendarDays(days);

                // Compute summary
                const worked = days.filter((d) => ['Present', 'Completed', 'Late'].includes(d.status)).length;
                const late = days.filter((d) => d.status === 'Late' || d.isLate).length;
                const absent = days.filter((d) => d.status === 'Absent').length;

                setSummary({
                    daysWorked: worked,
                    lateDays: late,
                    absents: absent,
                    status: todayRes.data?.status || 'NotMarked',
                });

                // Default selected day to today or last recorded day
                const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                const matchedDay = days.find((d) => d.date === todayIST) || days[days.length - 1] || null;
                setSelectedDay(matchedDay);
            }
        } catch {
            // Keep UI responsive even if network lags
        } finally {
            setLoading(false);
        }
    }, [monthStr]);

    useEffect(() => {
        fetchAttendanceData();
    }, [fetchAttendanceData]);

    const handlePrevMonth = () => {
        setSelectedMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    };

    const handleNextMonth = () => {
        const next = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 1);
        if (next <= new Date()) {
            setSelectedMonth(next);
        }
    };

    // Calendar Grid Builder
    const { calendarGrid, weekDays } = useMemo(() => {
        const year = selectedMonth.getFullYear();
        const month = selectedMonth.getMonth();
        const firstDayIndex = new Date(year, month, 1).getDay();
        const totalDays = new Date(year, month + 1, 0).getDate();

        const grid: ({ dayNumber: number | null; dateStr: string; record?: AttendanceDayRecord })[] = [];

        // Leading empty slots
        for (let i = 0; i < firstDayIndex; i++) {
            grid.push({ dayNumber: null, dateStr: `empty-${i}` });
        }

        // Days of month
        for (let d = 1; d <= totalDays; d++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const rec = calendarDays.find((c) => c.date === dateStr);
            grid.push({
                dayNumber: d,
                dateStr,
                record: rec,
            });
        }

        return {
            calendarGrid: grid,
            weekDays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        };
    }, [selectedMonth, calendarDays]);

    const getStatusColor = (status?: string) => {
        switch (status) {
            case 'Present':
            case 'Completed':
                return { bg: '#dcfce7', text: '#16a34a', dot: '#22c55e' };
            case 'Late':
                return { bg: '#fef3c7', text: '#d97706', dot: '#f59e0b' };
            case 'Absent':
                return { bg: '#fee2e2', text: '#dc2626', dot: '#ef4444' };
            case 'Half Day':
                return { bg: '#ffedd5', text: '#ea580c', dot: '#f97316' };
            case 'Off':
                return { bg: '#f1f5f9', text: '#64748b', dot: '#94a3b8' };
            default:
                return { bg: '#f8fafc', text: '#94a3b8', dot: '#cbd5e1' };
        }
    };

    const isTodayCheckedIn = todayStatus?.checkedIn && !todayStatus?.checkedOut;
    const isTodayCompleted = todayStatus?.checkedOut;

    return (
        <SafeAreaView className="flex-1 bg-slate-50">
            {/* 1. HEADER */}
            <View className="flex-row items-center justify-between border-b border-slate-100 bg-white px-4 py-3.5">
                <TouchableOpacity
                    className="h-9 w-9 items-center justify-center rounded-full bg-slate-100"
                    onPress={() => navigation.goBack()}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>
                <Text className="text-base font-bold text-zinc-950">My Attendance</Text>
                <TouchableOpacity
                    className="h-9 w-9 items-center justify-center rounded-full bg-slate-100"
                    onPress={() => navigation.navigate('AttendanceDashboard')}
                >
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </Svg>
                </TouchableOpacity>
            </View>

            <ScrollView
                className="flex-1"
                contentContainerClassName="p-4"
                showsVerticalScrollIndicator={false}
            >
                {/* 2. TODAY SHIFT HERO CARD */}
                <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-[18px] shadow-sm">
                    <View className="mb-3.5 flex-row items-center justify-between">
                        <View>
                            <Text className="text-xs font-semibold uppercase text-slate-500">Today's Work Shift</Text>
                            <Text className="mt-0.5 text-xl font-extrabold text-zinc-950">{todayStatus?.durationText || 'Shift timer ready'}</Text>
                        </View>
                        <View className="flex-row items-center rounded-xl px-2.5 py-1"
                            style={{ backgroundColor: getStatusColor(todayStatus?.status).bg }}>
                            <View className="mr-1.5 h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: getStatusColor(todayStatus?.status).dot }} />
                            <Text className="text-[11px] font-bold"
                                style={{ color: getStatusColor(todayStatus?.status).text }}>
                                {todayStatus?.status || 'Not Checked In'}
                            </Text>
                        </View>
                    </View>

                    <View className="mb-3.5 flex-row items-center rounded-xl bg-slate-50 px-2.5 py-3">
                        <View className="flex-1 items-center">
                            <Text className="mb-0.5 text-[11px] text-slate-500">Check-In</Text>
                            <Text className="text-[13px] font-bold text-zinc-950">
                                {todayStatus?.checkInTime
                                    ? new Date(todayStatus.checkInTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
                                    : '--:--'}
                            </Text>
                        </View>
                        <View className="h-6 w-px bg-slate-200" />
                        <View className="flex-1 items-center">
                            <Text className="mb-0.5 text-[11px] text-slate-500">Check-Out</Text>
                            <Text className="text-[13px] font-bold text-zinc-950">
                                {todayStatus?.checkOutTime
                                    ? new Date(todayStatus.checkOutTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
                                    : '--:--'}
                            </Text>
                        </View>
                        <View className="h-6 w-px bg-slate-200" />
                        <View className="flex-1 items-center">
                            <Text className="mb-0.5 text-[11px] text-slate-500">Hours</Text>
                            <Text className="text-[13px] font-bold text-zinc-950">{todayStatus?.attendedHours || 0} hrs</Text>
                        </View>
                    </View>

                    {/* Action Button */}
                    <TouchableOpacity
                        className={`items-center justify-center rounded-xl py-[13px] ${isTodayCompleted
                                ? 'bg-slate-100'
                                : isTodayCheckedIn
                                    ? 'bg-slate-900'
                                    : 'bg-sky-600'
                            }`}
                        disabled={isTodayCompleted}
                        activeOpacity={0.8}
                        onPress={() => {
                            navigation.navigate('AttendanceCheckIn', {
                                mode: isTodayCheckedIn ? 'checkout' : 'checkin',
                                onSuccess: fetchAttendanceData,
                            });
                        }}
                    >
                        <Text className={`text-sm font-bold ${isTodayCompleted ? 'text-slate-400' : 'text-white'}`}>
                            {isTodayCheckedIn ? 'Check Out Now' : isTodayCompleted ? 'Shift Completed' : 'Check In Now'}
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* 3. MONTH SELECTOR */}
                <View className="mb-3 flex-row items-center justify-between">
                    <TouchableOpacity className="h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white" onPress={handlePrevMonth}>
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                            <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                        </Svg>
                    </TouchableOpacity>
                    <Text className="text-[15px] font-bold text-zinc-950">{monthLabel}</Text>
                    <TouchableOpacity
                        className={`h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white ${selectedMonth.getMonth() === new Date().getMonth() ? 'opacity-30' : ''
                            }`}
                        onPress={handleNextMonth}
                        disabled={selectedMonth.getMonth() === new Date().getMonth()}
                    >
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                            <Path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        </Svg>
                    </TouchableOpacity>
                </View>

                {/* 4. SUMMARY METRIC CARDS */}
                <View className="mb-4 flex-row gap-2">
                    <View className="flex-1 items-center rounded-xl border border-slate-200 bg-white px-2 py-3">
                        <Text className="mb-0.5 text-lg font-extrabold text-green-600">{summary.daysWorked}</Text>
                        <Text className="text-center text-[10px] font-semibold text-slate-500">Days Worked</Text>
                    </View>
                    <View className="flex-1 items-center rounded-xl border border-slate-200 bg-white px-2 py-3">
                        <Text className="mb-0.5 text-lg font-extrabold text-amber-600">{summary.lateDays}</Text>
                        <Text className="text-center text-[10px] font-semibold text-slate-500">Late Days</Text>
                    </View>
                    <View className="flex-1 items-center rounded-xl border border-slate-200 bg-white px-2 py-3">
                        <Text className="mb-0.5 text-lg font-extrabold text-red-500">{summary.absents}</Text>
                        <Text className="text-center text-[10px] font-semibold text-slate-500">Absents</Text>
                    </View>
                    <View className="flex-1 items-center rounded-xl border border-slate-200 bg-white px-2 py-3">
                        <Text className="mb-0.5 text-lg font-extrabold text-sky-600">
                            {summary.daysWorked + summary.absents > 0
                                ? Math.round((summary.daysWorked / (summary.daysWorked + summary.absents)) * 100)
                                : 100}%
                        </Text>
                        <Text className="text-center text-[10px] font-semibold text-slate-500">Rate</Text>
                    </View>
                </View>

                {/* 5. MONTHLY CALENDAR GRID */}
                <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
                    {/* Weekday headers */}
                    <View className="mb-2 flex-row justify-between border-b border-slate-100 pb-1.5">
                        {weekDays.map((wd, idx) => (
                            <Text key={idx} className="w-[14.28%] text-center text-[11px] font-semibold text-slate-400">{wd}</Text>
                        ))}
                    </View>

                    {/* Day cells */}
                    {loading ? (
                        <View className="py-10">
                            <ActivityIndicator size="small" color="#0284c7" />
                        </View>
                    ) : (
                        <View className="flex-row flex-wrap">
                            {calendarGrid.map((item, index) => {
                                if (!item.dayNumber) {
                                    return <View key={index} className="h-11 w-[14.28%]" />;
                                }

                                const isSelected = selectedDay?.date === item.dateStr;
                                const colors = getStatusColor(item.record?.status);

                                return (
                                    <TouchableOpacity
                                        key={index}
                                        className={`h-11 w-[14.28%] items-center justify-center rounded-lg ${isSelected ? 'border border-sky-600 bg-sky-100' : ''
                                            }`}
                                        activeOpacity={0.7}
                                        onPress={() => item.record && setSelectedDay(item.record)}
                                    >
                                        <Text className={`text-[13px] text-slate-800 ${isSelected ? 'font-extrabold text-sky-600' : 'font-semibold'}`}>
                                            {item.dayNumber}
                                        </Text>

                                        {item.record && item.record.status !== 'Off' && (
                                            <View className="mt-[3px] h-[5px] w-[5px] rounded-full"
                                                style={{ backgroundColor: colors.dot }} />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}
                </View>

                {/* 6. SELECTED DAY BREAKDOWN CARD */}
                {selectedDay && (
                    <View className="rounded-2xl border border-slate-200 bg-white p-4">
                        <View className="mb-3 flex-row items-center justify-between">
                            <View>
                                <Text className="text-sm font-bold text-zinc-950">
                                    {new Date(selectedDay.date + 'T12:00:00').toLocaleDateString('en-US', {
                                        weekday: 'long',
                                        month: 'short',
                                        day: 'numeric',
                                    })}
                                </Text>
                                <Text className="text-[11px] text-slate-500">Detailed log record</Text>
                            </View>
                            <View className="flex-row items-center rounded-xl px-2.5 py-1"
                                style={{ backgroundColor: getStatusColor(selectedDay.status).bg }}>
                                <View className="mr-1.5 h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: getStatusColor(selectedDay.status).dot }} />
                                <Text className="text-[11px] font-bold"
                                    style={{ color: getStatusColor(selectedDay.status).text }}>
                                    {selectedDay.status}
                                </Text>
                            </View>
                        </View>

                        <View className="flex-row justify-between rounded-[10px] bg-slate-50 p-3">
                            <View className="items-center">
                                <Text className="mb-0.5 text-[11px] text-slate-500">Clock In</Text>
                                <Text className="text-[13px] font-bold text-zinc-950">{selectedDay.checkInTime || 'No record'}</Text>
                            </View>
                            <View className="items-center">
                                <Text className="mb-0.5 text-[11px] text-slate-500">Clock Out</Text>
                                <Text className="text-[13px] font-bold text-zinc-950">{selectedDay.checkOutTime || 'No record'}</Text>
                            </View>
                            <View className="items-center">
                                <Text className="mb-0.5 text-[11px] text-slate-500">Night Shift</Text>
                                <Text className="text-[13px] font-bold text-zinc-950">{selectedDay.isNightShift ? 'Yes' : 'No'}</Text>
                            </View>
                        </View>

                        {/* Selfie Photos preview if available */}
                        {(selectedDay.checkInPhoto || selectedDay.checkOutPhoto) && (
                            <View className="mt-3 flex-row gap-3">
                                {selectedDay.checkInPhoto && (
                                    <TouchableOpacity
                                        className="items-center"
                                        onPress={() => setPreviewPhoto(getFileUrl(selectedDay.checkInPhoto))}
                                    >
                                        <Image source={{ uri: getFileUrl(selectedDay.checkInPhoto) || '' }} className="h-[60px] w-[60px] rounded-lg bg-slate-200" />
                                        <Text className="mt-1 text-[10px] text-slate-500">In Selfie</Text>
                                    </TouchableOpacity>
                                )}
                                {selectedDay.checkOutPhoto && (
                                    <TouchableOpacity
                                        className="items-center"
                                        onPress={() => setPreviewPhoto(getFileUrl(selectedDay.checkOutPhoto))}
                                    >
                                        <Image source={{ uri: getFileUrl(selectedDay.checkOutPhoto) || '' }} className="h-[60px] w-[60px] rounded-lg bg-slate-200" />
                                        <Text className="mt-1 text-[10px] text-slate-500">Out Selfie</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}
                    </View>
                )}

                <View className="h-10" />
            </ScrollView>

            {/* FULL PHOTO MODAL PREVIEW */}
            <Modal visible={!!previewPhoto} transparent animationType="fade">
                <View className="flex-1 items-center justify-center bg-black/85 p-5">
                    <TouchableOpacity className="absolute right-5 top-[50px] z-10 rounded-lg bg-white p-2" onPress={() => setPreviewPhoto(null)}>
                        <Text className="text-sm font-bold text-zinc-950">✕ Close</Text>
                    </TouchableOpacity>
                    {previewPhoto && (
                        <Image source={{ uri: previewPhoto }} className="h-[70%] w-full rounded-xl" resizeMode="contain" />
                    )}
                </View>
            </Modal>
        </SafeAreaView>
    );
}

