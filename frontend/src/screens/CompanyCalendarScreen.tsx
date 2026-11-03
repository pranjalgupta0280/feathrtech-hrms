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

    // Filter items according to active chip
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
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                            <Text style={styles.backBtnText}>‹ Back</Text>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text style={styles.headerTitle}>Company Offs & Holidays</Text>
                        <Text style={styles.headerSub}>Official Organization Calendar</Text>
                    </View>
                </View>

                <View style={styles.headerRight}>
                    {/* ONLY Admin has access to Add Offs */}
                    {isAdmin && (
                        <TouchableOpacity
                            style={styles.addOffBtn}
                            onPress={() => setAddOffModalVisible(true)}
                        >
                            <Text style={styles.addOffBtnText}>+ Add Off</Text>
                        </TouchableOpacity>
                    )}

                    <TouchableOpacity style={styles.todayBtn} onPress={handleToday}>
                        <Text style={styles.todayBtnText}>Today</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Filter Chips (SCR-CA-01) */}
            <View style={styles.filterBar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'all' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('all')}
                    >
                        <Text style={[styles.filterText, activeFilter === 'all' && styles.filterTextActive]}>All Offs</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'holiday' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('holiday')}
                    >
                        <View style={[styles.dotSmall, { backgroundColor: '#ef4444' }]} />
                        <Text style={[styles.filterText, activeFilter === 'holiday' && styles.filterTextActive]}>🔴 Holidays</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'optional' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('optional')}
                    >
                        <View style={[styles.dotSmall, { backgroundColor: '#b45309' }]} />
                        <Text style={[styles.filterText, activeFilter === 'optional' && styles.filterTextActive]}>🟤 Optional</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'event' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('event')}
                    >
                        <View style={[styles.dotSmall, { backgroundColor: '#3b82f6' }]} />
                        <Text style={[styles.filterText, activeFilter === 'event' && styles.filterTextActive]}>🔵 Events</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.filterChip, activeFilter === 'celebration' && styles.filterChipActive]}
                        onPress={() => setActiveFilter('celebration')}
                    >
                        <View style={[styles.dotSmall, { backgroundColor: '#f59e0b' }]} />
                        <Text style={[styles.filterText, activeFilter === 'celebration' && styles.filterTextActive]}>🟡 Celebrations</Text>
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
                        <View style={styles.legendRow}>
                            <View style={[styles.dotSmall, { backgroundColor: '#ef4444' }]} />
                            <Text style={styles.legendText}>Holiday</Text>
                            <View style={[styles.dotSmall, { backgroundColor: '#b45309', marginLeft: 6 }]} />
                            <Text style={styles.legendText}>Optional</Text>
                            <View style={[styles.dotSmall, { backgroundColor: '#3b82f6', marginLeft: 6 }]} />
                            <Text style={styles.legendText}>Event</Text>
                            <View style={[styles.dotSmall, { backgroundColor: '#64748b', marginLeft: 6 }]} />
                            <Text style={styles.legendText}>Weekend</Text>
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

                {/* Calendar Grid with Coloured Dots */}
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#38bdf8" style={{ marginVertical: 30 }} />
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

                                    {/* Coloured dots */}
                                    <View style={styles.dotsRow}>
                                        {hasHoliday && <View style={[styles.gridDot, { backgroundColor: '#ef4444' }]} />}
                                        {hasOptional && <View style={[styles.gridDot, { backgroundColor: '#b45309' }]} />}
                                        {hasEvent && <View style={[styles.gridDot, { backgroundColor: '#3b82f6' }]} />}
                                        {hasCeleb && <View style={[styles.gridDot, { backgroundColor: '#f59e0b' }]} />}
                                        {isWeekend && !hasHoliday && !hasOptional && (
                                            <View style={[styles.gridDot, { backgroundColor: '#64748b' }]} />
                                        )}
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                )}

                {/* AGENDA VIEW FOR SELECTED DATE */}
                <View style={styles.detailsContainer}>
                    <View style={styles.dateHeaderRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.detailsDateTitle}>{formattedSelectedDate}</Text>
                            <Text style={styles.detailsDateSubtitle}>Scheduled Offs & Holidays</Text>
                        </View>
                    </View>

                    {/* 1. Declared Holidays & Offs with Title */}
                    {filteredHolidays.map((h) => {
                        const isMandatory = h.type === 'Holiday';
                        const badgeColor = isMandatory ? '#ef4444' : h.type === 'Optional Holiday' ? '#b45309' : '#3b82f6';
                        const badgeLabel = h.type;

                        return (
                            <View key={h.id} style={[styles.agendaCard, { borderLeftColor: badgeColor }]}>
                                <View style={styles.agendaTop}>
                                    <View style={{ flex: 1 }}>
                                        <View style={[styles.pillBadge, { backgroundColor: badgeColor }]}>
                                            <Text style={styles.pillBadgeText}>{badgeLabel}</Text>
                                        </View>
                                        <Text style={styles.agendaTitle}>{h.name}</Text>
                                        {h.description ? <Text style={styles.agendaDesc}>{h.description}</Text> : null}
                                    </View>

                                    {/* Admin Only: Delete button */}
                                    {isAdmin && (
                                        <TouchableOpacity
                                            style={styles.deleteOffBtn}
                                            onPress={() => handleDeleteOff(h)}
                                        >
                                            <Text style={styles.deleteOffText}>🗑️ Remove</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        );
                    })}

                    {/* 2. Celebrations */}
                    {filteredCelebrations.map((c) => (
                        <View key={c.id} style={[styles.agendaCard, { borderLeftColor: '#f59e0b' }]}>
                            <View style={styles.agendaTop}>
                                <View style={{ flex: 1 }}>
                                    <View style={[styles.pillBadge, { backgroundColor: '#f59e0b' }]}>
                                        <Text style={styles.pillBadgeText}>Celebration</Text>
                                    </View>
                                    <Text style={styles.agendaTitle}>{c.title}</Text>
                                    <Text style={styles.agendaDesc}>{c.department || 'FeathrTech Team Member'}</Text>
                                </View>
                            </View>
                        </View>
                    ))}

                    {/* 3. Weekend Notice */}
                    {isSelectedDateWeekend && filteredHolidays.length === 0 && (
                        <View style={styles.weekendCard}>
                            <Text style={styles.weekendEmoji}>⚪</Text>
                            <Text style={styles.weekendTitle}>Weekly Off (Weekend)</Text>
                            <Text style={styles.weekendSub}>Company non-working day.</Text>
                        </View>
                    )}

                    {/* 4. Normal Working Day */}
                    {!isSelectedDateWeekend && filteredHolidays.length === 0 && filteredCelebrations.length === 0 && (
                        <View style={styles.allClearCard}>
                            <Text style={styles.allClearEmoji}>💼</Text>
                            <Text style={styles.allClearTitle}>Official Working Day</Text>
                            <Text style={styles.allClearSub}>
                                Regular company working hours. No official public or optional holidays.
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
                        <Text style={styles.modalSub}>Admin-only off declaration with custom title</Text>

                        {/* Title input */}
                        <Text style={styles.inputLabel}>OFF / HOLIDAY TITLE *</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="e.g. Diwali Holiday, Founders Day Off"
                            placeholderTextColor="#64748b"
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
                                    🔴 Holiday
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.typeChip, newOffType === 'Optional Holiday' && styles.typeChipActive]}
                                onPress={() => setNewOffType('Optional Holiday')}
                            >
                                <Text style={[styles.typeChipText, newOffType === 'Optional Holiday' && styles.typeChipTextActive]}>
                                    🟤 Optional
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.typeChip, newOffType === 'Event' && styles.typeChipActive]}
                                onPress={() => setNewOffType('Event')}
                            >
                                <Text style={[styles.typeChipText, newOffType === 'Event' && styles.typeChipTextActive]}>
                                    🔵 Event
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* Date input */}
                        <Text style={styles.inputLabel}>DATE (YYYY-MM-DD) *</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="2026-11-04"
                            placeholderTextColor="#64748b"
                            value={newOffDate}
                            onChangeText={setNewOffDate}
                        />

                        {/* Description */}
                        <Text style={styles.inputLabel}>DESCRIPTION / NOTE</Text>
                        <TextInput
                            style={[styles.modalInput, { height: 60 }]}
                            placeholder="Optional notes or details for employees"
                            placeholderTextColor="#64748b"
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
                                    <ActivityIndicator color="#fff" size="small" />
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
        backgroundColor: '#0b1120',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderColor: '#1e293b',
        backgroundColor: '#0f172a',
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
        backgroundColor: '#1e293b',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#334155',
    },
    backBtnText: {
        color: '#38bdf8',
        fontSize: 13,
        fontWeight: '600',
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: 'bold',
        color: '#f8fafc',
    },
    headerSub: {
        fontSize: 11,
        color: '#94a3b8',
    },
    addOffBtn: {
        backgroundColor: '#b91c1c',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    addOffBtnText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: 'bold',
    },
    todayBtn: {
        backgroundColor: '#0284c7',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    todayBtnText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: 'bold',
    },
    filterBar: {
        backgroundColor: '#0f172a',
        paddingVertical: 6,
        borderBottomWidth: 1,
        borderColor: '#1e293b',
    },
    filterContent: {
        paddingHorizontal: 12,
        gap: 6,
    },
    filterChip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1e293b',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 14,
        gap: 5,
        borderWidth: 1,
        borderColor: '#334155',
    },
    filterChipActive: {
        backgroundColor: '#0284c7',
        borderColor: '#38bdf8',
    },
    filterText: {
        fontSize: 11,
        color: '#94a3b8',
        fontWeight: '600',
    },
    filterTextActive: {
        color: '#fff',
        fontWeight: '700',
    },
    dotSmall: {
        width: 7,
        height: 7,
        borderRadius: 4,
    },
    container: {
        flex: 1,
        backgroundColor: '#0b1120',
    },
    scrollContent: {
        padding: 12,
        paddingBottom: 40,
    },
    monthNav: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#0f172a',
        borderRadius: 12,
        padding: 10,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#1e293b',
    },
    navArrowBtn: {
        width: 36,
        height: 36,
        backgroundColor: '#1e293b',
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    navArrowText: {
        color: '#38bdf8',
        fontSize: 20,
        fontWeight: 'bold',
    },
    monthTitleBox: {
        alignItems: 'center',
    },
    monthTitleText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    legendRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    legendText: {
        color: '#94a3b8',
        fontSize: 10,
        marginLeft: 3,
    },
    weekRow: {
        flexDirection: 'row',
        backgroundColor: '#0f172a',
        borderRadius: 8,
        paddingVertical: 8,
        marginBottom: 6,
    },
    weekCell: {
        flex: 1,
        alignItems: 'center',
    },
    weekText: {
        color: '#94a3b8',
        fontSize: 11,
        fontWeight: '700',
    },
    weekendText: {
        color: '#f43f5e',
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#0f172a',
        borderRadius: 12,
        padding: 4,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#1e293b',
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
        paddingVertical: 3,
        borderRadius: 8,
    },
    weekendDayCell: {
        backgroundColor: '#131c31',
    },
    todayCell: {
        borderWidth: 1.5,
        borderColor: '#38bdf8',
    },
    selectedDayCell: {
        backgroundColor: '#1e293b',
        borderWidth: 1.5,
        borderColor: '#0284c7',
    },
    dayNumber: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: '700',
    },
    weekendDayNumber: {
        color: '#94a3b8',
    },
    todayNumber: {
        color: '#38bdf8',
        fontWeight: '900',
    },
    selectedDayNumber: {
        color: '#fff',
        fontWeight: '900',
    },
    dotsRow: {
        flexDirection: 'row',
        gap: 3,
        marginTop: 3,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 6,
    },
    gridDot: {
        width: 5,
        height: 5,
        borderRadius: 3,
    },
    detailsContainer: {
        backgroundColor: '#0f172a',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#1e293b',
    },
    dateHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderColor: '#1e293b',
    },
    detailsDateTitle: {
        color: '#fff',
        fontSize: 15,
        fontWeight: 'bold',
    },
    detailsDateSubtitle: {
        color: '#94a3b8',
        fontSize: 11,
        marginTop: 2,
    },
    agendaCard: {
        backgroundColor: '#1e293b',
        borderRadius: 10,
        padding: 12,
        marginBottom: 8,
        borderLeftWidth: 4,
    },
    agendaTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    pillBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
        marginBottom: 6,
    },
    pillBadgeText: {
        color: '#fff',
        fontSize: 10,
        fontWeight: 'bold',
    },
    agendaTitle: {
        color: '#fff',
        fontSize: 15,
        fontWeight: 'bold',
    },
    agendaDesc: {
        color: '#94a3b8',
        fontSize: 12,
        marginTop: 2,
    },
    deleteOffBtn: {
        backgroundColor: '#7f1d1d',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    deleteOffText: {
        color: '#fca5a5',
        fontSize: 11,
        fontWeight: 'bold',
    },
    weekendCard: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        backgroundColor: '#1e293b',
        borderRadius: 10,
    },
    weekendEmoji: {
        fontSize: 24,
        marginBottom: 6,
    },
    weekendTitle: {
        color: '#cbd5e1',
        fontSize: 14,
        fontWeight: 'bold',
    },
    weekendSub: {
        color: '#94a3b8',
        fontSize: 11,
        marginTop: 2,
    },
    allClearCard: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        backgroundColor: '#1e293b',
        borderRadius: 10,
    },
    allClearEmoji: {
        fontSize: 24,
        marginBottom: 6,
    },
    allClearTitle: {
        color: '#fff',
        fontSize: 14,
        fontWeight: 'bold',
    },
    allClearSub: {
        color: '#94a3b8',
        fontSize: 11,
        marginTop: 2,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalBox: {
        width: '100%',
        maxWidth: 420,
        backgroundColor: '#1e293b',
        borderRadius: 14,
        padding: 18,
        borderWidth: 1,
        borderColor: '#334155',
    },
    modalHeader: {
        color: '#fff',
        fontSize: 18,
        fontWeight: 'bold',
    },
    modalSub: {
        color: '#94a3b8',
        fontSize: 12,
        marginBottom: 14,
    },
    inputLabel: {
        color: '#94a3b8',
        fontSize: 11,
        fontWeight: '700',
        marginBottom: 4,
        marginTop: 8,
    },
    modalInput: {
        backgroundColor: '#0f172a',
        borderWidth: 1,
        borderColor: '#334155',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        color: '#fff',
        fontSize: 13,
    },
    typeRow: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 4,
    },
    typeChip: {
        flex: 1,
        backgroundColor: '#0f172a',
        paddingVertical: 7,
        borderRadius: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#334155',
    },
    typeChipActive: {
        backgroundColor: '#0284c7',
        borderColor: '#38bdf8',
    },
    typeChipText: {
        color: '#94a3b8',
        fontSize: 11,
        fontWeight: '600',
    },
    typeChipTextActive: {
        color: '#fff',
        fontWeight: 'bold',
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 18,
    },
    modalCancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#334155',
    },
    modalCancelText: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: '600',
    },
    modalSaveBtn: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#b91c1c',
        minWidth: 100,
        alignItems: 'center',
    },
    modalSaveText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: 'bold',
    },
});

