import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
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
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';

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

export default function CompanyCalendarScreen({ navigation, onTabSelect }: { navigation?: any; onTabSelect?: (tab: string) => void }) {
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
    const [weeklyOffDays, setWeeklyOffDays] = useState<string[]>(['Saturday', 'Sunday']);
    const [alternateSaturdays, setAlternateSaturdays] = useState<boolean>(false);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [copyingLastYear, setCopyingLastYear] = useState(false);
    const [userRole, setUserRole] = useState<string>('');
    const [currentUser, setCurrentUser] = useState<any>(null);

    // Filter chip state (SCR-CA-01)
    const [activeFilter, setActiveFilter] = useState<FilterType>('all');

    const FULL_DAY_NAMES = useMemo(() => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], []);

    const isDayWeeklyOff = useCallback(
        (year: number, month: number, day: number) => {
            const dayOfWeek = new Date(year, month, day).getDay();
            const dayName = FULL_DAY_NAMES[dayOfWeek];

            const isDirectOff = weeklyOffDays.some(
                (d) => d.toLowerCase() === dayName.toLowerCase()
            );
            if (isDirectOff) return true;

            if (alternateSaturdays && dayOfWeek === 6) {
                const weekNum = Math.ceil(day / 7);
                if (weekNum === 2 || weekNum === 4) return true;
            }

            return false;
        },
        [weeklyOffDays, alternateSaturdays, FULL_DAY_NAMES]
    );

    // Fetch company offs, holidays, and celebrations
    const fetchCompanyCalendar = useCallback(async (year: number, month: number) => {
        try {
            setLoading(true);
            const startMonthStr = String(month + 1).padStart(2, '0');
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const startDate = `${year}-${startMonthStr}-01`;
            const endDate = `${year}-${startMonthStr}-${String(daysInMonth).padStart(2, '0')}`;

            const [res, weeklyOffRes] = await Promise.allSettled([
                apiClient.get(`/calendar/company-calendar?startDate=${startDate}&endDate=${endDate}`),
                apiClient.get('/admin/weekly-offs'),
            ]);

            if (res.status === 'fulfilled' && res.value?.data) {
                setHolidays(Array.isArray(res.value.data.holidays) ? res.value.data.holidays : []);
                setCelebrations(Array.isArray(res.value.data.celebrations) ? res.value.data.celebrations : []);
            }

            if (weeklyOffRes.status === 'fulfilled' && weeklyOffRes.value?.data && Array.isArray(weeklyOffRes.value.data) && weeklyOffRes.value.data.length > 0) {
                const primary = weeklyOffRes.value.data[0];
                if (Array.isArray(primary.daysOff)) {
                    setWeeklyOffDays(primary.daysOff);
                }
                if (typeof primary.isAlternateSat === 'boolean') {
                    setAlternateSaturdays(primary.isAlternateSat);
                }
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
                setCurrentUser(u);
                setUserRole(u.role || '');
            }
        });
        fetchCompanyCalendar(currentYear, currentMonth);
    }, [currentYear, currentMonth, fetchCompanyCalendar]);

    const isAdmin = useMemo(() => {
        return isSuperAdmin(currentUser) || hasPermission(currentUser, 'calendar.manage_holidays') || ['HR Admin', 'Super Admin'].includes(userRole);
    }, [currentUser, userRole]);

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
            const isWeekend = isDayWeeklyOff(currentYear, currentMonth, day);
            grid.push({ day, dateStr, isWeekend });
        }

        return grid;
    }, [currentYear, currentMonth, isDayWeeklyOff]);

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

    // Admin-Only: Copy Last Year Offs
    const handleCopyLastYearOffs = () => {
        const targetYear = currentYear;
        const sourceYear = targetYear - 1;
        Alert.alert(
            'Copy Last Year Offs',
            `Copy company offs from last year (${sourceYear}) into ${targetYear}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Copy List',
                    onPress: async () => {
                        try {
                            setCopyingLastYear(true);
                            const res = await apiClient.post('/calendar/copy-last-year', {
                                targetYear,
                                sourceYear,
                            });
                            if (res.data?.success) {
                                Alert.alert('Success', res.data.message || `Copied company offs from ${sourceYear}`);
                                fetchCompanyCalendar(currentYear, currentMonth);
                            } else {
                                Alert.alert('Notice', res.data?.message || `No company offs found for last year (${sourceYear}) to copy.`);
                            }
                        } catch (err: any) {
                            const msg = err.response?.data?.message || `No company offs found for last year (${sourceYear}) to copy.`;
                            Alert.alert('Notice', msg);
                        } finally {
                            setCopyingLastYear(false);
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
            return isDayWeeklyOff(y, m - 1, d);
        } catch {
            return false;
        }
    }, [selectedDateStr, isDayWeeklyOff]);

    return (
        <SafeAreaView className="flex-1" style={{ backgroundColor: colors.background }}>
            {/* Header */}
            <View className="flex-row items-center justify-between px-[20px] py-[16px] border-b" style={{ borderColor: colors.border, backgroundColor: colors.surface }}>
                <View className="flex-row items-center gap-[12px]">
                    {(navigation || onTabSelect) && (
                        <TouchableOpacity
                            className="px-[10px] py-[6px] rounded-[8px] border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                            onPress={() => {
                                if (onTabSelect) {
                                    onTabSelect('Home');
                                } else if (navigation) {
                                    navigation.navigate('MainTabs', { initialTab: 'Home', timestamp: Date.now() });
                                }
                            }}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>‹ Back</Text>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text className="text-[18px] font-extrabold" style={{ color: colors.textPrimary }}>Company Offs</Text>
                        <Text className="text-[11px] mt-[1px]" style={{ color: colors.textMuted }}>Official Organization Calendar</Text>
                    </View>
                </View>

                <View className="flex-row items-center gap-[8px]">
                    {isAdmin && (
                        <TouchableOpacity
                            className="px-[10px] py-[6px] rounded-[8px] border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                            onPress={handleCopyLastYearOffs}
                            activeOpacity={0.7}
                            disabled={copyingLastYear}
                        >
                            <Text className="text-[12px] font-bold" style={{ color: colors.textPrimary }}>
                                {copyingLastYear ? 'Copying...' : '📋 Copy Last Year'}
                            </Text>
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity className="px-[12px] py-[6px] rounded-[8px] border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }} onPress={handleToday} activeOpacity={0.7}>
                        <Text className="text-[12px] font-bold" style={{ color: colors.textPrimary }}>Today</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Filter Chips */}
            <View className="py-[8px] border-b" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="px-[16px] gap-[8px]">
                    <TouchableOpacity
                        className="px-[12px] py-[6px] rounded-[16px] border" style={[{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }, (activeFilter === 'all') ? { backgroundColor: colors.primary, borderColor: colors.primary } : undefined]}
                        onPress={() => setActiveFilter('all')}
                        activeOpacity={0.7}
                    >
                        <Text className={`text-[12px] ${(activeFilter === 'all') ? 'font-bold' : 'font-semibold'}`} style={{ color: activeFilter === 'all' ? colors.primaryText : colors.textSecondary }}>All Offs</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="px-[12px] py-[6px] rounded-[16px] border" style={[{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }, (activeFilter === 'holiday') ? { backgroundColor: colors.primary, borderColor: colors.primary } : undefined]}
                        onPress={() => setActiveFilter('holiday')}
                        activeOpacity={0.7}
                    >
                        <Text className={`text-[12px] ${(activeFilter === 'holiday') ? 'font-bold' : 'font-semibold'}`} style={{ color: activeFilter === 'holiday' ? colors.primaryText : colors.textSecondary }}>Holidays</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="px-[12px] py-[6px] rounded-[16px] border" style={[{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }, (activeFilter === 'optional') ? { backgroundColor: colors.primary, borderColor: colors.primary } : undefined]}
                        onPress={() => setActiveFilter('optional')}
                        activeOpacity={0.7}
                    >
                        <Text className={`text-[12px] ${(activeFilter === 'optional') ? 'font-bold' : 'font-semibold'}`} style={{ color: activeFilter === 'optional' ? colors.primaryText : colors.textSecondary }}>Optional</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="px-[12px] py-[6px] rounded-[16px] border" style={[{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }, (activeFilter === 'event') ? { backgroundColor: colors.primary, borderColor: colors.primary } : undefined]}
                        onPress={() => setActiveFilter('event')}
                        activeOpacity={0.7}
                    >
                        <Text className={`text-[12px] ${(activeFilter === 'event') ? 'font-bold' : 'font-semibold'}`} style={{ color: activeFilter === 'event' ? colors.primaryText : colors.textSecondary }}>Events</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="px-[12px] py-[6px] rounded-[16px] border" style={[{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }, (activeFilter === 'celebration') ? { backgroundColor: colors.primary, borderColor: colors.primary } : undefined]}
                        onPress={() => setActiveFilter('celebration')}
                        activeOpacity={0.7}
                    >
                        <Text className={`text-[12px] ${(activeFilter === 'celebration') ? 'font-bold' : 'font-semibold'}`} style={{ color: activeFilter === 'celebration' ? colors.primaryText : colors.textSecondary }}>Celebrations</Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>

            <ScrollView
                className="flex-1" style={{ backgroundColor: colors.background }}
                contentContainerClassName="p-[16px] pb-[40px]"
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
                <View className="flex-row items-center justify-between rounded-[14px] py-[12px] px-[16px] mb-[12px] border" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                    <TouchableOpacity className="w-[36px] h-[36px] rounded-[8px] items-center justify-center border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }} onPress={handlePrevMonth} activeOpacity={0.7}>
                        <Text className="text-[18px] font-bold" style={{ color: colors.textPrimary }}>‹</Text>
                    </TouchableOpacity>

                    <View className="items-center">
                        <Text className="text-[16px] font-extrabold" style={{ color: colors.textPrimary }}>
                            {MONTH_NAMES[currentMonth]} {currentYear}
                        </Text>
                    </View>

                    <TouchableOpacity className="w-[36px] h-[36px] rounded-[8px] items-center justify-center border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }} onPress={handleNextMonth} activeOpacity={0.7}>
                        <Text className="text-[18px] font-bold" style={{ color: colors.textPrimary }}>›</Text>
                    </TouchableOpacity>
                </View>

                {/* Day of Week Headers */}
                <View className="flex-row rounded-[8px] py-[8px] mb-[6px]" style={{ backgroundColor: colors.surface }}>
                    {DAYS_OF_WEEK.map((w, idx) => {
                        const isOffDay = weeklyOffDays.some(d => d.toLowerCase() === FULL_DAY_NAMES[idx].toLowerCase());
                        return (
                            <View key={idx} className="flex-1 items-center">
                                <Text className={`text-[11px] font-bold uppercase ${(isOffDay) ? "text-[#b91c1c]" : ''}`} style={{ color: colors.textMuted }}>
                                    {w}
                                </Text>
                            </View>
                        );
                    })}
                </View>

                {/* Calendar Grid */}
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#09090b" className="my-[30px]" />
                ) : (
                    <View className="flex-row flex-wrap rounded-[16px] p-[6px] mb-[16px] border" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                        {calendarGrid.map((item, index) => {
                            if (!item.day || !item.dateStr) {
                                return <View key={`blank-${index}`} className="w-[14.28%] h-[48px]" />;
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
                                    className={`w-[14.28%] h-[48px] items-center justify-center py-[4px] rounded-[8px] ${(isToday) ? "border-[1.5px]" : ''}`}
                                    style={[
                                        (!isWeekend && !isSelected && !isToday) ? undefined : undefined,
                                        (isWeekend && !isSelected && !isToday) ? { backgroundColor: colors.surfaceSubtle } : undefined,
                                        (isToday) ? { borderColor: colors.borderDark } : undefined,
                                        (isSelected || isToday) ? { backgroundColor: '#000000', borderColor: '#000000' } : undefined
                                    ]}
                                    onPress={() => setSelectedDateStr(item.dateStr!)}
                                    activeOpacity={0.7}
                                >
                                    <Text
                                        style={[
                                            { color: colors.textPrimary },
                                            (isWeekend && !isSelected && !isToday) ? { color: colors.textMuted } : undefined,
                                            (isSelected || isToday) ? { color: '#ffffff' } : undefined
                                        ]}
                                        className={`text-[13px] font-bold ${(isToday) ? "font-extrabold" : ''} ${(isSelected || isToday) ? "text-white font-extrabold" : ''}`}
                                    >
                                        {item.day}
                                    </Text>

                                    <View className="flex-row gap-[3px] mt-[3px] items-center justify-center min-h-[5px]">
                                        {hasHoliday && <View className="w-[4px] h-[4px] rounded-[2px]" style={{ backgroundColor: (isSelected || isToday) ? '#ffffff' : '#18181b' }} />}
                                        {hasOptional && <View className="w-[4px] h-[4px] rounded-[2px]" style={{ backgroundColor: (isSelected || isToday) ? '#ffffff' : '#71717a' }} />}
                                        {hasEvent && <View className="w-[4px] h-[4px] rounded-[2px]" style={{ backgroundColor: (isSelected || isToday) ? '#ffffff' : '#a1a1aa' }} />}
                                        {hasCeleb && <View className="w-[4px] h-[4px] rounded-[2px]" style={{ backgroundColor: (isSelected || isToday) ? '#ffffff' : '#09090b' }} />}
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                )}

                {/* Agenda View for Selected Date */}
                <View className="rounded-[16px] p-[16px] border" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                    <View className="flex-row items-center justify-between mb-[12px] pb-[8px] border-b" style={{ borderColor: colors.borderSubtle }}>
                        <View className="flex-1">
                            <Text className="text-[16px] font-extrabold" style={{ color: colors.textPrimary }}>{formattedSelectedDate}</Text>
                            <Text className="text-[12px] mt-[2px]" style={{ color: colors.textMuted }}>Scheduled Offs & Holidays</Text>
                        </View>
                    </View>

                    {/* Declared Holidays & Offs */}
                    {filteredHolidays.map((h) => {
                        return (
                            <View key={h.id} className="rounded-[12px] p-[14px] mb-[10px] border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                                <View className="flex-row justify-between items-start">
                                    <View className="flex-1">
                                        <View className="self-start px-[8px] py-[3px] rounded-[6px] mb-[6px]" style={{ backgroundColor: colors.primary }}>
                                            <Text className="text-[#ffffff] text-[10px] font-bold">{h.type}</Text>
                                        </View>
                                        <Text className="text-[15px] font-bold" style={{ color: colors.textPrimary }}>{h.name}</Text>
                                        {h.description ? <Text className="text-[12px] mt-[2px]" style={{ color: colors.textSecondary }}>{h.description}</Text> : null}
                                    </View>

                                    {isAdmin && (
                                        <TouchableOpacity
                                            className="bg-[#fef2f2] border border-[#fca5a5] px-[8px] py-[4px] rounded-[6px]"
                                            onPress={() => handleDeleteOff(h)}
                                            activeOpacity={0.7}
                                        >
                                            <Text className="text-[#991b1b] text-[11px] font-bold">Remove</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        );
                    })}

                    {/* Celebrations */}
                    {filteredCelebrations.map((c) => (
                        <View key={c.id} className="rounded-[12px] p-[14px] mb-[10px] border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                            <View className="flex-row justify-between items-start">
                                <View className="flex-1">
                                    <View className="self-start px-[8px] py-[3px] rounded-[6px] mb-[6px]" style={[{ backgroundColor: colors.primary }, { backgroundColor: colors.surfaceMuted }]}>
                                        <Text className="text-[#ffffff] text-[10px] font-bold" style={{ color: colors.textPrimary }}>Celebration</Text>
                                    </View>
                                    <Text className="text-[15px] font-bold" style={{ color: colors.textPrimary }}>{c.title}</Text>
                                    <Text className="text-[12px] mt-[2px]" style={{ color: colors.textSecondary }}>{c.department || 'FeathrTech Team Member'}</Text>
                                </View>
                            </View>
                        </View>
                    ))}

                    {/* Weekly Off Notice */}
                    {isSelectedDateWeekend && filteredHolidays.length === 0 && (
                        <View className="items-center justify-center p-[24px] rounded-[12px] border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                            <Text className="text-[24px] mb-[6px]">🗓️</Text>
                            <Text className="text-[14px] font-bold" style={{ color: colors.textPrimary }}>Weekly Off</Text>
                            <Text className="text-[12px] mt-[2px]" style={{ color: colors.textMuted }}>Company scheduled weekly non-working day.</Text>
                        </View>
                    )}

                    {/* Normal Working Day */}
                    {!isSelectedDateWeekend && filteredHolidays.length === 0 && filteredCelebrations.length === 0 && (
                        <View className="items-center justify-center p-[24px] rounded-[12px] border" style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}>
                            <Text className="text-[24px] mb-[6px]">💼</Text>
                            <Text className="text-[14px] font-bold" style={{ color: colors.textPrimary }}>Official Working Day</Text>
                            <Text className="text-[12px] mt-[2px]" style={{ color: colors.textMuted }}>
                                Regular company working hours. No scheduled public or optional holidays.
                            </Text>
                        </View>
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}


