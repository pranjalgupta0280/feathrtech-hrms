import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    ScrollView,
    SafeAreaView,
    TextInput,
    Alert,
    Modal,
    Image,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import apiClient, { getFileUrl } from '../../api/client';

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
    const [previewPhotoStaff, setPreviewPhotoStaff] = useState<any | null>(null);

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
                <Text className="text-base font-bold text-zinc-950">Team Attendance Roster</Text>
                <View className="w-9" />
            </View>

            {/* 2. DATE SELECTOR */}
            <View className="flex-row items-center justify-between border-b border-slate-100 bg-white px-4 py-3">
                <TouchableOpacity className="h-8 w-8 items-center justify-center rounded-full bg-slate-50" onPress={handlePrevDay}>
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>

                <TouchableOpacity
                    className="flex-row items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5"
                    onPress={openCalendarModal}
                    activeOpacity={0.7}
                >
                    <View className="h-[22px] w-[22px] items-center justify-center rounded-full bg-sky-100">
                        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                            <Path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </Svg>
                    </View>
                    <Text className="text-sm font-bold text-zinc-950">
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
                    className={`h-8 w-8 items-center justify-center rounded-full bg-[#f8fafc] ${dateStr === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) ? 'opacity-30' : ''}`}
                    onPress={handleNextDay}
                    disabled={dateStr === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}
                >
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </Svg>
                </TouchableOpacity>
            </View>

            {/* 3. FILTER PILLS */}
            <View className="border-b border-slate-100 bg-white py-2.5">
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4">
                    {filterPills.map((pill) => {
                        const isActive = activeFilter === pill.id;
                        return (
                            <TouchableOpacity
                                key={pill.id}
                                className={`rounded-full bg-[#f1f5f9] px-3 py-1.5 ${isActive ? 'bg-sky-600' : ''}`}
                                onPress={() => setActiveFilter(pill.id)}
                            >
                                <Text className={`text-xs font-semibold ${isActive ? 'text-white' : 'text-slate-500'}`}>
                                    {pill.label} ({pill.count})
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* 4. SEARCH INPUT */}
            <View className="mx-4 my-3 flex-row h-10 items-center rounded-[10px] border border-slate-200 bg-white px-3">
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth={2}>
                    <Path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </Svg>
                <TextInput
                    className="ml-2 flex-1 text-[13px] text-zinc-950"
                    placeholder="Search staff by name..."
                    placeholderTextColor="#94a3b8"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
            </View>

            {/* 5. STAFF LIST */}
            {loading ? (
                <View className="flex-1 items-center justify-center">
                    <ActivityIndicator size="large" color="#0284c7" />
                </View>
            ) : (
                <ScrollView contentContainerClassName="px-4 pb-10">
                    {filteredStaff.length === 0 ? (
                        <View className="items-center py-10">
                            <Text className="text-[13px] text-slate-400">No staff members found for this filter</Text>
                        </View>
                    ) : (
                        filteredStaff.map((item) => {
                            const statusColor = getStatusStyle(item.status);
                            const roleName = item.roles?.[0]?.name || 'Employee';

                            return (
                                <View key={item.id} className="mb-2 flex-row items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5">
                                    <View className="flex-1 flex-row items-center">
                                        <TouchableOpacity
                                            activeOpacity={item.checkInPhoto ? 0.7 : 1}
                                            onPress={() => item.checkInPhoto && setPreviewPhotoStaff(item)}
                                            className="relative"
                                        >
                                            {item.checkInPhoto ? (
                                                <Image
                                                    source={{ uri: getFileUrl(item.checkInPhoto) || '' }}
                                                    className="h-[38px] w-[38px] rounded-full border border-sky-300 bg-slate-100"
                                                />
                                            ) : (
                                                <View className="h-[38px] w-[38px] items-center justify-center rounded-full bg-sky-100">
                                                    <Text className="text-[13px] font-bold text-sky-600">
                                                        {item.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase()}
                                                    </Text>
                                                </View>
                                            )}
                                            {item.checkInPhoto && (
                                                <View className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 items-center justify-center rounded-full border border-white bg-sky-600">
                                                    <Text className="text-[8px] text-white">📷</Text>
                                                </View>
                                            )}
                                        </TouchableOpacity>
                                        <View className="ml-3 flex-1">
                                            <Text className="text-sm font-bold text-zinc-950">{item.name}</Text>
                                            <View className="flex-row items-center gap-1.5 mt-px">
                                                <Text className="text-[11px] text-slate-500">{roleName}</Text>
                                                {item.checkInTime && (
                                                    <Text className="text-[10px] text-slate-400">
                                                        • In: {typeof item.checkInTime === 'string' && item.checkInTime.includes('T') ? new Date(item.checkInTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : item.checkInTime}
                                                    </Text>
                                                )}
                                            </View>
                                        </View>
                                    </View>

                                    <View className="flex-row items-center gap-2">
                                        <View className="rounded-[10px] px-[9px] py-1"
                                            style={{ backgroundColor: statusColor.bg }}>
                                            <Text className="text-[11px] font-bold"
                                                style={{ color: statusColor.text }}>
                                                {item.status}
                                            </Text>
                                        </View>

                                        <TouchableOpacity
                                            className="p-1"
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
                <View className="flex-1 justify-end bg-black/50">
                    <View className="rounded-t-[20px] bg-white px-5 pt-5 pb-9">
                        <View className="mb-1.5 flex-row items-center justify-between">
                            <Text className="text-base font-extrabold text-zinc-950">{selectedStaff?.name}</Text>
                            <TouchableOpacity onPress={() => setSelectedStaff(null)}>
                                <Text className="text-sm font-semibold text-sky-600">Close</Text>
                            </TouchableOpacity>
                        </View>

                        <Text className="mb-4 text-xs text-slate-500">Select administrative override action:</Text>

                        {actionLoading ? (
                            <View className="py-5">
                                <ActivityIndicator size="small" color="#0284c7" />
                            </View>
                        ) : (
                            <View className="overflow-hidden rounded-xl border border-slate-200">
                                {selectedStaff?.checkInPhoto && (
                                    <TouchableOpacity
                                        className="border-b border-slate-100 bg-sky-50/50 px-4 py-3.5 flex-row items-center justify-between"
                                        onPress={() => {
                                            const staffToPreview = selectedStaff;
                                            setSelectedStaff(null);
                                            setPreviewPhotoStaff(staffToPreview);
                                        }}
                                    >
                                        <Text className="text-sm font-semibold text-sky-700">📷 View Verification Selfie</Text>
                                        <Text className="text-xs font-semibold text-sky-600">Inspect</Text>
                                    </TouchableOpacity>
                                )}

                                {selectedStaff?.isLate && (
                                    <TouchableOpacity className="border-b border-slate-100 px-4 py-3.5" onPress={() => handleAction('override_late')}>
                                        <Text className="text-sm font-semibold text-slate-800">Override Late Status</Text>
                                    </TouchableOpacity>
                                )}

                                <TouchableOpacity className="border-b border-slate-100 px-4 py-3.5" onPress={() => handleAction('mark_present')}>
                                    <Text className="text-sm font-semibold text-slate-800">Force Mark Present</Text>
                                </TouchableOpacity>

                                <TouchableOpacity className="border-b border-slate-100 px-4 py-3.5" onPress={() => handleAction('mark_absent')}>
                                    <Text className="text-sm font-semibold text-red-600">Mark Absent</Text>
                                </TouchableOpacity>

                                {selectedStaff?.attendanceId && (
                                    <TouchableOpacity className="border-b-0 px-4 py-3.5" onPress={() => handleAction('delete')}>
                                        <Text className="text-sm font-semibold text-red-600">Delete Record</Text>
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
                <View className="flex-1 items-center justify-center bg-black/45 p-5">
                    <TouchableOpacity
                        className="absolute inset-0"
                        activeOpacity={1}
                        onPress={() => setCalendarModalVisible(false)}
                    />
                    <View className="w-full max-w-[360px] rounded-[20px] bg-white p-[18px] shadow-lg">
                        {/* Header with Month/Year Navigation */}
                        <View className="mb-3 flex-row items-center justify-between">
                            <TouchableOpacity
                                className="h-8 w-8 items-center justify-center rounded-full bg-slate-100"
                                onPress={handleCalendarPrevMonth}
                            >
                                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                                    <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                                </Svg>
                            </TouchableOpacity>

                            <Text className="text-base font-extrabold text-zinc-950">
                                {MONTH_NAMES[calendarMonth]} {calendarYear}
                            </Text>

                            <TouchableOpacity
                                className={`h-8 w-8 items-center justify-center rounded-full bg-slate-100 ${calendarYear > new Date().getFullYear() ||
                                        (calendarYear === new Date().getFullYear() && calendarMonth >= new Date().getMonth())
                                        ? 'opacity-30'
                                        : ''
                                    }`}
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
                        <View className="mb-3 flex-row gap-2">
                            <TouchableOpacity
                                className={`rounded-[14px] border border-[#e2e8f0] bg-[#f1f5f9] px-3 py-[5px] ${dateStr === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
                                        ? 'border-sky-600 bg-sky-100'
                                        : ''
                                    }`}
                                onPress={() => handleQuickDateSelect('today')}
                            >
                                <Text
                                    className={`text-xs font-semibold ${dateStr === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
                                            ? 'font-bold text-sky-600'
                                            : 'text-slate-600'
                                        }`}
                                >
                                    Today
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="rounded-[14px] border border-slate-200 bg-slate-100 px-3 py-[5px]"
                                onPress={() => handleQuickDateSelect('yesterday')}
                            >
                                <Text className="text-xs font-semibold text-slate-600">Yesterday</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Weekday Row */}
                        <View className="mb-2 flex-row justify-between px-1">
                            {WEEK_DAYS.map((day) => (
                                <Text key={day} className="w-[38px] text-center text-[11px] font-bold text-slate-400">
                                    {day}
                                </Text>
                            ))}
                        </View>

                        {/* Days Grid */}
                        <View className="flex-row flex-wrap justify-between">
                            {calendarGrid.map((item, index) => {
                                if (item.day === null) {
                                    return <View key={`empty-${index}`} className="mb-1 h-[38px] w-[38px] items-center justify-center rounded-full" />;
                                }

                                return (
                                    <TouchableOpacity
                                        key={`day-${item.dateString}`}
                                        className={`mb-1 h-[38px] w-[38px] items-center justify-center rounded-full ${item.isSelected
                                                ? 'bg-sky-600'
                                                : item.isToday
                                                    ? 'border-[1.5px] border-sky-600'
                                                    : ''
                                            } ${item.isFuture ? 'opacity-30' : ''}`}
                                        disabled={item.isFuture}
                                        onPress={() => item.dateString && handleSelectDateFromCalendar(item.dateString)}
                                    >
                                        <Text
                                            className={`text-[13px] font-semibold ${item.isSelected
                                                    ? 'font-extrabold text-white'
                                                    : item.isToday
                                                        ? 'font-extrabold text-sky-600'
                                                        : item.isFuture
                                                            ? 'text-slate-300'
                                                            : 'text-slate-800'
                                                }`}
                                        >
                                            {item.day}
                                        </Text>
                                        {item.isToday && (
                                            <View
                                                className={`absolute bottom-[3px] h-1 w-1 rounded-full ${item.isSelected ? 'bg-white' : 'bg-sky-600'
                                                    }`}
                                            />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Close button */}
                        <TouchableOpacity
                            className="mt-3.5 items-center rounded-[10px] bg-slate-50 py-2.5"
                            onPress={() => setCalendarModalVisible(false)}
                        >
                            <Text className="text-[13px] font-bold text-slate-500">Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* 7. FULLSCREEN SELFIE PREVIEW MODAL */}
            <Modal visible={!!previewPhotoStaff} transparent animationType="fade">
                <View className="flex-1 items-center justify-center bg-black/85 p-5">
                    <View className="w-full max-w-[360px] rounded-2xl bg-white p-4 shadow-2xl">
                        <View className="mb-3 flex-row items-center justify-between border-b border-slate-100 pb-2">
                            <View>
                                <Text className="text-base font-bold text-zinc-950">{previewPhotoStaff?.name}</Text>
                                <Text className="text-xs text-slate-500">
                                    {dateStr} • {previewPhotoStaff?.status}
                                </Text>
                            </View>
                            <TouchableOpacity
                                className="h-8 w-8 items-center justify-center rounded-full bg-slate-100"
                                onPress={() => setPreviewPhotoStaff(null)}
                            >
                                <Text className="text-sm font-bold text-slate-700">✕</Text>
                            </TouchableOpacity>
                        </View>

                        {previewPhotoStaff?.checkInPhoto && (
                            <View className="items-center">
                                <Image
                                    source={{ uri: getFileUrl(previewPhotoStaff.checkInPhoto) || '' }}
                                    className="h-[280px] w-full rounded-xl bg-slate-100"
                                    resizeMode="cover"
                                />
                                <View className="mt-2.5 flex-row items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 border border-emerald-200">
                                    <Text className="text-[11px] font-bold text-emerald-700">✓ Verified Check-In Selfie</Text>
                                </View>
                            </View>
                        )}

                        <TouchableOpacity
                            className="mt-4 items-center rounded-xl bg-slate-900 py-3"
                            onPress={() => setPreviewPhotoStaff(null)}
                        >
                            <Text className="text-sm font-bold text-white">Done</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

