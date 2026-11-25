import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    StyleSheet,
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
import apiClient from '../../api/client';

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
        <SafeAreaView style={styles.safeContainer}>
            {/* 1. HEADER */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.headerBtn}
                    onPress={() => navigation.goBack()}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>My Attendance</Text>
                <TouchableOpacity
                    style={styles.headerBtn}
                    onPress={() => navigation.navigate('AttendanceDashboard')}
                >
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </Svg>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.scrollContainer}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* 2. TODAY SHIFT HERO CARD */}
                <View style={styles.todayCard}>
                    <View style={styles.todayCardHeader}>
                        <View>
                            <Text style={styles.todayCardSub}>Today's Work Shift</Text>
                            <Text style={styles.todayCardDuration}>{todayStatus?.durationText || 'Shift timer ready'}</Text>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(todayStatus?.status).bg }]}>
                            <View style={[styles.statusDot, { backgroundColor: getStatusColor(todayStatus?.status).dot }]} />
                            <Text style={[styles.statusBadgeText, { color: getStatusColor(todayStatus?.status).text }]}>
                                {todayStatus?.status || 'Not Checked In'}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.todayTimesRow}>
                        <View style={styles.timeBlock}>
                            <Text style={styles.timeLabel}>Check-In</Text>
                            <Text style={styles.timeValue}>
                                {todayStatus?.checkInTime
                                    ? new Date(todayStatus.checkInTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
                                    : '--:--'}
                            </Text>
                        </View>
                        <View style={styles.timeDivider} />
                        <View style={styles.timeBlock}>
                            <Text style={styles.timeLabel}>Check-Out</Text>
                            <Text style={styles.timeValue}>
                                {todayStatus?.checkOutTime
                                    ? new Date(todayStatus.checkOutTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
                                    : '--:--'}
                            </Text>
                        </View>
                        <View style={styles.timeDivider} />
                        <View style={styles.timeBlock}>
                            <Text style={styles.timeLabel}>Hours</Text>
                            <Text style={styles.timeValue}>{todayStatus?.attendedHours || 0} hrs</Text>
                        </View>
                    </View>

                    {/* Action Button */}
                    <TouchableOpacity
                        style={[
                            styles.actionBtn,
                            isTodayCheckedIn ? styles.actionBtnOut : null,
                            isTodayCompleted ? styles.actionBtnDone : null,
                        ]}
                        disabled={isTodayCompleted}
                        activeOpacity={0.8}
                        onPress={() => {
                            navigation.navigate('AttendanceCheckIn', {
                                mode: isTodayCheckedIn ? 'checkout' : 'checkin',
                                onSuccess: fetchAttendanceData,
                            });
                        }}
                    >
                        <Text style={[styles.actionBtnText, isTodayCompleted && styles.actionBtnDoneText]}>
                            {isTodayCheckedIn ? 'Check Out Now' : isTodayCompleted ? 'Shift Completed' : 'Check In Now'}
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* 3. MONTH SELECTOR */}
                <View style={styles.monthSelectorRow}>
                    <TouchableOpacity style={styles.monthNavBtn} onPress={handlePrevMonth}>
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                            <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                        </Svg>
                    </TouchableOpacity>
                    <Text style={styles.monthTitleText}>{monthLabel}</Text>
                    <TouchableOpacity
                        style={[styles.monthNavBtn, selectedMonth.getMonth() === new Date().getMonth() && { opacity: 0.3 }]}
                        onPress={handleNextMonth}
                        disabled={selectedMonth.getMonth() === new Date().getMonth()}
                    >
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                            <Path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        </Svg>
                    </TouchableOpacity>
                </View>

                {/* 4. SUMMARY METRIC CARDS */}
                <View style={styles.metricsRow}>
                    <View style={styles.metricCard}>
                        <Text style={styles.metricNumber}>{summary.daysWorked}</Text>
                        <Text style={styles.metricTitle}>Days Worked</Text>
                    </View>
                    <View style={styles.metricCard}>
                        <Text style={[styles.metricNumber, { color: '#d97706' }]}>{summary.lateDays}</Text>
                        <Text style={styles.metricTitle}>Late Days</Text>
                    </View>
                    <View style={styles.metricCard}>
                        <Text style={[styles.metricNumber, { color: '#ef4444' }]}>{summary.absents}</Text>
                        <Text style={styles.metricTitle}>Absents</Text>
                    </View>
                    <View style={styles.metricCard}>
                        <Text style={[styles.metricNumber, { color: '#0284c7' }]}>
                            {summary.daysWorked + summary.absents > 0
                                ? Math.round((summary.daysWorked / (summary.daysWorked + summary.absents)) * 100)
                                : 100}%
                        </Text>
                        <Text style={styles.metricTitle}>Rate</Text>
                    </View>
                </View>

                {/* 5. MONTHLY CALENDAR GRID */}
                <View style={styles.calendarContainer}>
                    {/* Weekday headers */}
                    <View style={styles.weekDaysRow}>
                        {weekDays.map((wd, idx) => (
                            <Text key={idx} style={styles.weekDayText}>{wd}</Text>
                        ))}
                    </View>

                    {/* Day cells */}
                    {loading ? (
                        <View style={{ paddingVertical: 40 }}>
                            <ActivityIndicator size="small" color="#0284c7" />
                        </View>
                    ) : (
                        <View style={styles.daysGrid}>
                            {calendarGrid.map((item, index) => {
                                if (!item.dayNumber) {
                                    return <View key={index} style={styles.emptyDayCell} />;
                                }

                                const isSelected = selectedDay?.date === item.dateStr;
                                const colors = getStatusColor(item.record?.status);

                                return (
                                    <TouchableOpacity
                                        key={index}
                                        style={[
                                            styles.dayCell,
                                            isSelected && styles.dayCellSelected,
                                        ]}
                                        activeOpacity={0.7}
                                        onPress={() => item.record && setSelectedDay(item.record)}
                                    >
                                        <Text style={[styles.dayNumberText, isSelected && styles.dayNumberSelected]}>
                                            {item.dayNumber}
                                        </Text>

                                        {item.record && item.record.status !== 'Off' && (
                                            <View style={[styles.calendarDot, { backgroundColor: colors.dot }]} />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}
                </View>

                {/* 6. SELECTED DAY BREAKDOWN CARD */}
                {selectedDay && (
                    <View style={styles.dayDetailCard}>
                        <View style={styles.dayDetailHeader}>
                            <View>
                                <Text style={styles.dayDetailDate}>
                                    {new Date(selectedDay.date + 'T12:00:00').toLocaleDateString('en-US', {
                                        weekday: 'long',
                                        month: 'short',
                                        day: 'numeric',
                                    })}
                                </Text>
                                <Text style={styles.dayDetailSub}>Detailed log record</Text>
                            </View>
                            <View style={[styles.statusBadge, { backgroundColor: getStatusColor(selectedDay.status).bg }]}>
                                <View style={[styles.statusDot, { backgroundColor: getStatusColor(selectedDay.status).dot }]} />
                                <Text style={[styles.statusBadgeText, { color: getStatusColor(selectedDay.status).text }]}>
                                    {selectedDay.status}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.detailGrid}>
                            <View style={styles.detailItem}>
                                <Text style={styles.detailLabel}>Clock In</Text>
                                <Text style={styles.detailValue}>{selectedDay.checkInTime || 'No record'}</Text>
                            </View>
                            <View style={styles.detailItem}>
                                <Text style={styles.detailLabel}>Clock Out</Text>
                                <Text style={styles.detailValue}>{selectedDay.checkOutTime || 'No record'}</Text>
                            </View>
                            <View style={styles.detailItem}>
                                <Text style={styles.detailLabel}>Night Shift</Text>
                                <Text style={styles.detailValue}>{selectedDay.isNightShift ? 'Yes' : 'No'}</Text>
                            </View>
                        </View>

                        {/* Selfie Photos preview if available */}
                        {(selectedDay.checkInPhoto || selectedDay.checkOutPhoto) && (
                            <View style={styles.selfieRow}>
                                {selectedDay.checkInPhoto && (
                                    <TouchableOpacity
                                        style={styles.selfieThumbBox}
                                        onPress={() => setPreviewPhoto(selectedDay.checkInPhoto)}
                                    >
                                        <Image source={{ uri: selectedDay.checkInPhoto }} style={styles.selfieThumb} />
                                        <Text style={styles.selfieThumbLabel}>In Selfie</Text>
                                    </TouchableOpacity>
                                )}
                                {selectedDay.checkOutPhoto && (
                                    <TouchableOpacity
                                        style={styles.selfieThumbBox}
                                        onPress={() => setPreviewPhoto(selectedDay.checkOutPhoto)}
                                    >
                                        <Image source={{ uri: selectedDay.checkOutPhoto }} style={styles.selfieThumb} />
                                        <Text style={styles.selfieThumbLabel}>Out Selfie</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}
                    </View>
                )}

                <View style={{ height: 40 }} />
            </ScrollView>

            {/* FULL PHOTO MODAL PREVIEW */}
            <Modal visible={!!previewPhoto} transparent animationType="fade">
                <View style={styles.modalBackdrop}>
                    <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setPreviewPhoto(null)}>
                        <Text style={styles.modalCloseBtnText}>✕ Close</Text>
                    </TouchableOpacity>
                    {previewPhoto && (
                        <Image source={{ uri: previewPhoto }} style={styles.modalImage} resizeMode="contain" />
                    )}
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeContainer: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    headerBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f1f5f9',
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#09090b',
    },
    scrollContainer: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
    },
    todayCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 18,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 2,
    },
    todayCardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
    },
    todayCardSub: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b',
        textTransform: 'uppercase',
    },
    todayCardDuration: {
        fontSize: 20,
        fontWeight: '800',
        color: '#09090b',
        marginTop: 2,
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginRight: 6,
    },
    statusBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    todayTimesRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 10,
        marginBottom: 14,
    },
    timeBlock: {
        flex: 1,
        alignItems: 'center',
    },
    timeDivider: {
        width: 1,
        height: 24,
        backgroundColor: '#e2e8f0',
    },
    timeLabel: {
        fontSize: 11,
        color: '#64748b',
        marginBottom: 2,
    },
    timeValue: {
        fontSize: 13,
        fontWeight: '700',
        color: '#09090b',
    },
    actionBtn: {
        backgroundColor: '#0284c7',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionBtnOut: {
        backgroundColor: '#0f172a',
    },
    actionBtnDone: {
        backgroundColor: '#f1f5f9',
    },
    actionBtnText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#ffffff',
    },
    actionBtnDoneText: {
        color: '#94a3b8',
    },
    monthSelectorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    monthNavBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    monthTitleText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#09090b',
    },
    metricsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16,
    },
    metricCard: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    metricNumber: {
        fontSize: 18,
        fontWeight: '800',
        color: '#16a34a',
        marginBottom: 2,
    },
    metricTitle: {
        fontSize: 10,
        fontWeight: '600',
        color: '#64748b',
        textAlign: 'center',
    },
    calendarContainer: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 16,
    },
    weekDaysRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
        paddingBottom: 6,
    },
    weekDayText: {
        width: '14.28%',
        textAlign: 'center',
        fontSize: 11,
        fontWeight: '600',
        color: '#94a3b8',
    },
    daysGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    emptyDayCell: {
        width: '14.28%',
        height: 44,
    },
    dayCell: {
        width: '14.28%',
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 8,
    },
    dayCellSelected: {
        backgroundColor: '#e0f2fe',
        borderWidth: 1,
        borderColor: '#0284c7',
    },
    dayNumberText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#1e293b',
    },
    dayNumberSelected: {
        fontWeight: '800',
        color: '#0284c7',
    },
    calendarDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
        marginTop: 3,
    },
    dayDetailCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    dayDetailHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    dayDetailDate: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    dayDetailSub: {
        fontSize: 11,
        color: '#64748b',
    },
    detailGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        padding: 12,
    },
    detailItem: {
        alignItems: 'center',
    },
    detailLabel: {
        fontSize: 11,
        color: '#64748b',
        marginBottom: 2,
    },
    detailValue: {
        fontSize: 13,
        fontWeight: '700',
        color: '#09090b',
    },
    selfieRow: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 12,
    },
    selfieThumbBox: {
        alignItems: 'center',
    },
    selfieThumb: {
        width: 60,
        height: 60,
        borderRadius: 8,
        backgroundColor: '#e2e8f0',
    },
    selfieThumbLabel: {
        fontSize: 10,
        color: '#64748b',
        marginTop: 4,
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.85)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    modalCloseBtn: {
        position: 'absolute',
        top: 50,
        right: 20,
        padding: 8,
        backgroundColor: '#ffffff',
        borderRadius: 8,
        zIndex: 10,
    },
    modalCloseBtnText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    modalImage: {
        width: '100%',
        height: '70%',
        borderRadius: 12,
    },
});
