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
    Modal,
    TextInput,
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

interface HolidayRecord {
    id: string;
    name: string;
    date: string;
    type: 'Holiday' | 'Optional Holiday' | 'Event' | string;
    isMandatory?: boolean;
    description?: string;
}

interface CelebrationRecord {
    id: string;
    userId: string;
    title: string;
    employeeName: string;
    department?: string;
    date: string;
    type: 'Birthday' | 'Anniversary';
}

type FilterType = 'all' | 'holiday' | 'optional' | 'event' | 'celebration';

export default function CompanyCalendarScreen({ navigation }: { navigation?: any }) {
    const today = new Date();
    const [currentYear, setCurrentYear] = useState(today.getFullYear());
    const [currentMonth, setCurrentMonth] = useState(today.getMonth()); // 0-indexed
    const [selectedDateStr, setSelectedDateStr] = useState<string>(() => {
        const y = today.getFullYear();
        const m = String(today.getMonth() + 1).padStart(2, '0');
        const d = String(today.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    });

    const [holidays, setHolidays] = useState<HolidayRecord[]>([]);
    const [celebrations, setCelebrations] = useState<CelebrationRecord[]>([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [userRole, setUserRole] = useState<string>('');

    // Filter chip state (SCR-CA-01)
    const [activeFilter, setActiveFilter] = useState<FilterType>('all');

    // Admin Add Off Modal state
    const [addOffModalVisible, setAddOffModalVisible] = useState(false);
    const [newOffTitle, setNewOffTitle] = useState('');
    const [newOffType, setNewOffType] = useState<'Holiday' | 'Optional Holiday' | 'Event'>('Holiday');
    const [newOffDate, setNewOffDate] = useState(selectedDateStr);
    const [newOffDesc, setNewOffDesc] = useState('');
    const [submittingOff, setSubmittingOff] = useState(false);

    // Fetch company offs, holidays, and celebrations
    const fetchCompanyCalendar = useCallback(async (year: number, month: number) => {
        try {
            setLoading(true);
            const startMonthStr = String(month + 1).padStart(2, '0');
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const startDate = `${year}-${startMonthStr}-01`;
            const endDate = `${year}-${startMonthStr}-${String(daysInMonth).padStart(2, '0')}`;

            const res = await apiClient.get(
                `/calendar/company-calendar?startDate=${startDate}&endDate=${endDate}`
            );

            if (res.data) {
                setHolidays(Array.isArray(res.data.holidays) ? res.data.holidays : []);
                setCelebrations(Array.isArray(res.data.celebrations) ? res.data.celebrations : []);
            }
        } catch (err: any) {
            Alert.alert('Calendar Error', err.response?.data?.message || 'Failed to load company calendar');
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
        fetchCompanyCalendar(currentYear, currentMonth);
    }, [currentYear, currentMonth, fetchCompanyCalendar]);

    useEffect(() => {
        setNewOffDate(selectedDateStr);
    }, [selectedDateStr]);

    const isAdmin = ['HR Admin', 'Super Admin'].includes(userRole);

    // Precomputed map of: 'YYYY-MM-DD' => HolidayRecord[]
    const dateHolidayMap = useMemo(() => {
        const map: Record<string, HolidayRecord[]> = {};
        holidays.forEach((h) => {
            const key = h.date;
            if (!map[key]) map[key] = [];
            map[key].push(h);
        });
        return map;
    }, [holidays]);

    // Precomputed map of: 'YYYY-MM-DD' => CelebrationRecord[]
    const dateCelebrationMap = useMemo(() => {
        const map: Record<string, CelebrationRecord[]> = {};
        celebrations.forEach((c) => {
            const key = c.date;
            if (!map[key]) map[key] = [];
            map[key].push(c);
        });
        return map;
    }, [celebrations]);

    // Calendar grid calculations
    const calendarGrid = useMemo(() => {
        const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay(); // 0 = Sun
        const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();

        const grid: Array<{ day: number | null; dateStr: string | null; isWeekend: boolean }> = [];

        for (let i = 0; i < firstDayIndex; i++) {
            grid.push({ day: null, dateStr: null, isWeekend: false });
        }

        for (let day = 1; day <= totalDays; day++) {
            const m = String(currentMonth + 1).padStart(2, '0');
            const d = String(day).padStart(2, '0');
            const dateStr = `${currentYear}-${m}-${d}`;
            const dayOfWeek = new Date(currentYear, currentMonth, day).getDay();
            const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
            grid.push({ day, dateStr, isWeekend });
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
        const y = today.getFullYear();
        const m = today.getMonth();
        const d = String(today.getDate()).padStart(2, '0');
        setCurrentYear(y);
        setCurrentMonth(m);
        setSelectedDateStr(`${y}-${String(m + 1).padStart(2, '0')}-${d}`);
    };

    // Admin-Only: Declare Company Off with Title
    const handleCreateOff = async () => {
        if (!newOffTitle.trim()) {
            Alert.alert('Required', 'Please enter a title for the off / holiday');
            return;
        }
        if (!newOffDate) {
            Alert.alert('Required', 'Please enter a valid date (YYYY-MM-DD)');
            return;
        }

        try {
            setSubmittingOff(true);
            const res = await apiClient.post('/calendar/holidays', {
                name: newOffTitle.trim(),
                date: newOffDate,
                type: newOffType,
                description: newOffDesc.trim() || undefined,
            });

            Alert.alert('Success', res.data?.message || 'Company off declared successfully');
            setAddOffModalVisible(false);
            setNewOffTitle('');
            setNewOffDesc('');
            fetchCompanyCalendar(currentYear, currentMonth);
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to declare company off');
        } finally {
            setSubmittingOff(false);
        }
    };

    // Admin-Only: Delete Off
    const handleDeleteOff = (holiday: HolidayRecord) => {
        Alert.alert(
            'Delete Off',
            `Are you sure you want to remove '${holiday.name}'?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            await apiClient.delete(`/calendar/holidays/${holiday.id}`);
                            Alert.alert('Deleted', `'${holiday.name}' removed from company calendar`);
                            fetchCompanyCalendar(currentYear, currentMonth);
                        } catch (err: any) {
                            Alert.alert('Error', err.response?.data?.message || 'Failed to delete');
                            setLoading(false);
                        }
                    },
                },
            ]
        );
    };

    const formattedSelectedDate = useMemo(() => {
        try {
            const [y, m, d] = selectedDateStr.split('-').map(Number);
            const dateObj = new Date(y, m - 1, d);
            const dayName = DAYS_OF_WEEK[dateObj.getDay()];
            const monthName = MONTH_NAMES[dateObj.getMonth()];
            return `${dayName}, ${d} ${monthName} ${y}`;
        } catch {
            return selectedDateStr;
        }
    }, [selectedDateStr]);

    const rawHolidays = dateHolidayMap[selectedDateStr] || [];
    const rawCelebrations = dateCelebrationMap[selectedDateStr] || [];

    const filteredHolidays = useMemo(() => {
        if (activeFilter === 'all') return rawHolidays;
        if (activeFilter === 'holiday') return rawHolidays.filter(h => h.type === 'Holiday');
        if (activeFilter === 'optional') return rawHolidays.filter(h => h.type === 'Optional Holiday');
        if (activeFilter === 'event') return rawHolidays.filter(h => h.type === 'Event');
        return [];
    }, [rawHolidays, activeFilter]);

    const filteredCelebrations = useMemo(() => {
        if (activeFilter === 'all' || activeFilter === 'celebration') return rawCelebrations;
        return [];
    }, [rawCelebrations, activeFilter]);

    const isSelectedDateWeekend = useMemo(() => {
        try {
            const [y, m, d] = selectedDateStr.split('-').map(Number);
            const dayOfWeek = new Date(y, m - 1, d).getDay();
            return dayOfWeek === 0 || dayOfWeek === 6;
        } catch {
            return false;
        }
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
                        <Text style={styles.headerTitle}>Company Offs</Text>
                        <Text style={styles.headerSub}>Official Organization Calendar</Text>
                    </View>
                </View>

                <View style={styles.headerRight}>
                    {isAdmin && (
                        <TouchableOpacity
                            style={styles.addOffBtn}
                            onPress={() => setAddOffModalVisible(true)}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.addOffBtnText}>+ Add Off</Text>
                        </TouchableOpacity>
                    )}

                    <TouchableOpacity style={styles.todayBtn} onPress={handleToday} activeOpacity={0.7}>
                        <Text style={styles.todayBtnText}>Today</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Filter Chips */}
            <View style={styles.filterBar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'all' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('all')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.filterText, activeFilter === 'all' && styles.filterTextActive]}>All Offs</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'holiday' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('holiday')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.filterText, activeFilter === 'holiday' && styles.filterTextActive]}>Holidays</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'optional' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('optional')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.filterText, activeFilter === 'optional' && styles.filterTextActive]}>Optional</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'event' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('event')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.filterText, activeFilter === 'event' && styles.filterTextActive]}>Events</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'celebration' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('celebration')}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.filterText, activeFilter === 'celebration' && styles.filterTextActive]}>Celebrations</Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchCompanyCalendar(currentYear, currentMonth);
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

                            const isSelected = item.dateStr === selectedDateStr;
                            const nowStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                            const isToday = item.dateStr === nowStr;

                            const dayHolidays = dateHolidayMap[item.dateStr] || [];
                            const dayCelebs = dateCelebrationMap[item.dateStr] || [];

                            const hasHoliday = dayHolidays.some(h => h.type === 'Holiday');
                            const hasOptional = dayHolidays.some(h => h.type === 'Optional Holiday');
                            const hasEvent = dayHolidays.some(h => h.type === 'Event');
                            const hasCeleb = dayCelebs.length > 0;
                            const isWeekend = item.isWeekend;

                            return (
                                <TouchableOpacity
                                    key={item.dateStr}
                                    style={[
                                        styles.dayCell,
                                        isWeekend && styles.weekendDayCell,
                                        isToday && styles.todayCell,
                                        isSelected && styles.selectedDayCell,
                                    ]}
                                    onPress={() => setSelectedDateStr(item.dateStr!)}
                                    activeOpacity={0.7}
                                >
                                    <Text
                                        style={[
                                            styles.dayNumber,
                                            isWeekend && styles.weekendDayNumber,
                                            isToday && styles.todayNumber,
                                            isSelected && styles.selectedDayNumber,
                                        ]}
                                    >
                                        {item.day}
                                    </Text>

                                    {/* Minimalist dot indicator */}
                                    <View style={styles.dotsRow}>
                                        {hasHoliday && <View style={[styles.gridDot, { backgroundColor: isSelected ? '#ffffff' : '#18181b' }]} />}
                                        {hasOptional && <View style={[styles.gridDot, { backgroundColor: isSelected ? '#ffffff' : '#71717a' }]} />}
                                        {hasEvent && <View style={[styles.gridDot, { backgroundColor: isSelected ? '#ffffff' : '#a1a1aa' }]} />}
                                        {hasCeleb && <View style={[styles.gridDot, { backgroundColor: isSelected ? '#ffffff' : '#09090b' }]} />}
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                )}

                {/* Agenda View for Selected Date */}
                <View style={styles.detailsContainer}>
                    <View style={styles.dateHeaderRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.detailsDateTitle}>{formattedSelectedDate}</Text>
                            <Text style={styles.detailsDateSubtitle}>Scheduled Offs & Holidays</Text>
                        </View>
                    </View>

                    {/* Declared Holidays & Offs */}
                    {filteredHolidays.map((h) => {
                        return (
                            <View key={h.id} style={styles.agendaCard}>
                                <View style={styles.agendaTop}>
                                    <View style={{ flex: 1 }}>
                                        <View style={styles.pillBadge}>
                                            <Text style={styles.pillBadgeText}>{h.type}</Text>
                                        </View>
                                        <Text style={styles.agendaTitle}>{h.name}</Text>
                                        {h.description ? <Text style={styles.agendaDesc}>{h.description}</Text> : null}
                                    </View>

                                    {isAdmin && (
                                        <TouchableOpacity
                                            style={styles.deleteOffBtn}
                                            onPress={() => handleDeleteOff(h)}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={styles.deleteOffText}>Remove</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        );
                    })}

                    {/* Celebrations */}
                    {filteredCelebrations.map((c) => (
                        <View key={c.id} style={styles.agendaCard}>
                            <View style={styles.agendaTop}>
                                <View style={{ flex: 1 }}>
                                    <View style={[styles.pillBadge, { backgroundColor: colors.surfaceMuted }]}>
                                        <Text style={[styles.pillBadgeText, { color: colors.textPrimary }]}>Celebration</Text>
                                    </View>
                                    <Text style={styles.agendaTitle}>{c.title}</Text>
                                    <Text style={styles.agendaDesc}>{c.department || 'FeathrTech Team Member'}</Text>
                                </View>
                            </View>
                        </View>
                    ))}

                    {/* Weekend Notice */}
                    {isSelectedDateWeekend && filteredHolidays.length === 0 && (
                        <View style={styles.weekendCard}>
                            <Text style={styles.weekendEmoji}>🗓️</Text>
                            <Text style={styles.weekendTitle}>Weekly Off (Weekend)</Text>
                            <Text style={styles.weekendSub}>Company non-working day.</Text>
                        </View>
                    )}

                    {/* Normal Working Day */}
                    {!isSelectedDateWeekend && filteredHolidays.length === 0 && filteredCelebrations.length === 0 && (
                        <View style={styles.allClearCard}>
                            <Text style={styles.allClearEmoji}>💼</Text>
                            <Text style={styles.allClearTitle}>Official Working Day</Text>
                            <Text style={styles.allClearSub}>
                                Regular company working hours. No scheduled public or optional holidays.
                            </Text>
                        </View>
                    )}
                </View>
            </ScrollView>

            {/* ADMIN ONLY: DECLARE OFF / HOLIDAY MODAL */}
            <Modal
                visible={addOffModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setAddOffModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <Text style={styles.modalHeader}>Declare Company Off</Text>
                        <Text style={styles.modalSub}>Administrative off declaration with custom title</Text>

                        {/* Title input */}
                        <Text style={styles.inputLabel}>OFF / HOLIDAY TITLE *</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g. Diwali Holiday, Founders Day Off"
                            placeholderTextColor="#a1a1aa"
                            value={newOffTitle}
                            onChangeText={setNewOffTitle}
                        />

                        {/* Type chips */}
                        <Text style={styles.inputLabel}>TYPE</Text>
                        <View style={styles.typeRow}>
                            <TouchableOpacity
                                style={[styles.typeChip, newOffType === 'Holiday' && styles.typeChipActive]}
                                onPress={() => setNewOffType('Holiday')}
                            >
                                <Text style={[styles.typeChipText, newOffType === 'Holiday' && styles.typeChipTextActive]}>
                                    Holiday
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.typeChip, newOffType === 'Optional Holiday' && styles.typeChipActive]}
                                onPress={() => setNewOffType('Optional Holiday')}
                            >
                                <Text style={[styles.typeChipText, newOffType === 'Optional Holiday' && styles.typeChipTextActive]}>
                                    Optional
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.typeChip, newOffType === 'Event' && styles.typeChipActive]}
                                onPress={() => setNewOffType('Event')}
                            >
                                <Text style={[styles.typeChipText, newOffType === 'Event' && styles.typeChipTextActive]}>
                                    Event
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* Date input */}
                        <Text style={styles.inputLabel}>DATE (YYYY-MM-DD) *</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="2026-11-04"
                            placeholderTextColor="#a1a1aa"
                            value={newOffDate}
                            onChangeText={setNewOffDate}
                        />

                        {/* Description */}
                        <Text style={styles.inputLabel}>DESCRIPTION / NOTE</Text>
                        <TextInput
                            style={[styles.modalInput, { height: 60 }]}
                            placeholder="Optional notes or details for employees"
                            placeholderTextColor="#a1a1aa"
                            value={newOffDesc}
                            onChangeText={setNewOffDesc}
                            multiline
                        />

                        {/* Modal Action Buttons */}
                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setAddOffModalVisible(false)}
                                disabled={submittingOff}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.modalSaveBtn}
                                onPress={handleCreateOff}
                                disabled={submittingOff}
                            >
                                {submittingOff ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <Text style={styles.modalSaveText}>Declare Off</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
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
        borderBottomWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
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
        fontSize: 13,
        fontWeight: '700',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    headerSub: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 1,
    },
    addOffBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    addOffBtnText: {
        color: colors.primaryText,
        fontSize: 12,
        fontWeight: '700',
    },
    todayBtn: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    todayBtnText: {
        color: colors.textPrimary,
        fontSize: 12,
        fontWeight: '700',
    },
    filterBar: {
        backgroundColor: colors.surface,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    filterContent: {
        paddingHorizontal: 16,
        gap: 8,
    },
    filterChip: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    filterChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    filterText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    filterTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    container: {
        flex: 1,
        backgroundColor: colors.background,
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
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    navArrowBtn: {
        width: 36,
        height: 36,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    navArrowText: {
        color: colors.textPrimary,
        fontSize: 18,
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
    weekRow: {
        flexDirection: 'row',
        backgroundColor: colors.surface,
        borderRadius: 8,
        paddingVertical: 8,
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
        padding: 6,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    emptyDayCell: {
        width: '14.28%',
        height: 48,
    },
    dayCell: {
        width: '14.28%',
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 4,
        borderRadius: 8,
    },
    weekendDayCell: {
        backgroundColor: colors.surfaceSubtle,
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
        fontWeight: '700',
    },
    weekendDayNumber: {
        color: colors.textMuted,
    },
    todayNumber: {
        color: colors.textPrimary,
        fontWeight: '800',
    },
    selectedDayNumber: {
        color: '#ffffff',
        fontWeight: '800',
    },
    dotsRow: {
        flexDirection: 'row',
        gap: 3,
        marginTop: 3,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 5,
    },
    gridDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
    },
    detailsContainer: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    dateHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderColor: colors.borderSubtle,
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
    agendaCard: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    agendaTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    pillBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        marginBottom: 6,
        backgroundColor: colors.primary,
    },
    pillBadgeText: {
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '700',
    },
    agendaTitle: {
        color: colors.textPrimary,
        fontSize: 15,
        fontWeight: '700',
    },
    agendaDesc: {
        color: colors.textSecondary,
        fontSize: 12,
        marginTop: 2,
    },
    deleteOffBtn: {
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fca5a5',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    deleteOffText: {
        color: '#991b1b',
        fontSize: 11,
        fontWeight: '700',
    },
    weekendCard: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    weekendEmoji: {
        fontSize: 24,
        marginBottom: 6,
    },
    weekendTitle: {
        color: colors.textPrimary,
        fontSize: 14,
        fontWeight: '700',
    },
    weekendSub: {
        color: colors.textMuted,
        fontSize: 12,
        marginTop: 2,
    },
    allClearCard: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    allClearEmoji: {
        fontSize: 24,
        marginBottom: 6,
    },
    allClearTitle: {
        color: colors.textPrimary,
        fontSize: 14,
        fontWeight: '700',
    },
    allClearSub: {
        color: colors.textMuted,
        fontSize: 12,
        marginTop: 2,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalBox: {
        width: '100%',
        maxWidth: 420,
        backgroundColor: colors.surface,
        borderRadius: 18,
        padding: 22,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalHeader: {
        color: colors.textPrimary,
        fontSize: 18,
        fontWeight: '800',
    },
    modalSub: {
        color: colors.textMuted,
        fontSize: 12,
        marginBottom: 16,
        marginTop: 2,
    },
    inputLabel: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '700',
        marginBottom: 6,
        marginTop: 10,
        letterSpacing: 0.5,
    },
    modalInput: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: colors.textPrimary,
        fontSize: 13,
    },
    typeRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 6,
    },
    typeChip: {
        flex: 1,
        backgroundColor: colors.surfaceSubtle,
        paddingVertical: 8,
        borderRadius: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    typeChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    typeChipText: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '600',
    },
    typeChipTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 20,
    },
    modalCancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalCancelText: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '700',
    },
    modalSaveBtn: {
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: colors.primary,
        minWidth: 100,
        alignItems: 'center',
    },
    modalSaveText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
    },
});
