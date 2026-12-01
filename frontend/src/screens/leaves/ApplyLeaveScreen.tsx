// frontend/src/screens/leaves/ApplyLeaveScreen.tsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    ActivityIndicator,
    Alert,
    Modal,
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

export type DaySessionType = 'full' | 'first_half' | 'second_half';

interface DayBreakdownItem {
    key: string;
    label: string;
    subLabel?: string;
    type: 'leave' | 'holiday' | 'weekend';
    count: number;
    badgeText: string;
}

export default function ApplyLeaveScreen({ navigation, route }: { navigation: any; route?: any }) {
    // 1. Data States
    const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
    const [balances, setBalances] = useState<any[]>([]);
    const [holidays, setHolidays] = useState<any[]>([]);
    const [teamLeaves, setTeamLeaves] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    // 2. Form States
    const today = new Date();
    const todayStr = today.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const [selectedTypeId, setSelectedTypeId] = useState<string>('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);

    const [startDate, setStartDate] = useState<string>(todayStr);
    const [endDate, setEndDate] = useState<string>(todayStr);

    // Half-day session selectors
    const [singleDaySession, setSingleDaySession] = useState<DaySessionType>('full');
    const [firstDaySession, setFirstDaySession] = useState<DaySessionType>('full');
    const [lastDaySession, setLastDaySession] = useState<DaySessionType>('full');

    const [reason, setReason] = useState<string>('');
    const [isUnpaid, setIsUnpaid] = useState(false);

    // Date picker modal state
    const [activeDatePicker, setActiveDatePicker] = useState<'from' | 'to' | null>(null);
    const [pickerYear, setPickerYear] = useState(today.getFullYear());
    const [pickerMonth, setPickerMonth] = useState(today.getMonth());

    const isSingleDay = startDate === endDate;

    // Load leave types, balances, and holidays
    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            const [typesRes, balRes, holRes] = await Promise.all([
                apiClient.get('/leaves/types').catch(() => ({ data: [] })),
                apiClient.get('/leaves/balances').catch(() => ({ data: [] })),
                apiClient.get('/calendar/holidays').catch(() => ({ data: [] })),
            ]);

            const types = Array.isArray(typesRes.data) ? typesRes.data : [];
            const bals = Array.isArray(balRes.data) ? balRes.data : [];
            const hols = Array.isArray(holRes.data) ? holRes.data : [];

            setLeaveTypes(types);
            setBalances(bals);
            setHolidays(hols);

            if (types.length > 0) {
                // If route passed an initial type, use it; else first paid type
                const passedType = route?.params?.initialTypeId;
                const match = types.find((t: any) => t.id === passedType) || types[0];
                setSelectedTypeId(match.id);
            }
        } catch (err) {
            console.warn('Failed to load leave application data:', err);
        } finally {
            setLoading(false);
        }
    }, [route?.params]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Check team leaves overlap when dates change
    useEffect(() => {
        if (!startDate || !endDate) return;
        apiClient
            .get(`/calendar/team-leave-calendar?startDate=${startDate}&endDate=${endDate}`)
            .then((res) => {
                if (Array.isArray(res.data)) {
                    setTeamLeaves(res.data);
                }
            })
            .catch(() => { });
    }, [startDate, endDate]);

    // Selected leave type object & available quota
    const selectedType = useMemo(() => {
        return leaveTypes.find((lt) => lt.id === selectedTypeId) || null;
    }, [leaveTypes, selectedTypeId]);

    // Minimum allowed start date based on selected leave type's backdateDays setting
    const minAllowedStartDate = useMemo(() => {
        const today = new Date();
        const backDays = selectedType?.backdateDays != null ? Number(selectedType.backdateDays) : 0;
        const minD = new Date(today);
        minD.setDate(minD.getDate() - backDays);
        return minD.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    }, [selectedType?.backdateDays]);

    // Automatically clamp startDate and endDate if they precede minAllowedStartDate
    useEffect(() => {
        if (minAllowedStartDate && startDate < minAllowedStartDate) {
            setStartDate(minAllowedStartDate);
            if (endDate < minAllowedStartDate) {
                setEndDate(minAllowedStartDate);
            }
        }
    }, [minAllowedStartDate, startDate, endDate]);

    const availableBalance = useMemo(() => {
        if (!selectedType) return 0;
        const bal = balances.find(
            (b) => b.leaveTypeId === selectedType.id || b.leaveTypeCode === selectedType.code
        );
        if (!bal) return Number(selectedType.defaultQuota || selectedType.entitlement || 0);
        return parseFloat(String(bal.available ?? bal.remainingDays ?? bal.allocated ?? 0));
    }, [balances, selectedType]);

    // Format human-readable date, e.g. "Thu 24 Dec 2026"
    const formatDateDisplay = (dateStr: string) => {
        if (!dateStr) return '';
        try {
            const d = new Date(dateStr + 'T00:00:00');
            return d.toLocaleDateString('en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
            });
        } catch {
            return dateStr;
        }
    };

    // Calculate dynamic Day Breakdown
    const breakdown = useMemo(() => {
        if (!startDate || !endDate || startDate > endDate) {
            return { items: [], totalWorkingDays: 0, balanceAfter: availableBalance };
        }

        const items: DayBreakdownItem[] = [];
        let totalWorkingDays = 0;

        const start = new Date(startDate + 'T00:00:00');
        const end = new Date(endDate + 'T00:00:00');

        const cur = new Date(start);
        const dayList: Date[] = [];
        while (cur <= end) {
            dayList.push(new Date(cur));
            cur.setDate(cur.getDate() + 1);
        }

        const isSandwichRule = selectedType?.sandwichRule === true;

        let i = 0;
        while (i < dayList.length) {
            const d = dayList[i];
            const dStr = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
            const dayOfWeek = d.getDay(); // 0 is Sunday, 6 is Saturday
            const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

            // Check if day is a company holiday
            const matchedHoliday = holidays.find(
                (h) => h.date === dStr && (h.type === 'Holiday' || h.type === 'Optional Holiday')
            );

            const dayName = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

            if (matchedHoliday && !isSandwichRule) {
                // Official Holiday
                items.push({
                    key: dStr,
                    label: `${dayName} · ${matchedHoliday.name}`,
                    type: 'holiday',
                    count: 0,
                    badgeText: 'Holiday · 0',
                });
                i++;
            } else if (isWeekend && !isSandwichRule) {
                // If Saturday followed immediately by Sunday in the range, group them like "Sat 26 - Sun 27 Dec"
                if (dayOfWeek === 6 && i + 1 < dayList.length && dayList[i + 1].getDay() === 0) {
                    const nextD = dayList[i + 1];
                    const satName = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
                    const sunName = nextD.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
                    items.push({
                        key: `${dStr}_weekend`,
                        label: `${satName} - ${sunName}`,
                        type: 'weekend',
                        count: 0,
                        badgeText: 'Weekly off · 0',
                    });
                    i += 2;
                } else {
                    items.push({
                        key: dStr,
                        label: dayName,
                        type: 'weekend',
                        count: 0,
                        badgeText: 'Weekly off · 0',
                    });
                    i++;
                }
            } else {
                // Working day
                let dayDeduction = 1.0;

                if (isSingleDay) {
                    dayDeduction = singleDaySession === 'full' ? 1.0 : 0.5;
                } else if (i === 0) {
                    // First day of multi-day
                    dayDeduction = firstDaySession === 'full' ? 1.0 : 0.5;
                } else if (i === dayList.length - 1) {
                    // Last day of multi-day
                    dayDeduction = lastDaySession === 'full' ? 1.0 : 0.5;
                } else {
                    dayDeduction = 1.0;
                }

                totalWorkingDays += dayDeduction;
                items.push({
                    key: dStr,
                    label: dayName,
                    type: 'leave',
                    count: dayDeduction,
                    badgeText: `Leave · ${dayDeduction === 0.5 ? '0.5' : '1'}`,
                });
                i++;
            }
        }

        const balanceAfter = Math.round((availableBalance - totalWorkingDays) * 10) / 10;
        return { items, totalWorkingDays, balanceAfter };
    }, [
        startDate,
        endDate,
        holidays,
        selectedType,
        availableBalance,
        isSingleDay,
        singleDaySession,
        firstDaySession,
        lastDaySession,
    ]);

    // Conflict team members count
    const teamOverlapNotice = useMemo(() => {
        if (!teamLeaves || teamLeaves.length === 0) return null;
        // Count unique users who have leaves overlapping in range
        const overlappingUserNames = new Set<string>();
        teamLeaves.forEach((req: any) => {
            if (req.startDate <= endDate && req.endDate >= startDate) {
                if (req.user?.fullName) overlappingUserNames.add(req.user.fullName);
                else if (req.employeeName) overlappingUserNames.add(req.employeeName);
            }
        });

        const count = overlappingUserNames.size;
        if (count === 0) return null;

        const firstDateDisplay = new Date(startDate + 'T00:00:00').toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
        });

        return `${count} team member${count > 1 ? 's are' : ' is'} on leave on ${firstDateDisplay}. Your approver will see this.`;
    }, [teamLeaves, startDate, endDate]);

    // Handle Submit
    const handleSubmit = async () => {
        if (!selectedTypeId) {
            Alert.alert('Required', 'Please select a leave type');
            return;
        }
        if (!reason.trim()) {
            Alert.alert('Required', 'Please enter a reason for your leave request');
            return;
        }
        if (breakdown.totalWorkingDays <= 0) {
            Alert.alert('Invalid Range', 'Selected date range contains no working days (only holidays/weekends)');
            return;
        }

        // Validate backdate limit
        if (startDate < minAllowedStartDate) {
            const backDays = selectedType?.backdateDays != null ? Number(selectedType.backdateDays) : 0;
            Alert.alert(
                'Invalid Date',
                `${selectedType?.name || 'This leave type'} only allows backdating up to ${backDays} day(s). Earliest selectable date is ${formatDateDisplay(minAllowedStartDate)}.`
            );
            return;
        }

        if (!isUnpaid && breakdown.balanceAfter < 0) {
            Alert.alert(
                'Insufficient Balance',
                `You only have ${availableBalance} days available, but requested ${breakdown.totalWorkingDays} days. Would you like to apply as Loss of Pay (Unpaid Leave)?`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Apply as Unpaid', onPress: () => setIsUnpaid(true) },
                ]
            );
            return;
        }

        let sessionTypeStr = 'Full Day';
        if (isSingleDay) {
            sessionTypeStr =
                singleDaySession === 'first_half'
                    ? 'First Half'
                    : singleDaySession === 'second_half'
                        ? 'Second Half'
                        : 'Full Day';
        } else {
            sessionTypeStr =
                firstDaySession !== 'full' || lastDaySession !== 'full'
                    ? `Split (${firstDaySession === 'first_half' ? '1st' : firstDaySession === 'second_half' ? '2nd' : 'Full'}/${lastDaySession === 'first_half' ? '1st' : lastDaySession === 'second_half' ? '2nd' : 'Full'})`
                    : 'Full Day';
        }

        setSubmitting(true);
        try {
            const payload = {
                leaveTypeId: selectedTypeId,
                startDate,
                endDate,
                totalDays: breakdown.totalWorkingDays,
                sessionType: sessionTypeStr,
                reason: reason.trim(),
                isUnpaid,
            };

            await apiClient.post('/leaves/apply', payload);

            Alert.alert(
                'Success',
                `Leave request for ${breakdown.totalWorkingDays} day(s) submitted successfully.`,
                [
                    {
                        text: 'OK',
                        onPress: () => {
                            if (route?.params?.onSuccess) route.params.onSuccess();
                            navigation.goBack();
                        },
                    },
                ]
            );
        } catch (err: any) {
            Alert.alert('Submission Failed', err.response?.data?.message || 'Could not submit leave request.');
        } finally {
            setSubmitting(false);
        }
    };

    // Effective minimum date for the currently active date picker
    const pickerMinDate = useMemo(() => {
        if (activeDatePicker === 'to') {
            return startDate || minAllowedStartDate;
        }
        return minAllowedStartDate;
    }, [activeDatePicker, startDate, minAllowedStartDate]);

    // Check if user can navigate to previous month in calendar
    const canGoPrevMonth = useMemo(() => {
        if (!pickerMinDate) return true;
        const [minY, minM] = pickerMinDate.split('-').map(Number);
        // minM is 1-indexed, pickerMonth is 0-indexed
        if (pickerYear < minY) return false;
        if (pickerYear === minY && pickerMonth <= minM - 1) return false;
        return true;
    }, [pickerYear, pickerMonth, pickerMinDate]);

    // Calendar Picker Grid Builder
    const calendarDays = useMemo(() => {
        const firstDay = new Date(pickerYear, pickerMonth, 1).getDay();
        const daysInMonth = new Date(pickerYear, pickerMonth + 1, 0).getDate();

        const cells: ({ day: number | null; dateStr: string | null; isSelected: boolean; isDisabled: boolean })[] = [];
        for (let i = 0; i < firstDay; i++) {
            cells.push({ day: null, dateStr: null, isSelected: false, isDisabled: true });
        }
        for (let d = 1; d <= daysInMonth; d++) {
            const mStr = String(pickerMonth + 1).padStart(2, '0');
            const dStr = String(d).padStart(2, '0');
            const fullDate = `${pickerYear}-${mStr}-${dStr}`;
            const target = activeDatePicker === 'from' ? startDate : endDate;
            const isBeforeMin = pickerMinDate ? fullDate < pickerMinDate : false;
            cells.push({
                day: d,
                dateStr: fullDate,
                isSelected: fullDate === target,
                isDisabled: isBeforeMin,
            });
        }
        return cells;
    }, [pickerYear, pickerMonth, activeDatePicker, startDate, endDate, pickerMinDate]);

    const handleSelectPickerDate = (dateStr: string) => {
        if (pickerMinDate && dateStr < pickerMinDate) {
            return;
        }
        if (activeDatePicker === 'from') {
            setStartDate(dateStr);
            if (endDate < dateStr) {
                setEndDate(dateStr);
            }
        } else if (activeDatePicker === 'to') {
            if (dateStr < startDate) {
                setStartDate(dateStr);
            }
            setEndDate(dateStr);
        }
        setActiveDatePicker(null);
    };

    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    if (loading) {
        return (
            <SafeAreaView className="flex-1 bg-white items-center justify-center">
                <ActivityIndicator size="large" color="#0284c7" />
                <Text className="text-xs text-slate-500 mt-2 font-medium">Loading leave options...</Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView className="flex-1 bg-white" edges={['top', 'left', 'right']}>
            {/* Header */}
            <View className="flex-row items-center px-4 py-3.5 border-b border-slate-100 bg-white">
                <TouchableOpacity
                    className="h-9 w-9 rounded-full items-center justify-center bg-slate-50 mr-2"
                    onPress={() => navigation.goBack()}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>
                <Text className="text-lg font-extrabold text-zinc-950">Apply leave</Text>
            </View>

            <ScrollView
                className="flex-1"
                contentContainerStyle={{ padding: 18, paddingBottom: 100 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* 1. LEAVE TYPE SELECTOR */}
                <View className="mb-4">
                    <Text className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                        LEAVE TYPE *
                    </Text>
                    <TouchableOpacity
                        className={`flex-row items-center justify-between rounded-xl border px-3.5 py-3 ${
                            isDropdownOpen ? 'border-sky-600 bg-white' : 'border-slate-200 bg-slate-50/70'
                        }`}
                        onPress={() => setIsDropdownOpen(!isDropdownOpen)}
                        activeOpacity={0.8}
                    >
                        <Text className="text-[14px] font-semibold text-zinc-950">
                            {selectedType ? `${selectedType.name} (${selectedType.code})` : 'Select leave type'}
                        </Text>
                        <Text className="text-xs text-slate-400">{isDropdownOpen ? '▲' : '▼'}</Text>
                    </TouchableOpacity>

                    {/* Available Balance green subtext */}
                    <Text className="text-[12px] font-semibold text-emerald-700 mt-1.5 ml-0.5">
                        {availableBalance} days available
                    </Text>

                    {/* Dropdown Options List */}
                    {isDropdownOpen && (
                        <View className="mt-1 rounded-xl border border-slate-200 bg-white overflow-hidden shadow-lg">
                            {leaveTypes.map((lt, idx) => {
                                const isSelected = lt.id === selectedTypeId;
                                const bal = balances.find((b) => b.leaveTypeId === lt.id || b.leaveTypeCode === lt.code);
                                const quotaVal = bal?.available ?? lt.defaultQuota ?? lt.entitlement ?? 0;
                                return (
                                    <TouchableOpacity
                                        key={lt.id || idx}
                                        className={`flex-row items-center justify-between p-3.5 ${
                                            isSelected ? 'bg-sky-50' : 'bg-white'
                                        } ${idx > 0 ? 'border-t border-slate-100' : ''}`}
                                        onPress={() => {
                                            setSelectedTypeId(lt.id);
                                            setIsDropdownOpen(false);
                                        }}
                                    >
                                        <View>
                                            <Text className={`text-[13px] ${isSelected ? 'font-bold text-sky-700' : 'font-medium text-slate-800'}`}>
                                                {lt.name} ({lt.code})
                                            </Text>
                                            <Text className="text-[11px] text-slate-400 mt-0.5">
                                                {quotaVal} days available · {lt.isPaid !== false ? 'Paid' : 'Unpaid'}
                                            </Text>
                                        </View>
                                        {isSelected && <Text className="text-sm font-bold text-sky-600">✓</Text>}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}
                </View>

                {/* 2. FROM & TO DATES */}
                <View className="flex-row gap-3 mb-4">
                    <View className="flex-1">
                        <Text className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                            FROM *
                        </Text>
                        <TouchableOpacity
                            className="rounded-xl border border-slate-200 bg-white px-3 py-3 items-start"
                            onPress={() => {
                                const validStart = startDate >= minAllowedStartDate ? startDate : minAllowedStartDate;
                                const d = new Date(validStart + 'T00:00:00');
                                setPickerYear(d.getFullYear());
                                setPickerMonth(d.getMonth());
                                setActiveDatePicker('from');
                            }}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[13px] font-bold text-zinc-950">
                                {formatDateDisplay(startDate)}
                            </Text>
                        </TouchableOpacity>
                        <Text className="text-[10px] font-medium text-slate-400 mt-1 ml-0.5">
                            {selectedType?.backdateDays != null && Number(selectedType.backdateDays) > 0
                                ? `Backdate: up to ${selectedType.backdateDays}d`
                                : 'Backdating not allowed'}
                        </Text>
                    </View>

                    <View className="flex-1">
                        <Text className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                            TO *
                        </Text>
                        <TouchableOpacity
                            className="rounded-xl border border-slate-200 bg-white px-3 py-3 items-start"
                            onPress={() => {
                                const d = new Date(endDate + 'T00:00:00');
                                setPickerYear(d.getFullYear());
                                setPickerMonth(d.getMonth());
                                setActiveDatePicker('to');
                            }}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[13px] font-bold text-zinc-950">
                                {formatDateDisplay(endDate)}
                            </Text>
                        </TouchableOpacity>
                        <Text className="text-[10px] font-medium text-slate-400 mt-1 ml-0.5">
                            Min: {formatDateDisplay(startDate)}
                        </Text>
                    </View>
                </View>

                {/* 3. HALF DAY SELECTORS (SINGLE DAY VS MULTI DAY) */}
                {isSingleDay ? (
                    // SINGLE DAY: One clean session selector
                    <View className="mb-4">
                        <Text className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                            DAY SESSION
                        </Text>
                        <View className="flex-row rounded-xl bg-slate-100 p-1">
                            <TouchableOpacity
                                className={`flex-1 py-2 items-center rounded-lg ${
                                    singleDaySession === 'full' ? 'bg-white shadow-xs' : ''
                                }`}
                                onPress={() => setSingleDaySession('full')}
                            >
                                <Text className={`text-[12px] ${singleDaySession === 'full' ? 'font-bold text-zinc-950' : 'font-medium text-slate-500'}`}>
                                    Full day
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className={`flex-1 py-2 items-center rounded-lg ${
                                    singleDaySession === 'first_half' ? 'bg-white shadow-xs' : ''
                                }`}
                                onPress={() => setSingleDaySession('first_half')}
                            >
                                <Text className={`text-[12px] ${singleDaySession === 'first_half' ? 'font-bold text-zinc-950' : 'font-medium text-slate-500'}`}>
                                    1st half
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className={`flex-1 py-2 items-center rounded-lg ${
                                    singleDaySession === 'second_half' ? 'bg-white shadow-xs' : ''
                                }`}
                                onPress={() => setSingleDaySession('second_half')}
                            >
                                <Text className={`text-[12px] ${singleDaySession === 'second_half' ? 'font-bold text-zinc-950' : 'font-medium text-slate-500'}`}>
                                    2nd half
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : (
                    // MULTI DAY: First Day & Last Day selectors
                    <View className="mb-4 gap-3">
                        <View>
                            <Text className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                FIRST DAY
                            </Text>
                            <View className="flex-row rounded-xl bg-slate-100 p-1">
                                <TouchableOpacity
                                    className={`flex-1 py-2 items-center rounded-lg ${
                                        firstDaySession === 'full' ? 'bg-white shadow-xs' : ''
                                    }`}
                                    onPress={() => setFirstDaySession('full')}
                                >
                                    <Text className={`text-[12px] ${firstDaySession === 'full' ? 'font-bold text-zinc-950' : 'font-medium text-slate-500'}`}>
                                        Full day
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className={`flex-1 py-2 items-center rounded-lg ${
                                        firstDaySession === 'first_half' ? 'bg-white shadow-xs' : ''
                                    }`}
                                    onPress={() => setFirstDaySession('first_half')}
                                >
                                    <Text className={`text-[12px] ${firstDaySession === 'first_half' ? 'font-bold text-zinc-950' : 'font-medium text-slate-500'}`}>
                                        1st half
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className={`flex-1 py-2 items-center rounded-lg ${
                                        firstDaySession === 'second_half' ? 'bg-white shadow-xs' : ''
                                    }`}
                                    onPress={() => setFirstDaySession('second_half')}
                                >
                                    <Text className={`text-[12px] ${firstDaySession === 'second_half' ? 'font-bold text-zinc-950' : 'font-medium text-slate-500'}`}>
                                        2nd half
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View>
                            <Text className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                LAST DAY
                            </Text>
                            <View className="flex-row rounded-xl bg-slate-100 p-1">
                                <TouchableOpacity
                                    className={`flex-1 py-2 items-center rounded-lg ${
                                        lastDaySession === 'full' ? 'bg-white shadow-xs' : ''
                                    }`}
                                    onPress={() => setLastDaySession('full')}
                                >
                                    <Text className={`text-[12px] ${lastDaySession === 'full' ? 'font-bold text-zinc-950' : 'font-medium text-slate-500'}`}>
                                        Full day
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className={`flex-1 py-2 items-center rounded-lg ${
                                        lastDaySession === 'first_half' ? 'bg-white shadow-xs' : ''
                                    }`}
                                    onPress={() => setLastDaySession('first_half')}
                                >
                                    <Text className={`text-[12px] ${lastDaySession === 'first_half' ? 'font-bold text-zinc-950' : 'font-medium text-slate-500'}`}>
                                        1st half
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className={`flex-1 py-2 items-center rounded-lg ${
                                        lastDaySession === 'second_half' ? 'bg-white shadow-xs' : ''
                                    }`}
                                    onPress={() => setLastDaySession('second_half')}
                                >
                                    <Text className={`text-[12px] ${lastDaySession === 'second_half' ? 'font-bold text-zinc-950' : 'font-medium text-slate-500'}`}>
                                        2nd half
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                )}

                {/* 4. DAY BREAKDOWN CARD */}
                <View className="rounded-2xl border border-slate-200 bg-white p-4 mb-4 shadow-xs">
                    <View className="flex-row items-center justify-between pb-3 border-b border-slate-100">
                        <Text className="text-[14px] font-extrabold text-zinc-950">Day breakdown</Text>
                        <Text className="text-[14px] font-extrabold text-sky-700">
                            {breakdown.totalWorkingDays} {breakdown.totalWorkingDays === 1 ? 'day' : 'days'}
                        </Text>
                    </View>

                    <View className="py-2">
                        {breakdown.items.map((item) => {
                            const isLeave = item.type === 'leave';
                            const isHoliday = item.type === 'holiday';
                            return (
                                <View key={item.key} className="flex-row items-center justify-between py-2">
                                    <Text className="text-[13px] font-medium text-slate-800">
                                        {item.label}
                                    </Text>
                                    <View
                                        className={`rounded-lg px-2.5 py-1 ${
                                            isLeave
                                                ? 'bg-sky-50 border border-sky-200'
                                                : isHoliday
                                                    ? 'bg-rose-50 border border-rose-200'
                                                    : 'bg-slate-100 border border-slate-200'
                                        }`}
                                    >
                                        <Text
                                            className={`text-[11px] font-bold ${
                                                isLeave
                                                    ? 'text-sky-700'
                                                    : isHoliday
                                                        ? 'text-rose-700'
                                                        : 'text-slate-500'
                                            }`}
                                        >
                                            {item.badgeText}
                                        </Text>
                                    </View>
                                </View>
                            );
                        })}
                    </View>

                    <View className="pt-2.5 border-t border-slate-100">
                        <Text
                            className={`text-[12px] font-bold ${
                                breakdown.balanceAfter < 0 ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                        >
                            Balance after request: {breakdown.balanceAfter} days
                        </Text>
                    </View>
                </View>

                {/* 5. REASON FIELD */}
                <View className="mb-4">
                    <Text className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                        REASON *
                    </Text>
                    <View className="relative">
                        <TextInput
                            className="rounded-xl border border-slate-200 bg-white p-3.5 pb-7 text-[13px] text-zinc-950 min-h-[85px]"
                            placeholder="Explain reason for time off..."
                            placeholderTextColor="#94a3b8"
                            multiline
                            textAlignVertical="top"
                            maxLength={500}
                            value={reason}
                            onChangeText={setReason}
                        />
                        <Text className="absolute bottom-2 right-3 text-[11px] font-medium text-slate-400">
                            {reason.length}/500
                        </Text>
                    </View>
                </View>

                {/* 6. TEAM AWARENESS BANNER */}
                {teamOverlapNotice && (
                    <View className="rounded-xl bg-sky-50 border border-sky-200 p-3.5 mb-5 flex-row items-start">
                        <Text className="text-sm mr-2">ℹ️</Text>
                        <Text className="text-[12px] font-medium text-sky-900 leading-4 flex-1">
                            {teamOverlapNotice}
                        </Text>
                    </View>
                )}
            </ScrollView>

            {/* Bottom Fixed Submit Button */}
            <View className="absolute bottom-0 left-0 right-0 p-4 bg-white border-t border-slate-100">
                <TouchableOpacity
                    className="w-full rounded-xl bg-sky-700 py-3.5 items-center justify-center active:bg-sky-800"
                    onPress={handleSubmit}
                    disabled={submitting}
                >
                    {submitting ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                    ) : (
                        <Text className="text-[15px] font-bold text-white">Submit request</Text>
                    )}
                </TouchableOpacity>
            </View>

            {/* SIMPLE INLINE CALENDAR MODAL */}
            <Modal visible={!!activeDatePicker} transparent animationType="fade">
                <View className="flex-1 items-center justify-center bg-black/50 p-5">
                    <View className="w-full max-w-[340px] rounded-2xl bg-white p-4 shadow-xl">
                        {/* Target & Backdate info header */}
                        <View className="flex-row items-center justify-between pb-2 mb-2 border-b border-slate-100">
                            <Text className="text-xs font-bold text-slate-700">
                                {activeDatePicker === 'from' ? 'Select Start Date' : 'Select End Date'}
                            </Text>
                            <Text className="text-[11px] font-bold text-sky-700">
                                {activeDatePicker === 'from'
                                    ? selectedType?.backdateDays != null && Number(selectedType.backdateDays) > 0
                                        ? `Max ${selectedType.backdateDays}d backdate`
                                        : 'No backdating'
                                    : `Min: ${formatDateDisplay(startDate)}`}
                            </Text>
                        </View>

                        <View className="flex-row items-center justify-between pb-3 border-b border-slate-100">
                            <TouchableOpacity
                                className={`h-8 w-8 items-center justify-center rounded-full ${
                                    canGoPrevMonth ? 'bg-slate-100' : 'bg-slate-50 opacity-30'
                                }`}
                                disabled={!canGoPrevMonth}
                                onPress={() => {
                                    if (!canGoPrevMonth) return;
                                    if (pickerMonth === 0) {
                                        setPickerYear((y) => y - 1);
                                        setPickerMonth(11);
                                    } else {
                                        setPickerMonth((m) => m - 1);
                                    }
                                }}
                            >
                                <Text className="text-base font-bold text-zinc-800">‹</Text>
                            </TouchableOpacity>
                            <Text className="text-sm font-extrabold text-zinc-950">
                                {MONTHS[pickerMonth]} {pickerYear}
                            </Text>
                            <TouchableOpacity
                                className="h-8 w-8 items-center justify-center rounded-full bg-slate-100"
                                onPress={() => {
                                    if (pickerMonth === 11) {
                                        setPickerYear((y) => y + 1);
                                        setPickerMonth(0);
                                    } else {
                                        setPickerMonth((m) => m + 1);
                                    }
                                }}
                            >
                                <Text className="text-base font-bold text-zinc-800">›</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Weekday Row */}
                        <View className="flex-row justify-between py-2">
                            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                                <Text key={d} className="w-[38px] text-center text-[10px] font-bold text-slate-400">
                                    {d}
                                </Text>
                            ))}
                        </View>

                        {/* Days Grid */}
                        <View className="flex-row flex-wrap justify-between">
                            {calendarDays.map((c, idx) => {
                                if (c.day === null) {
                                    return <View key={`empty-${idx}`} className="h-[36px] w-[36px]" />;
                                }
                                return (
                                    <TouchableOpacity
                                        key={c.dateStr}
                                        className={`h-[36px] w-[36px] items-center justify-center rounded-full mb-1 ${
                                            c.isSelected
                                                ? 'bg-sky-600'
                                                : c.isDisabled
                                                    ? 'bg-transparent'
                                                    : 'bg-white'
                                        }`}
                                        disabled={c.isDisabled}
                                        onPress={() => c.dateStr && !c.isDisabled && handleSelectPickerDate(c.dateStr)}
                                    >
                                        <Text
                                            className={`text-[12px] ${
                                                c.isSelected
                                                    ? 'font-bold text-white'
                                                    : c.isDisabled
                                                        ? 'font-normal text-slate-300'
                                                        : 'font-semibold text-zinc-900'
                                            }`}
                                        >
                                            {c.day}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <TouchableOpacity
                            className="mt-3 py-2 items-center rounded-lg bg-slate-100"
                            onPress={() => setActiveDatePicker(null)}
                        >
                            <Text className="text-xs font-bold text-slate-600">Close</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
