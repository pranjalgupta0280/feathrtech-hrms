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
import apiClient from '../api/client';
import { colors } from '../constants/theme';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

interface LeaveRecord {
    id: string;
    userId: string;
    employeeName: string;
    employeeCode?: string;
    department?: string;
    designation?: string;
    leaveTypeCode?: string;
    leaveTypeName?: string;
    startDate: string;
    endDate: string;
    totalDays: number;
    sessionType: string;
    status: 'Approved' | 'Pending' | 'Pending HR' | string;
    reason: string;
}

export default function TeamLeaveCalendarScreen({ navigation }: { navigation?: any }) {
    const today = new Date();
    const [currentYear, setCurrentYear] = useState(today.getFullYear());
    const [currentMonth, setCurrentMonth] = useState(today.getMonth()); // 0-indexed
    const [selectedDateStr, setSelectedDateStr] = useState<string>(() => {
        const y = today.getFullYear();
        const m = String(today.getMonth() + 1).padStart(2, '0');
        const d = String(today.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    });

    const [leaves, setLeaves] = useState<LeaveRecord[]>([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [userRole, setUserRole] = useState<string>('');

    // Fetch leaves for the currently viewed month
    const fetchMonthLeaves = useCallback(async (year: number, month: number) => {
        try {
            setLoading(true);
            const startMonthStr = String(month + 1).padStart(2, '0');
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const from = `${year}-${startMonthStr}-01`;
            const to = `${year}-${startMonthStr}-${String(daysInMonth).padStart(2, '0')}`;

            const res = await apiClient.get('/leaves/team-calendar', {
                params: { from, to },
            });
            const data = Array.isArray(res.data) ? res.data : [];
            setLeaves(data);
        } catch (err: any) {
            Alert.alert('Calendar Error', err.response?.data?.message || 'Failed to load team leave calendar');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        AsyncStorage.getItem('user').then((userStr) => {
            if (userStr) {
                try {
                    const u = JSON.parse(userStr);
                    setUserRole(u.role || '');
                } catch {
                    // Ignore JSON parse errors
                }
            }
        });
        fetchMonthLeaves(currentYear, currentMonth);
    }, [currentYear, currentMonth, fetchMonthLeaves]);

    // Map date strings (YYYY-MM-DD) to array of leaves active on that day
    const dateLeaveMap = useMemo(() => {
        const map: Record<string, LeaveRecord[]> = {};

        leaves.forEach((leave) => {
            if (!leave.startDate || !leave.endDate) return;

            let cur = new Date(leave.startDate);
            const end = new Date(leave.endDate);

            while (cur <= end) {
                const y = cur.getFullYear();
                const m = String(cur.getMonth() + 1).padStart(2, '0');
                const d = String(cur.getDate()).padStart(2, '0');
                const key = `${y}-${m}-${d}`;

                if (!map[key]) map[key] = [];
                map[key].push(leave);

                cur.setDate(cur.getDate() + 1);
            }
        });

        return map;
    }, [leaves]);

    // Build the calendar day grid
    const calendarGrid = useMemo(() => {
        const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay(); // 0 = Sun
        const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();

        const grid: Array<{ day: number | null; dateStr: string | null }> = [];

        // Leading blanks
        for (let i = 0; i < firstDayIndex; i++) {
            grid.push({ day: null, dateStr: null });
        }

        // Days of month
        for (let day = 1; day <= totalDays; day++) {
            const m = String(currentMonth + 1).padStart(2, '0');
            const d = String(day).padStart(2, '0');
            grid.push({ day, dateStr: `${currentYear}-${m}-${d}` });
        }

        return grid;
    }, [currentYear, currentMonth]);

    const handlePrevMonth = () => {
        if (currentMonth === 0) {
            setCurrentYear((y) => y - 1);
            setCurrentMonth(11);
        } else {
            setCurrentMonth((m) => m - 1);
        }
    };

    const handleNextMonth = () => {
        if (currentMonth === 11) {
            setCurrentYear((y) => y + 1);
            setCurrentMonth(0);
        } else {
            setCurrentMonth((m) => m + 1);
        }
    };

    const handleToday = () => {
        const now = new Date();
        setCurrentYear(now.getFullYear());
        setCurrentMonth(now.getMonth());
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        setSelectedDateStr(`${y}-${m}-${d}`);
    };

    const selectedDateLeaves = useMemo(() => {
        return dateLeaveMap[selectedDateStr] || [];
    }, [dateLeaveMap, selectedDateStr]);

    const monthStats = useMemo(() => {
        const approved = leaves.filter((l) => l.status === 'Approved').length;
        const pending = leaves.filter((l) => l.status === 'Pending' || l.status === 'Pending HR').length;
        return { total: leaves.length, approved, pending };
    }, [leaves]);

    const formattedSelectedDate = useMemo(() => {
        if (!selectedDateStr) return '';
        const [y, m, d] = selectedDateStr.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d);
        return dateObj.toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    }, [selectedDateStr]);

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* Header */}
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    {navigation && (
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
                            <Text style={styles.backBtnText}>‹ Back</Text>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text style={styles.headerTitle}>Team Leaves</Text>
                        <Text style={styles.headerSub}>
                            {userRole ? `${userRole} View` : 'Organization View'}
                        </Text>
                    </View>
                </View>
                <TouchableOpacity style={styles.todayBtn} onPress={handleToday} activeOpacity={0.8}>
                    <Text style={styles.todayBtnText}>Today</Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchMonthLeaves(currentYear, currentMonth);
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* Month Navigator */}
                <View style={styles.monthNav}>
                    <TouchableOpacity style={styles.navArrowBtn} onPress={handlePrevMonth} activeOpacity={0.7}>
                        <Text style={styles.navArrowText}>‹</Text>
                    </TouchableOpacity>

                    <View style={styles.monthTitleBox}>
                        <Text style={styles.monthTitleText}>
                            {MONTH_NAMES[currentMonth]} {currentYear}
                        </Text>
                        <View style={styles.summaryPillRow}>
                            <View style={[styles.pillDot, { backgroundColor: '#18181b' }]} />
                            <Text style={styles.pillText}>{monthStats.approved} Approved</Text>
                            <View style={[styles.pillDot, { backgroundColor: '#71717a', marginLeft: 10 }]} />
                            <Text style={styles.pillText}>{monthStats.pending} Pending</Text>
                        </View>
                    </View>

                    <TouchableOpacity style={styles.navArrowBtn} onPress={handleNextMonth} activeOpacity={0.7}>
                        <Text style={styles.navArrowText}>›</Text>
                    </TouchableOpacity>
                </View>

                {/* Day of Week Headers */}
                <View style={styles.weekRow}>
                    {DAYS_OF_WEEK.map((w, idx) => (
                        <View key={idx} style={styles.weekCell}>
                            <Text style={[styles.weekText, (idx === 0 || idx === 6) && styles.weekendText]}>
                                {w}
                            </Text>
                        </View>
                    ))}
                </View>

                {/* Calendar Grid */}
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#09090b" style={{ marginVertical: 30 }} />
                ) : (
                    <View style={styles.grid}>
                        {calendarGrid.map((item, index) => {
                            if (!item.day || !item.dateStr) {
                                return <View key={`blank-${index}`} style={styles.emptyDayCell} />;
                            }

                            const dayLeaves = dateLeaveMap[item.dateStr] || [];
                            const offCount = dayLeaves.length;
                            const isSelected = item.dateStr === selectedDateStr;

                            const nowStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                            const isToday = item.dateStr === nowStr;

                            return (
                                <TouchableOpacity
                                    key={item.dateStr}
                                    style={[
                                        styles.dayCell,
                                        isToday && styles.todayCell,
                                        isSelected && styles.selectedDayCell,
                                    ]}
                                    onPress={() => setSelectedDateStr(item.dateStr!)}
                                    activeOpacity={0.7}
                                >
                                    <Text
                                        style={[
                                            styles.dayNumber,
                                            isToday && styles.todayNumber,
                                            isSelected && styles.selectedDayNumber,
                                        ]}
                                    >
                                        {item.day}
                                    </Text>

                                    {/* Off Count Badge */}
                                    {offCount > 0 ? (
                                        <View style={[styles.offBadge, isSelected && { backgroundColor: '#ffffff' }]}>
                                            <Text style={[styles.offBadgeText, isSelected && { color: '#09090b' }]}>
                                                {offCount} off
                                            </Text>
                                        </View>
                                    ) : (
                                        <View style={styles.offBadgeEmpty} />
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                )}

                {/* Selected Date Summary & Employee Cards */}
                <View style={styles.detailsContainer}>
                    <View style={styles.dateHeaderRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.detailsDateTitle}>{formattedSelectedDate}</Text>
                            <Text style={styles.detailsDateSubtitle}>
                                {selectedDateLeaves.length === 0
                                    ? 'No team members on leave'
                                    : `${selectedDateLeaves.length} member${selectedDateLeaves.length > 1 ? 's' : ''} on leave`}
                            </Text>
                        </View>
                        {selectedDateLeaves.length > 0 && (
                            <View style={styles.dateCountPill}>
                                <Text style={styles.dateCountText}>{selectedDateLeaves.length} Total</Text>
                            </View>
                        )}
                    </View>

                    {selectedDateLeaves.length === 0 ? (
                        <View style={styles.allClearCard}>
                            <Text style={styles.allClearEmoji}>✓</Text>
                            <Text style={styles.allClearTitle}>Full Team Available</Text>
                            <Text style={styles.allClearSub}>
                                No pending or approved leaves for this date.
                            </Text>
                        </View>
                    ) : (
                        selectedDateLeaves.map((leave) => {
                            const isApproved = leave.status === 'Approved';

                            return (
                                <TouchableOpacity
                                    key={leave.id}
                                    style={styles.employeeCard}
                                    activeOpacity={0.8}
                                    onPress={() => navigation.navigate('LeaveDetail', { leave })}
                                >
                                    <View style={styles.cardHeader}>
                                        <View style={styles.empAvatar}>
                                            <Text style={styles.empAvatarText}>
                                                {leave.employeeName
                                                    ? leave.employeeName
                                                        .split(' ')
                                                        .map((n) => n[0])
                                                        .slice(0, 2)
                                                        .join('')
                                                        .toUpperCase()
                                                    : 'EM'}
                                            </Text>
                                        </View>
                                        <View style={styles.empInfo}>
                                            <Text style={styles.empName}>{leave.employeeName}</Text>
                                            <Text style={styles.empMeta}>
                                                {leave.employeeCode ? `${leave.employeeCode} • ` : ''}
                                                {leave.designation || leave.department || 'Employee'}
                                            </Text>
                                        </View>
                                        <View style={[styles.statusBadge, isApproved ? styles.badgeApproved : styles.badgePending]}>
                                            <Text style={[styles.statusText, isApproved ? styles.badgeTextApproved : styles.badgeTextPending]}>
                                                {leave.status}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.leaveDetailsBox}>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailKey}>Leave Type:</Text>
                                            <Text style={styles.detailVal}>
                                                {leave.leaveTypeName || leave.leaveTypeCode || 'Leave'} ({leave.sessionType || 'Full Day'})
                                            </Text>
                                        </View>

                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailKey}>Duration:</Text>
                                            <Text style={styles.detailVal}>
                                                {leave.startDate} → {leave.endDate} ({leave.totalDays} day{leave.totalDays > 1 ? 's' : ''})
                                            </Text>
                                        </View>

                                        {leave.reason ? (
                                            <View style={styles.reasonRow}>
                                                <Text style={styles.detailKey}>Reason:</Text>
                                                <Text style={styles.reasonVal}>"{leave.reason}"</Text>
                                            </View>
                                        ) : null}

                                        <View style={styles.viewTimelineBox}>
                                            <Text style={styles.viewTimelineLink}>
                                                View Journey & Timeline →
                                            </Text>
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            );
                        })
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 16,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    backBtn: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    backBtnText: {
        color: colors.textPrimary,
        fontWeight: '700',
        fontSize: 13,
    },
    headerTitle: {
        color: colors.textPrimary,
        fontSize: 18,
        fontWeight: '800',
    },
    headerSub: {
        color: colors.textMuted,
        fontSize: 11,
        marginTop: 1,
    },
    todayBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    todayBtnText: {
        color: colors.primaryText,
        fontWeight: '700',
        fontSize: 12,
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40,
    },
    monthNav: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.surface,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 14,
    },
    navArrowBtn: {
        width: 38,
        height: 38,
        borderRadius: 8,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    navArrowText: {
        color: colors.textPrimary,
        fontSize: 20,
        fontWeight: '700',
    },
    monthTitleBox: {
        alignItems: 'center',
    },
    monthTitleText: {
        color: colors.textPrimary,
        fontSize: 16,
        fontWeight: '800',
    },
    summaryPillRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    pillDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginRight: 4,
    },
    pillText: {
        color: colors.textMuted,
        fontSize: 11,
        fontWeight: '600',
    },
    weekRow: {
        flexDirection: 'row',
        paddingVertical: 6,
        marginBottom: 6,
    },
    weekCell: {
        flex: 1,
        alignItems: 'center',
    },
    weekText: {
        color: colors.textMuted,
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
    },
    weekendText: {
        color: '#b91c1c',
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    emptyDayCell: {
        width: '14.28%',
        aspectRatio: 1,
    },
    dayCell: {
        width: '14.28%',
        aspectRatio: 1,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 10,
        padding: 2,
    },
    todayCell: {
        borderWidth: 1.5,
        borderColor: colors.borderDark,
    },
    selectedDayCell: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    dayNumber: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '600',
    },
    todayNumber: {
        fontWeight: '800',
        color: colors.textPrimary,
    },
    selectedDayNumber: {
        color: '#ffffff',
        fontWeight: '800',
    },
    offBadge: {
        backgroundColor: colors.badgeDarkBg,
        paddingHorizontal: 4,
        paddingVertical: 1,
        borderRadius: 4,
        marginTop: 2,
        minWidth: 30,
        alignItems: 'center',
    },
    offBadgeText: {
        color: '#ffffff',
        fontSize: 9,
        fontWeight: '700',
    },
    offBadgeEmpty: {
        height: 14,
        marginTop: 2,
    },
    detailsContainer: {
        marginTop: 20,
    },
    dateHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
        paddingHorizontal: 4,
    },
    detailsDateTitle: {
        color: colors.textPrimary,
        fontSize: 16,
        fontWeight: '800',
    },
    detailsDateSubtitle: {
        color: colors.textMuted,
        fontSize: 12,
        marginTop: 2,
    },
    dateCountPill: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    dateCountText: {
        color: colors.textPrimary,
        fontSize: 11,
        fontWeight: '700',
    },
    allClearCard: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 14,
        padding: 26,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    allClearEmoji: {
        fontSize: 22,
        color: colors.textPrimary,
        marginBottom: 8,
    },
    allClearTitle: {
        color: colors.textPrimary,
        fontSize: 15,
        fontWeight: '700',
    },
    allClearSub: {
        color: colors.textMuted,
        fontSize: 12,
        marginTop: 4,
        textAlign: 'center',
    },
    employeeCard: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    empAvatar: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: colors.surfaceSubtle,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    empAvatarText: {
        color: colors.textPrimary,
        fontWeight: '700',
        fontSize: 12,
    },
    empInfo: {
        flex: 1,
    },
    empName: {
        color: colors.textPrimary,
        fontSize: 14,
        fontWeight: '700',
    },
    empMeta: {
        color: colors.textMuted,
        fontSize: 11,
        marginTop: 1,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    badgeApproved: {
        backgroundColor: colors.primary,
    },
    badgeTextApproved: {
        color: '#ffffff',
    },
    badgePending: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    badgeTextPending: {
        color: colors.textPrimary,
    },
    statusText: {
        fontSize: 10,
        fontWeight: '700',
    },
    leaveDetailsBox: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 10,
        padding: 12,
        marginTop: 12,
        gap: 5,
        borderWidth: 1,
        borderColor: colors.borderSubtle,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    detailKey: {
        color: colors.textMuted,
        fontSize: 11,
        fontWeight: '600',
    },
    detailVal: {
        color: colors.textPrimary,
        fontSize: 11,
        fontWeight: '600',
    },
    reasonRow: {
        marginTop: 2,
    },
    reasonVal: {
        color: colors.textSecondary,
        fontSize: 11,
        fontStyle: 'italic',
        marginTop: 2,
    },
    viewTimelineBox: {
        marginTop: 8,
        paddingTop: 8,
        borderTopWidth: 1,
        borderColor: colors.borderSubtle,
        flexDirection: 'row',
        justifyContent: 'flex-end',
    },
    viewTimelineLink: {
        fontSize: 11,
        color: colors.textPrimary,
        fontWeight: '600',
    },
});
