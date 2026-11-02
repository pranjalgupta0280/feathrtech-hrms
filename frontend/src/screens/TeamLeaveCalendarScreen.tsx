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
            const startDate = `${year}-${startMonthStr}-01`;
            const endDate = `${year}-${startMonthStr}-${String(daysInMonth).padStart(2, '0')}`;

            const res = await apiClient.get(
                `/calendar/team-leave-calendar?startDate=${startDate}&endDate=${endDate}`
            );
            setLeaves(Array.isArray(res.data) ? res.data : []);
        } catch (err: any) {
            Alert.alert('Calendar Error', err.response?.data?.message || 'Failed to load leave calendar');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        AsyncStorage.getItem('user').then((raw) => {
            if (raw) {
                const u = JSON.parse(raw);
                setUserRole(u.role || '');
            }
        });
        fetchMonthLeaves(currentYear, currentMonth);
    }, [currentYear, currentMonth, fetchMonthLeaves]);

    // Fast O(1) Precomputed map of: 'YYYY-MM-DD' => LeaveRecord[]
    // Traverses every leave request spanning from startDate to endDate
    const dateLeaveMap = useMemo(() => {
        const map: Record<string, LeaveRecord[]> = {};

        leaves.forEach((req) => {
            // Expand span between startDate and endDate
            const start = new Date(req.startDate);
            const end = new Date(req.endDate);

            // Safety limit in case of malformed dates
            let curr = new Date(start);
            let safety = 0;
            while (curr <= end && safety < 60) {
                const y = curr.getFullYear();
                const m = String(curr.getMonth() + 1).padStart(2, '0');
                const d = String(curr.getDate()).padStart(2, '0');
                const key = `${y}-${m}-${d}`;

                if (!map[key]) map[key] = [];
                // Avoid duplicate entries
                if (!map[key].some((item) => item.id === req.id)) {
                    map[key].push(req);
                }

                curr.setDate(curr.getDate() + 1);
                safety++;
            }
        });

        return map;
    }, [leaves]);

    // Calendar grid calculations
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

    // Month navigation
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

    // Employees on leave for the selected date
    const selectedDateLeaves = useMemo(() => {
        return dateLeaveMap[selectedDateStr] || [];
    }, [dateLeaveMap, selectedDateStr]);

    // Monthly summary metrics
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
                    {navigation && navigation.canGoBack() && (
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                            <Text style={styles.backBtnText}>‹ Back</Text>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text style={styles.headerTitle}>Team Leave Calendar</Text>
                        <Text style={styles.headerSub}>
                            {userRole ? `${userRole} View` : 'Organization View'}
                        </Text>
                    </View>
                </View>
                <TouchableOpacity style={styles.todayBtn} onPress={handleToday}>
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
                        tintColor="#38bdf8"
                    />
                }
            >
                {/* Month Navigator */}
                <View style={styles.monthNav}>
                    <TouchableOpacity style={styles.navArrowBtn} onPress={handlePrevMonth}>
                        <Text style={styles.navArrowText}>‹</Text>
                    </TouchableOpacity>

                    <View style={styles.monthTitleBox}>
                        <Text style={styles.monthTitleText}>
                            {MONTH_NAMES[currentMonth]} {currentYear}
                        </Text>
                        <View style={styles.summaryPillRow}>
                            <View style={[styles.pillDot, { backgroundColor: '#22c55e' }]} />
                            <Text style={styles.pillText}>{monthStats.approved} Appr</Text>
                            <View style={[styles.pillDot, { backgroundColor: '#f59e0b', marginLeft: 8 }]} />
                            <Text style={styles.pillText}>{monthStats.pending} Pend</Text>
                        </View>
                    </View>

                    <TouchableOpacity style={styles.navArrowBtn} onPress={handleNextMonth}>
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
                    <ActivityIndicator size="large" color="#38bdf8" style={{ marginVertical: 30 }} />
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

                            // Badge color logic based on leave status composition
                            const hasApproved = dayLeaves.some((l) => l.status === 'Approved');
                            const hasPending = dayLeaves.some((l) => l.status === 'Pending' || l.status === 'Pending HR');

                            let badgeBg = '#334155';
                            if (hasApproved && !hasPending) badgeBg = '#15803d'; // Green
                            else if (hasPending && !hasApproved) badgeBg = '#b45309'; // Amber
                            else if (hasApproved && hasPending) badgeBg = '#6366f1'; // Indigo (mixed)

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

                                    {/* Off Count Badge: Sum of Pending + Approved */}
                                    {offCount > 0 ? (
                                        <View style={[styles.offBadge, { backgroundColor: badgeBg }]}>
                                            <Text style={styles.offBadgeText}>
                                                {offCount} {offCount === 1 ? 'off' : 'off'}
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
                            <Text style={styles.allClearEmoji}>🟢</Text>
                            <Text style={styles.allClearTitle}>Full Team Available</Text>
                            <Text style={styles.allClearSub}>
                                No pending or approved leaves for this date.
                            </Text>
                        </View>
                    ) : (
                        selectedDateLeaves.map((leave) => {
                            const isApproved = leave.status === 'Approved';
                            const isPendingHr = leave.status === 'Pending HR';

                            let statusBadgeStyle = styles.badgePending;
                            let statusTextStyle = styles.badgeTextPending;

                            if (isApproved) {
                                statusBadgeStyle = styles.badgeApproved;
                                statusTextStyle = styles.badgeTextApproved;
                            } else if (isPendingHr) {
                                statusBadgeStyle = styles.badgePendingHr;
                                statusTextStyle = styles.badgeTextPendingHr;
                            }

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
                                        <View style={[styles.statusBadge, statusBadgeStyle]}>
                                            <Text style={[styles.statusText, statusTextStyle]}>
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

                                        <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderColor: '#1e293b', flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }}>
                                            <Text style={{ fontSize: 11, color: '#38bdf8', fontWeight: '600' }}>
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
        backgroundColor: '#0b1120',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#111827',
        borderBottomWidth: 1,
        borderColor: '#1f2937',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    backBtn: {
        backgroundColor: '#1f2937',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    backBtnText: {
        color: '#38bdf8',
        fontWeight: 'bold',
        fontSize: 13,
    },
    headerTitle: {
        color: '#f9fafb',
        fontSize: 18,
        fontWeight: 'bold',
    },
    headerSub: {
        color: '#9ca3af',
        fontSize: 11,
    },
    todayBtn: {
        backgroundColor: '#1e293b',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#38bdf8',
    },
    todayBtnText: {
        color: '#38bdf8',
        fontWeight: '700',
        fontSize: 12,
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 12,
        paddingBottom: 40,
    },
    monthNav: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#111827',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1f2937',
        marginBottom: 12,
    },
    navArrowBtn: {
        width: 38,
        height: 38,
        borderRadius: 8,
        backgroundColor: '#1f2937',
        alignItems: 'center',
        justifyContent: 'center',
    },
    navArrowText: {
        color: '#f9fafb',
        fontSize: 20,
        fontWeight: 'bold',
    },
    monthTitleBox: {
        alignItems: 'center',
    },
    monthTitleText: {
        color: '#f9fafb',
        fontSize: 16,
        fontWeight: 'bold',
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
        color: '#9ca3af',
        fontSize: 11,
        fontWeight: '600',
    },
    weekRow: {
        flexDirection: 'row',
        paddingVertical: 6,
        marginBottom: 4,
    },
    weekCell: {
        flex: 1,
        alignItems: 'center',
    },
    weekText: {
        color: '#9ca3af',
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
    },
    weekendText: {
        color: '#f43f5e',
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#111827',
        borderRadius: 14,
        padding: 6,
        borderWidth: 1,
        borderColor: '#1f2937',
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
        borderRadius: 8,
        padding: 2,
    },
    todayCell: {
        borderWidth: 1.5,
        borderColor: '#38bdf8',
    },
    selectedDayCell: {
        backgroundColor: '#1e293b',
        borderWidth: 1.5,
        borderColor: '#60a5fa',
    },
    dayNumber: {
        color: '#e2e8f0',
        fontSize: 13,
        fontWeight: '600',
    },
    todayNumber: {
        color: '#38bdf8',
        fontWeight: 'bold',
    },
    selectedDayNumber: {
        color: '#60a5fa',
        fontWeight: '800',
    },
    offBadge: {
        paddingHorizontal: 4,
        paddingVertical: 1,
        borderRadius: 4,
        marginTop: 2,
        minWidth: 32,
        alignItems: 'center',
    },
    offBadgeText: {
        color: '#ffffff',
        fontSize: 9,
        fontWeight: 'bold',
    },
    offBadgeEmpty: {
        height: 14,
        marginTop: 2,
    },
    detailsContainer: {
        marginTop: 18,
    },
    dateHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
        paddingHorizontal: 4,
    },
    detailsDateTitle: {
        color: '#f9fafb',
        fontSize: 15,
        fontWeight: 'bold',
    },
    detailsDateSubtitle: {
        color: '#9ca3af',
        fontSize: 12,
        marginTop: 1,
    },
    dateCountPill: {
        backgroundColor: '#1e293b',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#38bdf8',
    },
    dateCountText: {
        color: '#38bdf8',
        fontSize: 11,
        fontWeight: 'bold',
    },
    allClearCard: {
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 22,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#1f2937',
    },
    allClearEmoji: {
        fontSize: 28,
        marginBottom: 6,
    },
    allClearTitle: {
        color: '#f9fafb',
        fontSize: 14,
        fontWeight: 'bold',
    },
    allClearSub: {
        color: '#6b7280',
        fontSize: 12,
        marginTop: 3,
        textAlign: 'center',
    },
    employeeCard: {
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#1f2937',
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    empAvatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#1f2937',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
        borderWidth: 1,
        borderColor: '#374151',
    },
    empAvatarText: {
        color: '#38bdf8',
        fontWeight: 'bold',
        fontSize: 12,
    },
    empInfo: {
        flex: 1,
    },
    empName: {
        color: '#f9fafb',
        fontSize: 14,
        fontWeight: 'bold',
    },
    empMeta: {
        color: '#9ca3af',
        fontSize: 11,
        marginTop: 1,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    badgeApproved: {
        backgroundColor: '#14532d',
    },
    badgeTextApproved: {
        color: '#86efac',
    },
    badgePending: {
        backgroundColor: '#78350f',
    },
    badgeTextPending: {
        color: '#fde68a',
    },
    badgePendingHr: {
        backgroundColor: '#581c87',
    },
    badgeTextPendingHr: {
        color: '#e9d5ff',
    },
    statusText: {
        fontSize: 10,
        fontWeight: 'bold',
    },
    leaveDetailsBox: {
        backgroundColor: '#0b1120',
        borderRadius: 8,
        padding: 10,
        marginTop: 10,
        gap: 4,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    detailKey: {
        color: '#6b7280',
        fontSize: 11,
        fontWeight: '600',
    },
    detailVal: {
        color: '#e5e7eb',
        fontSize: 11,
        fontWeight: '600',
    },
    reasonRow: {
        marginTop: 2,
    },
    reasonVal: {
        color: '#9ca3af',
        fontSize: 11,
        fontStyle: 'italic',
        marginTop: 2,
    },
});
