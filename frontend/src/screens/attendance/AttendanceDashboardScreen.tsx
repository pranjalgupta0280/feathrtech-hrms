import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    ScrollView,
    SafeAreaView,
    TextInput,
    Alert,
    Modal,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import apiClient from '../../api/client';

export default function AttendanceDashboardScreen({ navigation }: { navigation: any }) {
    const [loading, setLoading] = useState<boolean>(true);
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());
    const [activeFilter, setActiveFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [dashboardData, setDashboardData] = useState<{
        total: number;
        counts: {
            all: number;
            present: number;
            late: number;
            absent: number;
            night_shift: number;
            completed: number;
            auto_checked_out: number;
        };
        staff: any[];
    }>({
        total: 0,
        counts: {
            all: 0,
            present: 0,
            late: 0,
            absent: 0,
            night_shift: 0,
            completed: 0,
            auto_checked_out: 0,
        },
        staff: [],
    });

    // Action sheet state
    const [selectedStaff, setSelectedStaff] = useState<any | null>(null);
    const [actionLoading, setActionLoading] = useState<boolean>(false);

    // Calendar Picker Modal state
    const [calendarModalVisible, setCalendarModalVisible] = useState<boolean>(false);
    const [calendarYear, setCalendarYear] = useState<number>(selectedDate.getFullYear());
    const [calendarMonth, setCalendarMonth] = useState<number>(selectedDate.getMonth());

    const dateStr = selectedDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const fetchDashboard = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get(`/attendance/dashboard?date=${dateStr}&filter=${activeFilter}`);
            if (res.data) {
                setDashboardData(res.data);
            }
        } catch {
            // Keep UI resilient
        } finally {
            setLoading(false);
        }
    }, [dateStr, activeFilter]);

    useEffect(() => {
        fetchDashboard();
    }, [fetchDashboard]);

    const handlePrevDay = () => {
        setSelectedDate((prev) => new Date(prev.getTime() - 86400000));
    };

    const handleNextDay = () => {
        const next = new Date(selectedDate.getTime() + 86400000);
        if (next <= new Date()) {
            setSelectedDate(next);
        }
    };

    // Calendar Modal Handlers
    const openCalendarModal = () => {
        setCalendarYear(selectedDate.getFullYear());
        setCalendarMonth(selectedDate.getMonth());
        setCalendarModalVisible(true);
    };

    const handleCalendarPrevMonth = () => {
        if (calendarMonth === 0) {
            setCalendarYear((y) => y - 1);
            setCalendarMonth(11);
        } else {
            setCalendarMonth((m) => m - 1);
        }
    };

    const handleCalendarNextMonth = () => {
        const today = new Date();
        if (
            calendarYear > today.getFullYear() ||
            (calendarYear === today.getFullYear() && calendarMonth >= today.getMonth())
        ) {
            return;
        }
        if (calendarMonth === 11) {
            setCalendarYear((y) => y + 1);
            setCalendarMonth(0);
        } else {
            setCalendarMonth((m) => m + 1);
        }
    };

    const handleSelectDateFromCalendar = (dateString: string) => {
        const [y, m, d] = dateString.split('-').map(Number);
        setSelectedDate(new Date(y, m - 1, d, 12, 0, 0));
        setCalendarModalVisible(false);
    };

    const handleQuickDateSelect = (type: 'today' | 'yesterday') => {
        const d = new Date();
        if (type === 'yesterday') {
            d.setDate(d.getDate() - 1);
        }
        setSelectedDate(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0));
        setCalendarModalVisible(false);
    };

    const MONTH_NAMES = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const WEEK_DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

    const calendarGrid = useMemo(() => {
        const firstDay = new Date(calendarYear, calendarMonth, 1).getDay();
        const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
        const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

        const cells: Array<{
            day: number | null;
            dateString: string | null;
            isToday: boolean;
            isSelected: boolean;
            isFuture: boolean;
        }> = [];

        for (let i = 0; i < firstDay; i++) {
            cells.push({ day: null, dateString: null, isToday: false, isSelected: false, isFuture: false });
        }

        for (let d = 1; d <= daysInMonth; d++) {
            const mStr = String(calendarMonth + 1).padStart(2, '0');
            const dStr = String(d).padStart(2, '0');
            const cellDateStr = `${calendarYear}-${mStr}-${dStr}`;
            const isToday = cellDateStr === todayStr;
            const isSelected = cellDateStr === dateStr;
            const isFuture = cellDateStr > todayStr;

            cells.push({
                day: d,
                dateString: cellDateStr,
                isToday,
                isSelected,
                isFuture,
            });
        }

        return cells;
    }, [calendarYear, calendarMonth, dateStr]);

    const handleAction = async (action: string) => {
        if (!selectedStaff) return;
        setActionLoading(true);
        try {
            if (selectedStaff.attendanceId) {
                await apiClient.patch(`/attendance/${selectedStaff.attendanceId}/action`, { action });
            } else {
                if (action === 'mark_absent') {
                    await apiClient.post('/attendance/mark-absent', {
                        userId: selectedStaff.id,
                        date: dateStr,
                    });
                } else if (action === 'mark_present') {
                    await apiClient.post('/attendance/manual-mark', {
                        userId: selectedStaff.id,
                        date: dateStr,
                        checkInTime: '09:00',
                    });
                }
            }
            setSelectedStaff(null);
            fetchDashboard();
        } catch (err: any) {
            Alert.alert('Action Failed', err.response?.data?.message || 'Could not perform action');
        } finally {
            setActionLoading(false);
        }
    };

    const filteredStaff = dashboardData.staff.filter((s) =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const filterPills = [
        { id: 'all', label: 'All', count: dashboardData.counts.all },
        { id: 'present', label: 'Present', count: dashboardData.counts.present },
        { id: 'late', label: 'Late', count: dashboardData.counts.late },
        { id: 'completed', label: 'Done', count: dashboardData.counts.completed },
        { id: 'absent', label: 'Absent', count: dashboardData.counts.absent },
    ];

    const getStatusStyle = (status: string) => {
        switch (status) {
            case 'Present':
            case 'Completed':
                return { bg: '#dcfce7', text: '#16a34a' };
            case 'Late':
                return { bg: '#fef3c7', text: '#d97706' };
            case 'Absent':
                return { bg: '#fee2e2', text: '#dc2626' };
            case 'AutoCheckedOut':
                return { bg: '#f3e8ff', text: '#9333ea' };
            default:
                return { bg: '#f1f5f9', text: '#64748b' };
        }
    };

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
                <Text style={styles.headerTitle}>Team Attendance Roster</Text>
                <View style={{ width: 36 }} />
            </View>

            {/* 2. DATE SELECTOR */}
            <View style={styles.dateSelectorRow}>
                <TouchableOpacity style={styles.dateNavBtn} onPress={handlePrevDay}>
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.dateCenterBtn}
                    onPress={openCalendarModal}
                    activeOpacity={0.7}
                >
                    <View style={styles.calendarIconBadge}>
                        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                            <Path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </Svg>
                    </View>
                    <Text style={styles.dateTitleText}>
                        {selectedDate.toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                        })}
                    </Text>
                    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2.5}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </Svg>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.dateNavBtn, dateStr === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) && { opacity: 0.3 }]}
                    onPress={handleNextDay}
                    disabled={dateStr === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}
                >
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </Svg>
                </TouchableOpacity>
            </View>

            {/* 3. FILTER PILLS */}
            <View style={styles.filtersScroll}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPillsContainer}>
                    {filterPills.map((pill) => {
                        const isActive = activeFilter === pill.id;
                        return (
                            <TouchableOpacity
                                key={pill.id}
                                style={[styles.filterPill, isActive && styles.filterPillActive]}
                                onPress={() => setActiveFilter(pill.id)}
                            >
                                <Text style={[styles.filterPillText, isActive && styles.filterPillTextActive]}>
                                    {pill.label} ({pill.count})
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* 4. SEARCH INPUT */}
            <View style={styles.searchContainer}>
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth={2}>
                    <Path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </Svg>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search staff by name..."
                    placeholderTextColor="#94a3b8"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
            </View>

            {/* 5. STAFF LIST */}
            {loading ? (
                <View style={styles.loaderCenter}>
                    <ActivityIndicator size="large" color="#0284c7" />
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.staffListContent}>
                    {filteredStaff.length === 0 ? (
                        <View style={styles.emptyBox}>
                            <Text style={styles.emptyText}>No staff members found for this filter</Text>
                        </View>
                    ) : (
                        filteredStaff.map((item) => {
                            const statusColor = getStatusStyle(item.status);
                            const roleName = item.roles?.[0]?.name || 'Employee';

                            return (
                                <View key={item.id} style={styles.staffCard}>
                                    <View style={styles.staffLeft}>
                                        <View style={styles.avatarCircle}>
                                            <Text style={styles.avatarText}>
                                                {item.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase()}
                                            </Text>
                                        </View>
                                        <View style={{ flex: 1, marginLeft: 12 }}>
                                            <Text style={styles.staffName}>{item.name}</Text>
                                            <Text style={styles.staffRole}>{roleName}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.staffRight}>
                                        <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
                                            <Text style={[styles.statusBadgeText, { color: statusColor.text }]}>
                                                {item.status}
                                            </Text>
                                        </View>

                                        <TouchableOpacity
                                            style={styles.actionMenuBtn}
                                            onPress={() => setSelectedStaff(item)}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2}>
                                                <Path strokeLinecap="round" strokeLinejoin="round" d="M12 5v.01M12 12v.01M12 19v.01" />
                                            </Svg>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
                        })
                    )}
                </ScrollView>
            )}

            {/* 6. ADMIN ACTION BOTTOM SHEET MODAL */}
            <Modal visible={!!selectedStaff} transparent animationType="slide">
                <View style={styles.sheetBackdrop}>
                    <View style={styles.sheetContainer}>
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>{selectedStaff?.name}</Text>
                            <TouchableOpacity onPress={() => setSelectedStaff(null)}>
                                <Text style={styles.sheetClose}>Close</Text>
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.sheetSub}>Select administrative override action:</Text>

                        {actionLoading ? (
                            <View style={{ paddingVertical: 20 }}>
                                <ActivityIndicator size="small" color="#0284c7" />
                            </View>
                        ) : (
                            <View style={styles.actionButtonsCol}>
                                {selectedStaff?.isLate && (
                                    <TouchableOpacity style={styles.sheetActionBtn} onPress={() => handleAction('override_late')}>
                                        <Text style={styles.sheetActionText}>Override Late Status</Text>
                                    </TouchableOpacity>
                                )}

                                <TouchableOpacity style={styles.sheetActionBtn} onPress={() => handleAction('mark_present')}>
                                    <Text style={styles.sheetActionText}>Force Mark Present</Text>
                                </TouchableOpacity>

                                <TouchableOpacity style={styles.sheetActionBtn} onPress={() => handleAction('mark_absent')}>
                                    <Text style={[styles.sheetActionText, { color: '#dc2626' }]}>Mark Absent</Text>
                                </TouchableOpacity>

                                {selectedStaff?.attendanceId && (
                                    <TouchableOpacity style={[styles.sheetActionBtn, { borderBottomWidth: 0 }]} onPress={() => handleAction('delete')}>
                                        <Text style={[styles.sheetActionText, { color: '#dc2626' }]}>Delete Record</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}
                    </View>
                </View>
            </Modal>

            {/* CALENDAR PICKER MODAL */}
            <Modal
                visible={calendarModalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setCalendarModalVisible(false)}
            >
                <View style={styles.calendarModalBackdrop}>
                    <TouchableOpacity
                        style={StyleSheet.absoluteFill}
                        activeOpacity={1}
                        onPress={() => setCalendarModalVisible(false)}
                    />
                    <View style={styles.calendarModalCard}>
                        {/* Header with Month/Year Navigation */}
                        <View style={styles.calendarHeaderRow}>
                            <TouchableOpacity
                                style={styles.calendarNavBtn}
                                onPress={handleCalendarPrevMonth}
                            >
                                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                                    <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                                </Svg>
                            </TouchableOpacity>

                            <Text style={styles.calendarMonthText}>
                                {MONTH_NAMES[calendarMonth]} {calendarYear}
                            </Text>

                            <TouchableOpacity
                                style={[
                                    styles.calendarNavBtn,
                                    (calendarYear > new Date().getFullYear() ||
                                        (calendarYear === new Date().getFullYear() &&
                                            calendarMonth >= new Date().getMonth())) && { opacity: 0.3 },
                                ]}
                                onPress={handleCalendarNextMonth}
                                disabled={
                                    calendarYear > new Date().getFullYear() ||
                                    (calendarYear === new Date().getFullYear() &&
                                        calendarMonth >= new Date().getMonth())
                                }
                            >
                                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                                    <Path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                                </Svg>
                            </TouchableOpacity>
                        </View>

                        {/* Quick Presets */}
                        <View style={styles.calendarQuickPresetsRow}>
                            <TouchableOpacity
                                style={[
                                    styles.quickPresetChip,
                                    dateStr ===
                                        new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) &&
                                        styles.quickPresetChipActive,
                                ]}
                                onPress={() => handleQuickDateSelect('today')}
                            >
                                <Text
                                    style={[
                                        styles.quickPresetText,
                                        dateStr ===
                                            new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) &&
                                            styles.quickPresetTextActive,
                                    ]}
                                >
                                    Today
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.quickPresetChip}
                                onPress={() => handleQuickDateSelect('yesterday')}
                            >
                                <Text style={styles.quickPresetText}>Yesterday</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Weekday Row */}
                        <View style={styles.calendarWeekRow}>
                            {WEEK_DAYS.map((day) => (
                                <Text key={day} style={styles.calendarWeekDayText}>
                                    {day}
                                </Text>
                            ))}
                        </View>

                        {/* Days Grid */}
                        <View style={styles.calendarGrid}>
                            {calendarGrid.map((item, index) => {
                                if (item.day === null) {
                                    return <View key={`empty-${index}`} style={styles.calendarDayCell} />;
                                }

                                return (
                                    <TouchableOpacity
                                        key={`day-${item.dateString}`}
                                        style={[
                                            styles.calendarDayCell,
                                            item.isSelected && styles.calendarDaySelected,
                                            item.isToday && !item.isSelected && styles.calendarDayToday,
                                            item.isFuture && styles.calendarDayDisabled,
                                        ]}
                                        disabled={item.isFuture}
                                        onPress={() => item.dateString && handleSelectDateFromCalendar(item.dateString)}
                                    >
                                        <Text
                                            style={[
                                                styles.calendarDayText,
                                                item.isSelected && styles.calendarDayTextSelected,
                                                item.isToday && !item.isSelected && styles.calendarDayTextToday,
                                                item.isFuture && styles.calendarDayTextDisabled,
                                            ]}
                                        >
                                            {item.day}
                                        </Text>
                                        {item.isToday && (
                                            <View
                                                style={[
                                                    styles.todayDot,
                                                    item.isSelected && { backgroundColor: '#ffffff' },
                                                ]}
                                            />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Close button */}
                        <TouchableOpacity
                            style={styles.calendarCloseBtn}
                            onPress={() => setCalendarModalVisible(false)}
                        >
                            <Text style={styles.calendarCloseText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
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
    dateSelectorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    dateNavBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#f8fafc',
        alignItems: 'center',
        justifyContent: 'center',
    },
    dateTitleText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    filtersScroll: {
        backgroundColor: '#ffffff',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    filterPillsContainer: {
        paddingHorizontal: 16,
        gap: 8,
    },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        backgroundColor: '#f1f5f9',
    },
    filterPillActive: {
        backgroundColor: '#0284c7',
    },
    filterPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b',
    },
    filterPillTextActive: {
        color: '#ffffff',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        marginHorizontal: 16,
        marginVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        height: 40,
    },
    searchInput: {
        flex: 1,
        marginLeft: 8,
        fontSize: 13,
        color: '#09090b',
    },
    staffListContent: {
        paddingHorizontal: 16,
        paddingBottom: 40,
    },
    loaderCenter: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyBox: {
        paddingVertical: 40,
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 13,
        color: '#94a3b8',
    },
    staffCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderRadius: 12,
        padding: 14,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    staffLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    avatarCircle: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#e0f2fe',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0284c7',
    },
    staffName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    staffRole: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    staffRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    statusBadge: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 10,
    },
    statusBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    actionMenuBtn: {
        padding: 4,
    },
    sheetBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    sheetContainer: {
        backgroundColor: '#ffffff',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        paddingBottom: 36,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    sheetTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#09090b',
    },
    sheetClose: {
        fontSize: 14,
        fontWeight: '600',
        color: '#0284c7',
    },
    sheetSub: {
        fontSize: 12,
        color: '#64748b',
        marginBottom: 16,
    },
    actionButtonsCol: {
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        overflow: 'hidden',
    },
    sheetActionBtn: {
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    sheetActionText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1e293b',
    },
    dateCenterBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8fafc',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        gap: 6,
    },
    calendarIconBadge: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: '#e0f2fe',
        alignItems: 'center',
        justifyContent: 'center',
    },
    calendarModalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    calendarModalCard: {
        width: '100%',
        maxWidth: 360,
        backgroundColor: '#ffffff',
        borderRadius: 20,
        padding: 18,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 16,
        elevation: 8,
    },
    calendarHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    calendarNavBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    calendarMonthText: {
        fontSize: 16,
        fontWeight: '800',
        color: '#09090b',
    },
    calendarQuickPresetsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    quickPresetChip: {
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 14,
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    quickPresetChipActive: {
        backgroundColor: '#e0f2fe',
        borderColor: '#0284c7',
    },
    quickPresetText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
    },
    quickPresetTextActive: {
        color: '#0284c7',
        fontWeight: '700',
    },
    calendarWeekRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
        paddingHorizontal: 4,
    },
    calendarWeekDayText: {
        width: 38,
        textAlign: 'center',
        fontSize: 11,
        fontWeight: '700',
        color: '#94a3b8',
    },
    calendarGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    calendarDayCell: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    calendarDaySelected: {
        backgroundColor: '#0284c7',
    },
    calendarDayToday: {
        borderWidth: 1.5,
        borderColor: '#0284c7',
    },
    calendarDayDisabled: {
        opacity: 0.3,
    },
    calendarDayText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#1e293b',
    },
    calendarDayTextSelected: {
        color: '#ffffff',
        fontWeight: '800',
    },
    calendarDayTextToday: {
        color: '#0284c7',
        fontWeight: '800',
    },
    calendarDayTextDisabled: {
        color: '#cbd5e1',
    },
    todayDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#0284c7',
        position: 'absolute',
        bottom: 3,
    },
    calendarCloseBtn: {
        marginTop: 14,
        alignItems: 'center',
        paddingVertical: 10,
        backgroundColor: '#f8fafc',
        borderRadius: 10,
    },
    calendarCloseText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#64748b',
    },
});
