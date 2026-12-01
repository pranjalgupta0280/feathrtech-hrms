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
    Switch,
    KeyboardAvoidingView,
    Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import DatePickerField from '../../components/DatePickerField';

const ALL_WEEK_DAYS = [
    { key: 'Monday', short: 'Mon' },
    { key: 'Tuesday', short: 'Tue' },
    { key: 'Wednesday', short: 'Wed' },
    { key: 'Thursday', short: 'Thu' },
    { key: 'Friday', short: 'Fri' },
    { key: 'Saturday', short: 'Sat' },
    { key: 'Sunday', short: 'Sun' },
];

interface CalendarEventItem {
    id: string;
    name: string;
    date: string;
    type: 'Holiday' | 'Optional Holiday' | 'Event' | 'Celebration' | 'Birthday' | 'Anniversary' | string;
    isMandatory?: boolean;
    description?: string;
    createdBy?: string;
}

type TabCategory = 'all' | 'offs' | 'weekly' | 'celebrations';
type CreationModalType = 'off' | 'celeb' | null;

export default function ManageCalendarEventsScreen({ navigation }: { navigation?: any }) {
    const [events, setEvents] = useState<CalendarEventItem[]>([]);
    const [weeklyOffs, setWeeklyOffs] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<TabCategory>('all');

    // Modal state
    const [modalType, setModalType] = useState<CreationModalType>(null);
    const [weeklyOffModalVisible, setWeeklyOffModalVisible] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [savingWeeklyOff, setSavingWeeklyOff] = useState(false);
    const [copyingLastYear, setCopyingLastYear] = useState(false);
    const [copyNoticeMessage, setCopyNoticeMessage] = useState<string | null>(null);

    // Form: Off / Holiday
    const [offName, setOffName] = useState('');
    const [offDate, setOffDate] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    const [offType, setOffType] = useState<'Holiday' | 'Optional Holiday'>('Holiday');
    const [offIsMandatory, setOffIsMandatory] = useState(true);
    const [offDesc, setOffDesc] = useState('');

    // Form: Birthday & Celebration
    const [celebTitle, setCelebTitle] = useState('');
    const [celebPerson, setCelebPerson] = useState('');
    const [celebDate, setCelebDate] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    const [celebType, setCelebType] = useState<'Birthday' | 'Anniversary' | 'Celebration' | 'Event'>('Birthday');
    const [celebDesc, setCelebDesc] = useState('');
    const [celebIsOff, setCelebIsOff] = useState(false);

    // Member directory for birthday / anniversary suggestions
    const [members, setMembers] = useState<any[]>([]);
    const [memberSearchFocused, setMemberSearchFocused] = useState<boolean>(false);
    const [autoFilledBadge, setAutoFilledBadge] = useState<string | null>(null);

    // Form: Weekly Recurring Off
    const [selectedWeeklyOff, setSelectedWeeklyOff] = useState<any>(null);
    const [woLocation, setWoLocation] = useState('Company Default (All Locations)');
    const [woSelectedDays, setWoSelectedDays] = useState<string[]>(['Saturday', 'Sunday']);
    const [woPatternNote, setWoPatternNote] = useState('5-Day Week (Sat & Sun off)');
    const [woEffectiveFrom, setWoEffectiveFrom] = useState('2026-01-01');
    const [woAlternateSat, setWoAlternateSat] = useState(false);

    const CELEB_BOXES = useMemo(() => [
        {
            type: 'Birthday' as const,
            icon: '🎂',
            title: 'Birthday',
            tag: 'Employee Birthday',
            activeColor: '#ec4899',
            activeBg: '#fdf2f8',
            activeBorder: '#f472b6',
        },
        {
            type: 'Anniversary' as const,
            icon: '🎉',
            title: 'Anniversary',
            tag: 'Work Anniversary',
            activeColor: '#8b5cf6',
            activeBg: '#f5f3ff',
            activeBorder: '#a78bfa',
        },
        {
            type: 'Celebration' as const,
            icon: '✨',
            title: 'Celebration',
            tag: 'Office / Festive',
            activeColor: '#d97706',
            activeBg: '#fffbeb',
            activeBorder: '#fbbf24',
        },
        {
            type: 'Event' as const,
            icon: '🎈',
            title: 'Event',
            tag: 'Company Event',
            activeColor: '#0284c7',
            activeBg: '#f0f9ff',
            activeBorder: '#38bdf8',
        },
    ], []);

    const fetchEvents = useCallback(async () => {
        try {
            setLoading(true);
            const [holidaysRes, weeklyRes, membersRes] = await Promise.all([
                apiClient.get('/calendar/holidays'),
                apiClient.get('/admin/weekly-offs').catch(() => ({ data: [] })),
                apiClient.get('/calendar/members').catch(() => apiClient.get('/admin/employees')).catch(() => ({ data: [] })),
            ]);
            if (Array.isArray(holidaysRes.data)) {
                setEvents(holidaysRes.data);
            }
            if (Array.isArray(weeklyRes.data)) {
                setWeeklyOffs(weeklyRes.data);
            }
            if (Array.isArray(membersRes.data)) {
                setMembers(membersRes.data);
            }
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to load calendar events');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchEvents();
    }, [fetchEvents]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchEvents();
    };

    // Weekly Offs Handlers
    const openAddWeeklyOff = () => {
        setSelectedWeeklyOff(null);
        setWoLocation('Company Default (All Locations)');
        setWoSelectedDays(['Saturday', 'Sunday']);
        setWoPatternNote('5-Day Week (Sat & Sun off)');
        setWoEffectiveFrom('2026-01-01');
        setWoAlternateSat(false);
        setWeeklyOffModalVisible(true);
    };

    const openEditWeeklyOff = (wo: any) => {
        setSelectedWeeklyOff(wo);
        setWoLocation(wo.location || '');
        const standardDays = Array.isArray(wo.daysOff)
            ? wo.daysOff.filter((d: string) => ALL_WEEK_DAYS.some((w) => w.key.toLowerCase() === d.toLowerCase()))
            : ['Sunday'];
        setWoSelectedDays(standardDays);
        const hasAlt = Boolean(
            wo.isAlternateSat ||
            (Array.isArray(wo.daysOff) && wo.daysOff.some((d: string) => d.includes('2nd') || d.includes('Alternate')))
        );
        setWoAlternateSat(hasAlt);
        setWoPatternNote(wo.pattern || '');
        setWoEffectiveFrom(wo.effectiveFrom || '2026-01-01');
        setWeeklyOffModalVisible(true);
    };

    const toggleWeeklyOffDay = (dayKey: string) => {
        setWoSelectedDays((prev) => {
            const next = prev.includes(dayKey) ? prev.filter((d) => d !== dayKey) : [...prev, dayKey];
            if (next.length === 0) {
                setWoPatternNote('No Weekly Off (7-Day Working)');
            } else if (next.length === 2 && next.includes('Saturday') && next.includes('Sunday')) {
                setWoPatternNote('5-Day Week (Sat & Sun off)');
            } else if (next.length === 1 && next.includes('Sunday')) {
                setWoPatternNote('6-Day Week (Sun Only off)');
            } else if (next.length === 2 && next.includes('Friday') && next.includes('Saturday')) {
                setWoPatternNote('Middle East Standard (Fri & Sat off)');
            } else {
                setWoPatternNote(`${next.join(' & ')} regular off`);
            }
            return next;
        });
    };

    const applyPreset = (preset: '5day' | '6day' | 'gulf' | 'clear') => {
        if (preset === '5day') {
            setWoSelectedDays(['Saturday', 'Sunday']);
            setWoAlternateSat(false);
            setWoPatternNote('5-Day Week (Sat & Sun off)');
        } else if (preset === '6day') {
            setWoSelectedDays(['Sunday']);
            setWoAlternateSat(false);
            setWoPatternNote('6-Day Week (Sun Only off)');
        } else if (preset === 'gulf') {
            setWoSelectedDays(['Friday', 'Saturday']);
            setWoAlternateSat(false);
            setWoPatternNote('Middle East Standard (Fri & Sat off)');
        } else if (preset === 'clear') {
            setWoSelectedDays([]);
            setWoAlternateSat(false);
            setWoPatternNote('Custom Working Schedule');
        }
    };

    const handleSaveWeeklyOff = async () => {
        if (!woLocation.trim()) {
            Alert.alert('Location Required', 'Please enter a location or scope for this weekly off rule (e.g. "Company Default").');
            return;
        }
        try {
            setSavingWeeklyOff(true);
            const daysToSave = [...woSelectedDays];
            if (woAlternateSat && !daysToSave.includes('2nd Saturday')) {
                daysToSave.push('2nd Saturday', '4th Saturday');
            }

            const payload = {
                id: selectedWeeklyOff?.id,
                location: woLocation.trim(),
                pattern: woPatternNote.trim() || `${woSelectedDays.join(' & ')} off`,
                daysOff: daysToSave,
                isAlternateSat: woAlternateSat,
                effectiveFrom: woEffectiveFrom || '2026-01-01',
            };

            const res = await apiClient.post('/admin/weekly-offs', payload);
            Alert.alert('Weekly Off Saved', res.data?.message || 'Weekly off rule updated successfully');
            setWeeklyOffModalVisible(false);
            fetchEvents();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to save weekly off rule');
        } finally {
            setSavingWeeklyOff(false);
        }
    };

    const handleDeleteWeeklyOff = (wo: any) => {
        Alert.alert(
            'Delete Weekly Off Pattern',
            `Are you sure you want to remove the weekly off rule for "${wo.location}"?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await apiClient.delete(`/admin/weekly-offs/${encodeURIComponent(wo.id || wo.location)}`);
                            fetchEvents();
                        } catch (err: any) {
                            Alert.alert('Error', err.response?.data?.message || 'Failed to delete weekly off rule');
                        }
                    },
                },
            ]
        );
    };

    // Member suggestions filter
    const memberSuggestions = useMemo(() => {
        if (!members || members.length === 0) return [];
        const q = (celebPerson || '').trim().toLowerCase();
        if (!q) {
            return members.slice(0, 6);
        }
        return members.filter((m: any) =>
            (m.fullName || '').toLowerCase().includes(q) ||
            (m.department || '').toLowerCase().includes(q) ||
            (m.email || '').toLowerCase().includes(q) ||
            (m.designation || '').toLowerCase().includes(q)
        ).slice(0, 8);
    }, [members, celebPerson]);

    // Handle selecting a member from suggestions
    const handleSelectMember = (member: any) => {
        setCelebPerson(member.fullName);
        setMemberSearchFocused(false);

        const currentYear = new Date().getFullYear();

        if (celebType === 'Birthday') {
            if (member.dateOfBirth) {
                const parts = String(member.dateOfBirth).split('-');
                if (parts.length === 3) {
                    const m = parts[1].padStart(2, '0');
                    const d = parts[2].padStart(2, '0');
                    const targetDate = `${currentYear}-${m}-${d}`;
                    setCelebDate(targetDate);

                    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                    const monthIdx = parseInt(m, 10) - 1;
                    const readableMonth = monthNames[monthIdx] || m;
                    setAutoFilledBadge(`🎂 Auto-filled birthday: ${parseInt(d, 10)} ${readableMonth}`);
                } else {
                    setCelebDate(member.dateOfBirth);
                    setAutoFilledBadge(`🎂 Auto-filled birth date: ${member.dateOfBirth}`);
                }

                if (!celebTitle || celebTitle.includes("'s Birthday")) {
                    setCelebTitle(`${member.fullName}'s Birthday`);
                }
                if (!celebDesc) {
                    setCelebDesc(`Birthday celebration for ${member.fullName}`);
                }
            } else {
                setAutoFilledBadge(`⚠️ No DOB found on file for ${member.fullName}. Please pick date manually.`);
            }
        } else if (celebType === 'Anniversary') {
            if (member.joiningDate) {
                const parts = String(member.joiningDate).split('-');
                if (parts.length === 3) {
                    const m = parts[1].padStart(2, '0');
                    const d = parts[2].padStart(2, '0');
                    const targetDate = `${currentYear}-${m}-${d}`;
                    setCelebDate(targetDate);

                    const joinYear = parseInt(parts[0], 10);
                    const years = Math.max(1, currentYear - joinYear);
                    const ordinal = (n: number) => {
                        const s = ['th', 'st', 'nd', 'rd'];
                        const v = n % 100;
                        return n + (s[(v - 20) % 10] || s[v] || s[0]);
                    };
                    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                    const monthIdx = parseInt(m, 10) - 1;
                    const readableMonth = monthNames[monthIdx] || m;
                    setAutoFilledBadge(`🎉 Auto-filled work anniversary: ${parseInt(d, 10)} ${readableMonth} (${years} yr milestone)`);

                    if (!celebTitle || celebTitle.includes('Work Anniversary')) {
                        setCelebTitle(`${member.fullName}'s ${ordinal(years)} Work Anniversary`);
                    }
                    if (!celebDesc) {
                        setCelebDesc(`Work anniversary milestone celebration for ${member.fullName} (${years} years)`);
                    }
                } else {
                    setCelebDate(member.joiningDate);
                }
            } else {
                setAutoFilledBadge(`⚠️ No joining date found on file for ${member.fullName}.`);
            }
        }
    };

    // Reusable Member Search Input with Autocomplete Dropdown
    const renderMemberSearchField = (placeholder: string, occasion: 'Birthday' | 'Anniversary') => (
        <View className="relative z-[50px] mb-[8px]">
            <View className="flex-row items-center border border-[#e4e4e7] rounded-[8px] bg-[#fafafa] px-[10px]">
                <TextInput
                    className="flex-1 py-[9px] px-[4px] text-[14px] text-[#09090b]"
                    placeholder={placeholder}
                    placeholderTextColor="#9ca3af"
                    value={celebPerson}
                    onFocus={() => setMemberSearchFocused(true)}
                    onChangeText={(text) => {
                        setCelebPerson(text);
                        setMemberSearchFocused(true);
                        if (autoFilledBadge) setAutoFilledBadge(null);
                    }}
                />
                {celebPerson.length > 0 && (
                    <TouchableOpacity
                        className="p-[4px]"
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        onPress={() => {
                            setCelebPerson('');
                            setAutoFilledBadge(null);
                            setMemberSearchFocused(true);
                        }}
                    >
                        <Text className="text-[13px] text-[#94a3b8] font-bold">✕</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Auto-filled notification badge */}
            {autoFilledBadge && (
                <View className="flex-row items-center bg-[#fdf2f8] border border-[#fbcfe8] rounded-[8px] px-[10px] py-[6px] mt-[6px] mb-[2px]">
                    <Text className="text-[12px] font-semibold text-[#be185d] flex-1">{autoFilledBadge}</Text>
                </View>
            )}

            {/* Suggestions Dropdown */}
            {memberSearchFocused && memberSuggestions.length > 0 && (
                <View className="bg-[#ffffff] rounded-[10px] border border-[#e2e8f0] mt-[4px] max-h-[220px] overflow-hidden" style={inlineStyles.suggestionsDropdown}>
                    <View className="px-[12px] py-[6px] bg-[#f8fafc] border-b border-b-[#f1f5f9] flex-row justify-between items-center">
                        <Text className="text-[10px] font-bold text-[#64748b] uppercase tracking-[0.4px]">
                            {occasion === 'Birthday' ? 'Select Member (Auto-fills Birthday)' : 'Select Member (Auto-fills Milestone)'}
                        </Text>
                        <TouchableOpacity onPress={() => setMemberSearchFocused(false)}>
                            <Text className="text-[11px] text-[#64748b] font-semibold">Close</Text>
                        </TouchableOpacity>
                    </View>
                    <ScrollView
                        className="max-h-[200px]"
                        keyboardShouldPersistTaps="handled"
                        nestedScrollEnabled
                    >
                        {memberSuggestions.map((m: any) => {
                            const initials = (m.fullName || 'U')
                                .split(' ')
                                .map((n: string) => n[0])
                                .slice(0, 2)
                                .join('')
                                .toUpperCase();

                            let dateBadge = 'No date';
                            if (occasion === 'Birthday') {
                                if (m.dateOfBirth) {
                                    const parts = String(m.dateOfBirth).split('-');
                                    if (parts.length === 3) {
                                        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                                        const mIdx = parseInt(parts[1], 10) - 1;
                                        dateBadge = `🎂 ${parseInt(parts[2], 10)} ${monthNames[mIdx] || parts[1]}`;
                                    }
                                } else {
                                    dateBadge = 'No DOB';
                                }
                            } else {
                                if (m.joiningDate) {
                                    const parts = String(m.joiningDate).split('-');
                                    if (parts.length === 3) {
                                        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                                        const mIdx = parseInt(parts[1], 10) - 1;
                                        dateBadge = `🎉 ${parseInt(parts[2], 10)} ${monthNames[mIdx] || parts[1]}`;
                                    }
                                } else {
                                    dateBadge = 'No Join Date';
                                }
                            }

                            const hasDate = occasion === 'Birthday' ? !!m.dateOfBirth : !!m.joiningDate;

                            return (
                                <TouchableOpacity
                                    key={m.id}
                                    className="flex-row items-center px-[12px] py-[10px] border-b border-b-[#f8fafc]"
                                    onPress={() => handleSelectMember(m)}
                                    activeOpacity={0.7}
                                >
                                    <View className="w-[30px] h-[30px] rounded-[15px] bg-[#fce7f3] items-center justify-center mr-[10px]">
                                        <Text className="text-[11px] font-bold text-[#db2777]">{initials}</Text>
                                    </View>
                                    <View className="flex-1 mr-[8px]">
                                        <Text className="text-[13px] font-bold text-[#0f172a]" numberOfLines={1}>{m.fullName}</Text>
                                        <Text className="text-[11px] text-[#64748b] mt-[1px]" numberOfLines={1}>
                                            {m.designation || m.department || 'Employee'}
                                        </Text>
                                    </View>
                                    <View className={["px-[8px] py-[3px] rounded-[8px] bg-[#f1f5f9]", (hasDate ? "bg-[#fdf2f8]" : '')].filter(Boolean).join(' ')}>
                                        <Text className={["text-[11px] font-semibold text-[#64748b]", (hasDate ? "text-[#db2777] font-bold" : '')].filter(Boolean).join(' ')}>
                                            {dateBadge}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                </View>
            )}
        </View>
    );

    // Quick Date Helpers
    const setQuickDate = (target: 'off' | 'celeb', daysFromNow: number) => {
        const d = new Date();
        d.setDate(d.getDate() + daysFromNow);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const str = `${y}-${m}-${day}`;
        if (target === 'off') setOffDate(str);
        else setCelebDate(str);
    };

    // Submit Company Off
    const handleSaveOff = async () => {
        if (!offName.trim()) {
            Alert.alert('Required', 'Please enter a title for the holiday / company off');
            return;
        }
        if (!offDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
            Alert.alert('Invalid Date', 'Date must be formatted as YYYY-MM-DD');
            return;
        }

        try {
            setSubmitting(true);
            const res = await apiClient.post('/calendar/holidays', {
                name: offName.trim(),
                date: offDate,
                type: offType,
                isMandatory: offIsMandatory,
                description: offDesc.trim() || undefined,
            });

            Alert.alert('Success', res.data?.message || 'Company off declared successfully');
            setModalType(null);
            setOffName('');
            setOffDesc('');
            fetchEvents();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to declare company off');
        } finally {
            setSubmitting(false);
        }
    };

    // Copy Company Offs from previous year
    const handleCopyLastYearOffs = () => {
        const currentYear = new Date().getFullYear();
        const lastYear = currentYear - 1;
        Alert.alert(
            'Copy Last Year Offs',
            `Copy company offs from last year (${lastYear}) into ${currentYear}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Copy List',
                    onPress: async () => {
                        try {
                            setCopyingLastYear(true);
                            setCopyNoticeMessage(null);
                            const res = await apiClient.post('/calendar/copy-last-year', {
                                targetYear: currentYear,
                                sourceYear: lastYear,
                            });
                            if (res.data?.success) {
                                Alert.alert('Success', res.data.message || `Copied company offs from ${lastYear}`);
                                fetchEvents();
                            } else {
                                const msg = res.data?.message || `No company offs found for last year (${lastYear}) to copy.`;
                                setCopyNoticeMessage(msg);
                                Alert.alert('Notice', msg);
                            }
                        } catch (err: any) {
                            const msg = err.response?.data?.message || `No company offs found for last year (${lastYear}) to copy.`;
                            setCopyNoticeMessage(msg);
                            Alert.alert('Notice', msg);
                        } finally {
                            setCopyingLastYear(false);
                        }
                    },
                },
            ]
        );
    };

    // Submit Celebration / Birthday / Event
    const handleSaveCelebration = async () => {
        let resolvedTitle = '';
        let resolvedDesc = celebDesc.trim();

        if (celebType === 'Event') {
            if (!celebTitle.trim()) {
                Alert.alert('Required', 'Please enter a title for the company event');
                return;
            }
            resolvedTitle = celebTitle.trim();
        } else if (celebType === 'Celebration') {
            if (!celebTitle.trim()) {
                Alert.alert('Required', 'Please enter a title for the celebration');
                return;
            }
            resolvedTitle = celebTitle.trim();
            if (celebPerson.trim()) {
                resolvedDesc = resolvedDesc
                    ? `Organized by: ${celebPerson.trim()} | ${resolvedDesc}`
                    : `Organized by: ${celebPerson.trim()}`;
            }
        } else if (celebType === 'Birthday') {
            if (!celebPerson.trim() && !celebTitle.trim()) {
                Alert.alert('Required', 'Please enter the employee name for the birthday');
                return;
            }
            resolvedTitle = celebTitle.trim() || `${celebPerson.trim()}'s Birthday`;
            if (celebPerson.trim() && !resolvedDesc) {
                resolvedDesc = `Birthday celebration for ${celebPerson.trim()}`;
            }
        } else if (celebType === 'Anniversary') {
            if (!celebPerson.trim() && !celebTitle.trim()) {
                Alert.alert('Required', 'Please enter the employee name for the work anniversary');
                return;
            }
            resolvedTitle = celebTitle.trim() || `${celebPerson.trim()}'s Work Anniversary`;
            if (celebPerson.trim() && !resolvedDesc) {
                resolvedDesc = `Work anniversary milestone for ${celebPerson.trim()}`;
            }
        }

        if (!celebDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
            Alert.alert('Invalid Date', 'Date must be formatted as YYYY-MM-DD');
            return;
        }

        try {
            setSubmitting(true);
            const res = await apiClient.post('/calendar/holidays', {
                name: resolvedTitle,
                date: celebDate,
                type: celebType,
                isMandatory: celebIsOff,
                description: resolvedDesc || undefined,
            });

            Alert.alert(
                'Success',
                res.data?.message || (celebIsOff ? `${celebType} scheduled & marked as Company Off` : `${celebType} scheduled successfully`)
            );
            setModalType(null);
            setCelebTitle('');
            setCelebPerson('');
            setCelebDesc('');
            setCelebIsOff(false);
            setAutoFilledBadge(null);
            setMemberSearchFocused(false);
            fetchEvents();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || `Failed to schedule ${celebType.toLowerCase()}`);
        } finally {
            setSubmitting(false);
        }
    };

    // Delete Event
    const handleDeleteEvent = (item: CalendarEventItem) => {
        Alert.alert(
            'Confirm Removal',
            `Remove '${item.name}' from company calendar?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            await apiClient.delete(`/calendar/holidays/${item.id}`);
                            Alert.alert('Removed', `'${item.name}' removed`);
                            fetchEvents();
                        } catch (err: any) {
                            Alert.alert('Error', err.response?.data?.message || 'Failed to remove');
                            setLoading(false);
                        }
                    },
                },
            ]
        );
    };

    // Filtered lists
    const filteredEvents = useMemo(() => {
        return events.filter((e) => {
            const isOff = ['Holiday', 'Optional Holiday'].includes(e.type);
            const isCeleb = ['Celebration', 'Birthday', 'Anniversary', 'Event'].includes(e.type);

            if (activeTab === 'offs') return isOff;
            if (activeTab === 'celebrations') return isCeleb;
            return true;
        });
    }, [events, activeTab]);

    const counts = useMemo(() => {
        let offs = 0;
        let celebs = 0;
        events.forEach((e) => {
            if (['Holiday', 'Optional Holiday'].includes(e.type)) offs++;
            if (['Celebration', 'Birthday', 'Anniversary', 'Event'].includes(e.type)) celebs++;
        });
        return { total: events.length + weeklyOffs.length, offs, celebs, weekly: weeklyOffs.length };
    }, [events, weeklyOffs]);

    const getEventBadge = (type: string) => {
        switch (type) {
            case 'Holiday':
                return { label: 'Holiday', bg: '#eff6ff', text: '#1e40af', icon: '🏛️' };
            case 'Optional Holiday':
                return { label: 'Optional Off', bg: '#f4f4f5', text: '#52525b', icon: '🗓️' };
            case 'Birthday':
                return { label: 'Birthday', bg: '#fdf2f8', text: '#9d174d', icon: '🎂' };
            case 'Anniversary':
                return { label: 'Anniversary', bg: '#fef3c7', text: '#92400e', icon: '🎉' };
            case 'Celebration':
            case 'Event':
            default:
                return { label: 'Event', bg: '#f0fdf4', text: '#166534', icon: '🎈' };
        }
    };

    const renderWeeklyOffCard = (wo: any, idx: number) => {
        const days = Array.isArray(wo.daysOff) ? wo.daysOff : [];
        return (
            <View key={wo.id || idx} className="rounded-[12px] p-[14px] mb-[10px] border" style={inlineStyles.weeklyCard}>
                <View className="flex-row items-center justify-between mb-[6px]">
                    <View className="flex-1">
                        <View className="flex-row items-center gap-[6px]">
                            <Text className="text-[15px] font-bold text-[#0f172a]">{wo.location}</Text>
                            <View className="bg-[#e0f2fe] px-[6px] py-[2px] rounded-[4px]">
                                <Text className="text-[9px] font-extrabold text-[#0369a1]">🔁 RECURRING</Text>
                            </View>
                        </View>
                        <Text className="text-[12px] text-[#64748b] mt-[2px]">{wo.pattern}</Text>
                    </View>
                    <View className="flex-row gap-[6px] items-center mt-[30px]">
                        <TouchableOpacity
                            className="bg-[#e0f2fe] px-[8px] py-[4px] rounded-[6px]"
                            onPress={() => openEditWeeklyOff(wo)}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[11px] font-bold text-[#0369a1]"> Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            className="bg-[#fee2e2] px-[8px] py-[4px] rounded-[6px]"
                            onPress={() => handleDeleteWeeklyOff(wo)}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[12px]">🗑️</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* 7-DAY VISUAL ROW */}
                <View className="flex-row gap-[5px] my-[10px]">
                    {ALL_WEEK_DAYS.map((d) => {
                        const isOff = days.some(
                            (dayName: string) => dayName.toLowerCase() === d.key.toLowerCase()
                        );
                        return (
                            <View
                                key={d.key}
                                className={["flex-1 py-[6px] rounded-[6px] items-center justify-center", (isOff ? "bg-[#fef3c7] border border-[#fde68a]" : "bg-[#f1f5f9] border border-[#e2e8f0]")].filter(Boolean).join(' ')}
                            >
                                <Text
                                    className={["text-[11px] font-extrabold", (isOff ? "text-[#92400e]" : "text-[#64748b]")].filter(Boolean).join(' ')}
                                >
                                    {d.short}
                                </Text>
                                <Text
                                    className={["text-[9px] font-bold mt-[1px]", (isOff ? "text-[#b45309]" : "text-[#94a3b8]")].filter(Boolean).join(' ')}
                                >
                                    {isOff ? 'OFF' : 'WORK'}
                                </Text>
                            </View>
                        );
                    })}
                </View>

                {/* Badges */}
                <View className="flex-row flex-wrap gap-[6px] mt-[4px]">
                    {days.map((d: string, dIdx: number) => (
                        <View key={dIdx} className={["px-[8px] py-[3px] rounded-[6px]", "bg-[#fef3c7]"].filter(Boolean).join(' ')}>
                            <Text className={["text-[11px] font-semibold", "text-[#92400e]"].filter(Boolean).join(' ')}>🗓️ {d}</Text>
                        </View>
                    ))}
                    {wo.effectiveFrom && (
                        <View className={["px-[8px] py-[3px] rounded-[6px]", "bg-[#f1f5f9]"].filter(Boolean).join(' ')}>
                            <Text className={["text-[11px] font-semibold", "text-[#475569]"].filter(Boolean).join(' ')}>Eff: {wo.effectiveFrom}</Text>
                        </View>
                    )}
                </View>
            </View>
        );
    };

    const renderEventCard = (item: CalendarEventItem) => {
        const badge = getEventBadge(item.type);
        return (
            <View key={item.id} className="rounded-[12px] p-[14px] mb-[10px] border" style={inlineStyles.eventCard}>
                <View className="flex-row items-center">
                    <View className="w-[38px] h-[38px] rounded-[19px] bg-[#f4f4f5] items-center justify-center">
                        <Text className="text-[18px]">{badge.icon}</Text>
                    </View>
                    <View className="flex-1 ml-[12px]">
                        <Text className="text-[15px] font-bold text-[#09090b]">{item.name}</Text>
                        <Text className="text-[12px] text-[#71717a] mt-[2px]">📅 {item.date}</Text>
                    </View>
                    <View className={["px-[8px] py-[4px] rounded-[6px]", ''].filter(Boolean).join(' ')} style={[undefined, { backgroundColor: badge.bg }].filter(Boolean)}>
                        <Text className={["text-[11px] font-bold", ''].filter(Boolean).join(' ')} style={[undefined, { color: badge.text }].filter(Boolean)}>
                            {badge.label}
                        </Text>
                    </View>
                </View>

                {item.description ? (
                    <Text className="text-[13px] text-[#52525b] mt-[8px] pt-[8px] border-t border-t-[#f4f4f5]">{item.description}</Text>
                ) : null}

                <View className="flex-row items-center justify-between mt-[10px] pt-[8px] border-t border-t-[#f4f4f5]">
                    <Text className="text-[11px] text-[#71717a]">
                        {item.isMandatory ? 'Mandatory Off (Closed)' : 'Non-working / Celebration'}
                    </Text>
                    <TouchableOpacity
                        className="py-[4px] px-[8px] rounded-[6px] bg-[#fef2f2]"
                        onPress={() => handleDeleteEvent(item)}
                        activeOpacity={0.7}
                    >
                        <Text className="text-[11px] font-bold text-[#b91c1c]">Remove</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView className="flex-1" style={inlineStyles.safeArea}>
            {/* Header */}
            <View className="px-[16px] py-[12px] border-b" style={inlineStyles.header}>
                <View className="flex-row items-center">
                    {navigation && (
                        <TouchableOpacity className="mr-[12px] py-[4px] px-[8px] rounded-[6px] bg-[#f4f4f5]" onPress={() => navigation.goBack()} activeOpacity={0.7}>
                            <Text className="text-[14px] font-semibold text-[#18181b]">‹ Back</Text>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text className="text-[18px] font-bold text-[#09090b]">Offs & Celebrations</Text>
                        <Text className="text-[12px] text-[#71717a] mt-[1px]">Admin Calendar Management</Text>
                    </View>
                </View>
            </View>

            {/* Quick Action Buttons */}
            <View className="flex-row py-[10px] border-b" style={inlineStyles.actionToolbar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="px-[16px] gap-[8px]">
                    <TouchableOpacity
                        className={["px-[14px] py-[10px] rounded-[8px] items-center justify-center", "bg-[#18181b]"].filter(Boolean).join(' ')}
                        onPress={() => setModalType('off')}
                        activeOpacity={0.8}
                    >
                        <Text className="text-[#ffffff] text-[13px] font-semibold">+ Declare Off</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className={["px-[14px] py-[10px] rounded-[8px] items-center justify-center", "bg-[#0284c7]"].filter(Boolean).join(' ')}
                        onPress={openAddWeeklyOff}
                        activeOpacity={0.8}
                    >
                        <Text className="text-[#ffffff] text-[13px] font-semibold">+ Weekly Off</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className={["px-[14px] py-[10px] rounded-[8px] items-center justify-center", "bg-[#f3e8ff] border border-[#d8b4fe]"].filter(Boolean).join(' ')}
                        onPress={() => {
                            setAutoFilledBadge(null);
                            setMemberSearchFocused(false);
                            setModalType('celeb');
                        }}
                        activeOpacity={0.8}
                    >
                        <Text className="text-[#6b21a8] text-[13px] font-semibold">+ Celebration</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className={["px-[14px] py-[10px] rounded-[8px] items-center justify-center", "bg-[#f0fdf4] border border-[#bbf7d0]"].filter(Boolean).join(' ')}
                        onPress={handleCopyLastYearOffs}
                        disabled={copyingLastYear}
                        activeOpacity={0.8}
                    >
                        <Text className="text-[#166534] text-[13px] font-semibold">
                            {copyingLastYear ? 'Copying...' : '📋 Copy Last Year'}
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>

            {/* Segmented Filter Tabs */}
            <View className="flex-row bg-[#f4f4f5] mx-[16px] mt-[12px] mb-[6px] rounded-[8px] p-[4px]">
                <TouchableOpacity
                    className={`flex-1 py-[8px] items-center rounded-[6px] ${activeTab === 'all' ? 'bg-[#09090b]' : ''}`}
                    style={activeTab === 'all' ? inlineStyles.tabBtnActive : undefined}
                    onPress={() => setActiveTab('all')}
                    activeOpacity={0.7}
                >
                        <Text className={`text-[12px] ${activeTab === 'all' ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525b]'}`}>
                            All ({counts.total})
                        </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    className={`flex-1 py-[8px] items-center rounded-[6px] ${activeTab === 'offs' ? 'bg-[#09090b]' : ''}`}
                    style={activeTab === 'offs' ? inlineStyles.tabBtnActive : undefined}
                    onPress={() => setActiveTab('offs')}
                    activeOpacity={0.7}
                >
                        <Text className={`text-[12px] ${activeTab === 'offs' ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525b]'}`}>
                            Offs ({counts.offs})
                        </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    className={`flex-1 py-[8px] items-center rounded-[6px] ${activeTab === 'weekly' ? 'bg-[#09090b]' : ''}`}
                    style={activeTab === 'weekly' ? inlineStyles.tabBtnActive : undefined}
                    onPress={() => setActiveTab('weekly')}
                    activeOpacity={0.7}
                >
                        <Text className={`text-[12px] ${activeTab === 'weekly' ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525b]'}`}>
                            Weekly ({counts.weekly})
                        </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    className={`flex-1 py-[8px] items-center rounded-[6px] ${activeTab === 'celebrations' ? 'bg-[#09090b]' : ''}`}
                    style={activeTab === 'celebrations' ? inlineStyles.tabBtnActive : undefined}
                    onPress={() => setActiveTab('celebrations')}
                    activeOpacity={0.7}
                >
                        <Text className={`text-[12px] ${activeTab === 'celebrations' ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525b]'}`}>
                            Celebrations ({counts.celebs})
                        </Text>
                </TouchableOpacity>
            </View>

            {/* Content List */}
            <ScrollView
                className="flex-1"
                contentContainerClassName="px-[16px] py-[12px] pb-[40px]"
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563eb" />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* On-screen Notice if no last year list or copy status */}
                {copyNoticeMessage && (
                    <View className="flex-row items-center bg-[#fef3c7] px-[14px] py-[10px] rounded-[8px] border border-[#fde68a] mb-[14px] gap-[8px]">
                        <View className="flex-row items-center gap-[8px] flex-1">
                            <Text className="text-[16px]">⚠️</Text>
                            <Text className="text-[13px] text-[#92400e] font-semibold flex-1">{copyNoticeMessage}</Text>
                        </View>
                        <TouchableOpacity onPress={() => setCopyNoticeMessage(null)}>
                            <Text className="text-[14px] text-[#92400e] font-bold px-[4px]">✕</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* Offs Tab Top Banner */}
                {activeTab === 'offs' && (
                    <View className="flex-row items-center bg-[#f8fafc] p-[12px] rounded-[10px] border border-[#e2e8f0] mb-[14px] gap-[8px]">
                        <View className="flex-1">
                            <Text className="text-[14px] font-bold text-[#0f172a]">Annual Company Offs ({counts.offs})</Text>
                            <Text className="text-[11px] text-[#64748b] mt-[2px]">Declared official holidays & public off-days</Text>
                        </View>
                        <TouchableOpacity
                            className="bg-[#18181b] px-[12px] py-[8px] rounded-[8px]"
                            onPress={handleCopyLastYearOffs}
                            disabled={copyingLastYear}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[#ffffff] text-[12px] font-bold">
                                {copyingLastYear ? 'Copying...' : '📋 Copy Last Year'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}

                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#2563eb" className="mt-[40px]" />
                ) : activeTab === 'weekly' ? (
                    weeklyOffs.length === 0 ? (
                        <View className="p-[32px] items-center rounded-[12px] border mt-[20px]" style={inlineStyles.emptyCard}>
                            <Text className="text-[36px] mb-[8px]">🗓️</Text>
                            <Text className="text-[16px] font-bold text-[#09090b] mb-[4px]">No Weekly Offs Configured</Text>
                            <Text className="text-[13px] text-[#71717a] text-center">
                                Tap "+ Weekly Off" above to declare recurring non-working days (e.g. Sat & Sun).
                            </Text>
                        </View>
                    ) : (
                        weeklyOffs.map((wo, idx) => renderWeeklyOffCard(wo, idx))
                    )
                ) : activeTab === 'all' ? (
                    counts.total === 0 ? (
                        <View className="p-[32px] items-center rounded-[12px] border mt-[20px]" style={inlineStyles.emptyCard}>
                            <Text className="text-[36px] mb-[8px]">📅</Text>
                            <Text className="text-[16px] font-bold text-[#09090b] mb-[4px]">No Entries Found</Text>
                            <Text className="text-[13px] text-[#71717a] text-center">
                                Tap above to declare a company off, weekly recurring off, or celebration.
                            </Text>
                        </View>
                    ) : (
                        <>
                            {weeklyOffs.length > 0 && (
                                <View className="mb-[16px]">
                                    <View className="mb-[8px] mt-[4px]">
                                        <Text className="text-[12px] font-extrabold text-[#64748b] tracking-[0.5px]">WEEKLY RECURRING OFFS ({weeklyOffs.length})</Text>
                                    </View>
                                    {weeklyOffs.map((wo, idx) => renderWeeklyOffCard(wo, idx))}
                                </View>
                            )}
                            {filteredEvents.length > 0 && (
                                <View>
                                    {weeklyOffs.length > 0 && (
                                        <View className="mb-[8px] mt-[4px]">
                                            <Text className="text-[12px] font-extrabold text-[#64748b] tracking-[0.5px]">CALENDAR OFFS & CELEBRATIONS ({filteredEvents.length})</Text>
                                        </View>
                                    )}
                                    {filteredEvents.map((item) => renderEventCard(item))}
                                </View>
                            )}
                        </>
                    )
                ) : filteredEvents.length === 0 ? (
                    <View className="p-[32px] items-center rounded-[12px] border mt-[20px]" style={inlineStyles.emptyCard}>
                        <Text className="text-[36px] mb-[8px]">📅</Text>
                        <Text className="text-[16px] font-bold text-[#09090b] mb-[4px]">
                            {activeTab === 'offs' ? 'No Company Offs Found' : 'No Entries Found'}
                        </Text>
                        <Text className="text-[13px] text-[#71717a] text-center">
                            {activeTab === 'offs'
                                ? 'Tap "+ Declare Off" above to declare a holiday, or copy the entire list from last year.'
                                : 'Tap above to declare a company off or add a birthday celebration.'}
                        </Text>
                        {activeTab === 'offs' && (
                            <TouchableOpacity
                                className="mt-[14px] bg-[#18181b] px-[16px] py-[10px] rounded-[8px]"
                                onPress={handleCopyLastYearOffs}
                                disabled={copyingLastYear}
                                activeOpacity={0.8}
                            >
                                <Text className="text-[#ffffff] text-[13px] font-bold">
                                    {copyingLastYear ? 'Copying...' : '📋 Copy Last Year List'}
                                </Text>
                            </TouchableOpacity>
                        )}
                    </View>
                ) : (
                    filteredEvents.map((item) => renderEventCard(item))
                )}
            </ScrollView>

            {/* MODAL 1: ADD COMPANY OFF / HOLIDAY */}
            <Modal
                visible={modalType === 'off'}
                transparent
                animationType="fade"
                onRequestClose={() => setModalType(null)}
            >
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center items-center p-[16px]"
                >
                    <View className="w-[100%] max-w-[440px] rounded-[16px] p-[20px] max-h-[90%]" style={inlineStyles.modalBox}>
                        <ScrollView
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                            contentContainerClassName="pb-[16px]"
                        >
                            <Text className="text-[18px] font-bold text-[#09090b]">Declare Company Off</Text>
                            <Text className="text-[12px] text-[#71717a] mt-[2px] mb-[14px]">Adds a public holiday or company shutdown day</Text>

                            <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">OFF / HOLIDAY TITLE *</Text>
                            <TextInput
                                className="border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]"
                                placeholder="e.g. Diwali Holiday, Founders Day Off"
                                placeholderTextColor="#9ca3af"
                                value={offName}
                                onChangeText={setOffName}
                            />

                            <DatePickerField
                                label="DATE *"
                                value={offDate}
                                onChange={setOffDate}
                                required={true}
                            />

                            {/* Quick date chips */}
                            <View className="flex-row gap-[8px] mt-[6px]">
                                <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('off', 0)}>
                                    <Text className="text-[11px] font-semibold text-[#52525b]">Today</Text>
                                </TouchableOpacity>
                                <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('off', 1)}>
                                    <Text className="text-[11px] font-semibold text-[#52525b]">Tomorrow</Text>
                                </TouchableOpacity>
                                <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('off', 7)}>
                                    <Text className="text-[11px] font-semibold text-[#52525b]">+7 Days</Text>
                                </TouchableOpacity>
                            </View>

                            <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">OFF TYPE</Text>
                            <View className="flex-row gap-[6px] mt-[4px]">
                                <TouchableOpacity
                                    className={["flex-1 py-[8px] rounded-[6px] border border-[#e4e4e7] items-center bg-[#fafafa]", (offType === 'Holiday' ? "border-[#2563eb] bg-[#eff6ff]" : '')].filter(Boolean).join(' ')}
                                    onPress={() => { setOffType('Holiday'); setOffIsMandatory(true); }}
                                >
                                    <Text className={["text-[12px] font-medium text-[#52525b]", (offType === 'Holiday' ? "text-[#1d4ed8] font-bold" : '')].filter(Boolean).join(' ')}>
                                        Mandatory Holiday
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className={["flex-1 py-[8px] rounded-[6px] border border-[#e4e4e7] items-center bg-[#fafafa]", (offType === 'Optional Holiday' ? "border-[#2563eb] bg-[#eff6ff]" : '')].filter(Boolean).join(' ')}
                                    onPress={() => { setOffType('Optional Holiday'); setOffIsMandatory(false); }}
                                >
                                    <Text className={["text-[12px] font-medium text-[#52525b]", (offType === 'Optional Holiday' ? "text-[#1d4ed8] font-bold" : '')].filter(Boolean).join(' ')}>
                                        Optional Off
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <View className="flex-row items-center justify-between mt-[12px] py-[4px]">
                                <Text className="text-[13px] font-semibold text-[#27272a]">Enforce as Mandatory Off</Text>
                                <Switch
                                    value={offIsMandatory}
                                    onValueChange={setOffIsMandatory}
                                    trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                    thumbColor={offIsMandatory ? '#2563eb' : '#f4f4f5'}
                                />
                            </View>

                            <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">DESCRIPTION / NOTE</Text>
                            <TextInput
                                className={["border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]", "h-[60px]"].filter(Boolean).join(' ')}
                                placeholder="Optional notes for employees"
                                placeholderTextColor="#9ca3af"
                                value={offDesc}
                                onChangeText={setOffDesc}
                                multiline
                            />

                            <View className="flex-row justify-end gap-[10px] mt-[20px]">
                                <TouchableOpacity
                                    className="px-[16px] py-[10px] rounded-[8px] bg-[#f4f4f5]"
                                    onPress={() => setModalType(null)}
                                    disabled={submitting}
                                >
                                    <Text className="text-[13px] font-semibold text-[#52525b]">Cancel</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className="px-[18px] py-[10px] rounded-[8px] bg-[#2563eb]"
                                    onPress={handleSaveOff}
                                    disabled={submitting}
                                >
                                    {submitting ? (
                                        <ActivityIndicator color="#ffffff" size="small" />
                                    ) : (
                                        <Text className="text-[13px] font-bold text-[#ffffff]">Declare Off</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* MODAL 2: ADD BIRTHDAY, ANNIVERSARY, CELEBRATION & EVENT */}
            <Modal
                visible={modalType === 'celeb'}
                transparent
                animationType="fade"
                onRequestClose={() => setModalType(null)}
            >
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center items-center p-[16px]"
                >
                    <View className="w-[100%] max-w-[440px] rounded-[16px] p-[20px] max-h-[90%]" style={inlineStyles.modalBox}>
                        <ScrollView
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                            contentContainerClassName="pb-[16px]"
                        >
                            <Text className="text-[18px] font-bold text-[#09090b]">Add Celebration or Event</Text>
                            <Text className="text-[12px] text-[#71717a] mt-[2px] mb-[14px]">Select category below to open its dedicated schedule form</Text>

                            {/* 4 ICON BOXES (Birthday, Anniversary, Celebration, Event) */}
                            <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">SELECT CATEGORY</Text>
                            <View className="flex-row flex-wrap gap-[10px] mb-[16px]">
                                {CELEB_BOXES.map((box) => {
                                    const isSelected = celebType === box.type;
                                    return (
                                        <TouchableOpacity
                                            key={box.type}
                                            className={`w-[48%] rounded-[12px] border-[1.5px] p-[12px] ${isSelected ? 'bg-[#09090b] border-[#09090b]' : 'bg-[#fafafa] border-[#e4e4e7]'
                                                }`}
                                            onPress={() => setCelebType(box.type)}
                                            activeOpacity={0.7}
                                        >
                                            <View className="flex-row items-center justify-between mb-[6px]">
                                                <Text className="text-[24px]">{box.icon}</Text>
                                                {isSelected && (
                                                    <View className="w-[18px] h-[18px] rounded-[9px] items-center justify-center bg-[#ffffff]">
                                                        <Text className="text-[#09090b] text-[10px] font-extrabold">✓</Text>
                                                    </View>
                                                )}
                                            </View>
                                            <Text className={`text-[14px] ${isSelected ? 'font-extrabold text-[#ffffff]' : 'font-bold text-[#18181b]'}`}>
                                                {box.title}
                                            </Text>
                                            <Text className={`text-[11px] mt-[2px] ${isSelected ? 'text-[#d4d4d8]' : 'text-[#71717a]'}`}>{box.tag}</Text>
                                        </TouchableOpacity>
                                                );
                                })}
                                            </View>

                                            {/* DEDICATED FORM 1: BIRTHDAY */}
                                            {celebType === 'Birthday' && (
                                                <View className="bg-[#f8fafc] rounded-[12px] border border-[#e2e8f0] p-[14px] mb-[12px]">
                                                    <View className="flex-row items-center gap-[10px] mb-[12px] pb-[10px] border-b border-[#e2e8f0]">
                                                        <Text className="text-[22px]">🎂</Text>
                                                        <View className="flex-1">
                                                            <Text className="text-[15px] font-extrabold text-[#0f172a]">Employee Birthday Form</Text>
                                                            <Text className="text-[11px] text-[#64748b] mt-[1px]">Record birthday greetings & party plans</Text>
                                                        </View>
                                                    </View>

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">EMPLOYEE NAME *</Text>
                                                    {renderMemberSearchField("Search member or enter name...", "Birthday")}

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">BIRTHDAY OCCASION / TITLE (OPTIONAL)</Text>
                                                    <TextInput
                                                        className="border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]"
                                                        placeholder={celebPerson.trim() ? `e.g. ${celebPerson.trim()}'s 28th Birthday` : "e.g. Neha's 28th Birthday"}
                                                        placeholderTextColor="#9ca3af"
                                                        value={celebTitle}
                                                        onChangeText={setCelebTitle}
                                                    />

                                                    <DatePickerField
                                                        label="BIRTHDAY DATE *"
                                                        value={celebDate}
                                                        onChange={setCelebDate}
                                                        required={true}
                                                    />

                                                    <View className="flex-row gap-[8px] mt-[6px]">
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 0)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">Today</Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 1)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">Tomorrow</Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 7)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">+7 Days</Text>
                                                        </TouchableOpacity>
                                                    </View>

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">CELEBRATION DETAILS / VENUE</Text>
                                                    <TextInput
                                                        className={["border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]", "h-[56px]"].filter(Boolean).join(' ')}
                                                        placeholder="e.g. Cake cutting at 4:30 PM in 4th floor cafeteria"
                                                        placeholderTextColor="#9ca3af"
                                                        value={celebDesc}
                                                        onChangeText={setCelebDesc}
                                                        multiline
                                                    />

                                                    {/* DAY OFF OPTION */}
                                                    <View className="flex-row items-center justify-between bg-[#ffffff] border-[1.5px] border-[#e2e8f0] rounded-[10px] p-[12px] mt-[14px]">
                                                        <View className="flex-1 mr-[12px]">
                                                            <View className="flex-row items-center gap-[6px]">
                                                                <Text className="text-[13px] font-bold text-[#1e293b]">Set this day as Day Off</Text>
                                                                <View className={["px-[6px] py-[2px] rounded-[4px]", (celebIsOff ? "bg-[#fee2e2]" : "bg-[#f1f5f9]")].filter(Boolean).join(' ')}>
                                                                    <Text className={["text-[9px] font-extrabold", (celebIsOff ? "text-[#dc2626]" : "text-[#64748b]")].filter(Boolean).join(' ')}>
                                                                        {celebIsOff ? 'DAY OFF' : 'WORKING DAY'}
                                                                    </Text>
                                                                </View>
                                                            </View>
                                                            <Text className="text-[11px] text-[#64748b] mt-[3px] leading-[15px]">
                                                                {celebIsOff
                                                                    ? '🏢 Office closed (Non-working day for employees)'
                                                                    : '💼 Normal working day (Celebration during office hours)'}
                                                            </Text>
                                                        </View>
                                                        <Switch
                                                            value={celebIsOff}
                                                            onValueChange={setCelebIsOff}
                                                            trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                                            thumbColor={celebIsOff ? '#2563eb' : '#f4f4f5'}
                                                        />
                                                    </View>
                                                </View>
                                            )}

                                            {/* DEDICATED FORM 2: ANNIVERSARY */}
                                            {celebType === 'Anniversary' && (
                                                <View className="bg-[#f8fafc] rounded-[12px] border border-[#e2e8f0] p-[14px] mb-[12px]">
                                                    <View className="flex-row items-center gap-[10px] mb-[12px] pb-[10px] border-b border-[#e2e8f0]">
                                                        <Text className="text-[22px]">🎉</Text>
                                                        <View className="flex-1">
                                                            <Text className="text-[15px] font-extrabold text-[#0f172a]">Work Anniversary Form</Text>
                                                            <Text className="text-[11px] text-[#64748b] mt-[1px]">Acknowledge employee service milestones</Text>
                                                        </View>
                                                    </View>

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">EMPLOYEE NAME *</Text>
                                                    {renderMemberSearchField("Search member or enter name...", "Anniversary")}

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">MILESTONE TITLE (OPTIONAL)</Text>
                                                    <TextInput
                                                        className="border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]"
                                                        placeholder={celebPerson.trim() ? `e.g. ${celebPerson.trim()}'s 3rd Work Anniversary` : "e.g. Rohan's 3rd Work Anniversary"}
                                                        placeholderTextColor="#9ca3af"
                                                        value={celebTitle}
                                                        onChangeText={setCelebTitle}
                                                    />

                                                    <DatePickerField
                                                        label="ANNIVERSARY DATE *"
                                                        value={celebDate}
                                                        onChange={setCelebDate}
                                                        required={true}
                                                    />

                                                    <View className="flex-row gap-[8px] mt-[6px]">
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 0)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">Today</Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 1)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">Tomorrow</Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 7)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">+7 Days</Text>
                                                        </TouchableOpacity>
                                                    </View>

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">CELEBRATION DETAILS / MEMENTO PLAN</Text>
                                                    <TextInput
                                                        className={["border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]", "h-[56px]"].filter(Boolean).join(' ')}
                                                        placeholder="e.g. Team lunch and loyalty badge presentation"
                                                        placeholderTextColor="#9ca3af"
                                                        value={celebDesc}
                                                        onChangeText={setCelebDesc}
                                                        multiline
                                                    />

                                                    {/* DAY OFF OPTION */}
                                                    <View className="flex-row items-center justify-between bg-[#ffffff] border-[1.5px] border-[#e2e8f0] rounded-[10px] p-[12px] mt-[14px]">
                                                        <View className="flex-1 mr-[12px]">
                                                            <View className="flex-row items-center gap-[6px]">
                                                                <Text className="text-[13px] font-bold text-[#1e293b]">Set this day as Day Off</Text>
                                                                <View className={["px-[6px] py-[2px] rounded-[4px]", (celebIsOff ? "bg-[#fee2e2]" : "bg-[#f1f5f9]")].filter(Boolean).join(' ')}>
                                                                    <Text className={["text-[9px] font-extrabold", (celebIsOff ? "text-[#dc2626]" : "text-[#64748b]")].filter(Boolean).join(' ')}>
                                                                        {celebIsOff ? 'DAY OFF' : 'WORKING DAY'}
                                                                    </Text>
                                                                </View>
                                                            </View>
                                                            <Text className="text-[11px] text-[#64748b] mt-[3px] leading-[15px]">
                                                                {celebIsOff
                                                                    ? '🏢 Office closed (Non-working day for employees)'
                                                                    : '💼 Normal working day (Celebration during office hours)'}
                                                            </Text>
                                                        </View>
                                                        <Switch
                                                            value={celebIsOff}
                                                            onValueChange={setCelebIsOff}
                                                            trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                                            thumbColor={celebIsOff ? '#2563eb' : '#f4f4f5'}
                                                        />
                                                    </View>
                                                </View>
                                            )}

                                            {/* DEDICATED FORM 3: CELEBRATION */}
                                            {celebType === 'Celebration' && (
                                                <View className="bg-[#f8fafc] rounded-[12px] border border-[#e2e8f0] p-[14px] mb-[12px]">
                                                    <View className="flex-row items-center gap-[10px] mb-[12px] pb-[10px] border-b border-[#e2e8f0]">
                                                        <Text className="text-[22px]">✨</Text>
                                                        <View className="flex-1">
                                                            <Text className="text-[15px] font-extrabold text-[#0f172a]">Office Celebration Form</Text>
                                                            <Text className="text-[11px] text-[#64748b] mt-[1px]">Festivals, team achievements & parties</Text>
                                                        </View>
                                                    </View>

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">CELEBRATION TITLE / OCCASION *</Text>
                                                    <TextInput
                                                        className="border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]"
                                                        placeholder="e.g. Diwali Fiesta, Product Launch Bash, Holi Gathering"
                                                        placeholderTextColor="#9ca3af"
                                                        value={celebTitle}
                                                        onChangeText={setCelebTitle}
                                                    />

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">ORGANIZING TEAM / HOST (OPTIONAL)</Text>
                                                    <TextInput
                                                        className="border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]"
                                                        placeholder="e.g. HR Team, Culture Committee, Engineering Guild"
                                                        placeholderTextColor="#9ca3af"
                                                        value={celebPerson}
                                                        onChangeText={setCelebPerson}
                                                    />

                                                    <DatePickerField
                                                        label="CELEBRATION DATE *"
                                                        value={celebDate}
                                                        onChange={setCelebDate}
                                                        required={true}
                                                    />

                                                    <View className="flex-row gap-[8px] mt-[6px]">
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 0)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">Today</Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 1)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">Tomorrow</Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 7)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">+7 Days</Text>
                                                        </TouchableOpacity>
                                                    </View>

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">DETAILS & VENUE</Text>
                                                    <TextInput
                                                        className={["border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]", "h-[56px]"].filter(Boolean).join(' ')}
                                                        placeholder="e.g. Sweets distribution, games and gifts in Main Cafeteria"
                                                        placeholderTextColor="#9ca3af"
                                                        value={celebDesc}
                                                        onChangeText={setCelebDesc}
                                                        multiline
                                                    />

                                                    {/* DAY OFF OPTION */}
                                                    <View className="flex-row items-center justify-between bg-[#ffffff] border-[1.5px] border-[#e2e8f0] rounded-[10px] p-[12px] mt-[14px]">
                                                        <View className="flex-1 mr-[12px]">
                                                            <View className="flex-row items-center gap-[6px]">
                                                                <Text className="text-[13px] font-bold text-[#1e293b]">Set this day as Day Off</Text>
                                                                <View className={["px-[6px] py-[2px] rounded-[4px]", (celebIsOff ? "bg-[#fee2e2]" : "bg-[#f1f5f9]")].filter(Boolean).join(' ')}>
                                                                    <Text className={["text-[9px] font-extrabold", (celebIsOff ? "text-[#dc2626]" : "text-[#64748b]")].filter(Boolean).join(' ')}>
                                                                        {celebIsOff ? 'DAY OFF' : 'WORKING DAY'}
                                                                    </Text>
                                                                </View>
                                                            </View>
                                                            <Text className="text-[11px] text-[#64748b] mt-[3px] leading-[15px]">
                                                                {celebIsOff
                                                                    ? 'Office closed (Non-working day for employees)'
                                                                    : 'Normal working day (Celebration during office hours)'}
                                                            </Text>
                                                        </View>
                                                        <Switch
                                                            value={celebIsOff}
                                                            onValueChange={setCelebIsOff}
                                                            trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                                            thumbColor={celebIsOff ? '#2563eb' : '#f4f4f5'}
                                                        />
                                                    </View>
                                                </View>
                                            )}

                                            {/* DEDICATED FORM 4: EVENT (NO EMPLOYEE NAME) */}
                                            {celebType === 'Event' && (
                                                <View className="bg-[#f8fafc] rounded-[12px] border border-[#e2e8f0] p-[14px] mb-[12px]">
                                                    <View className="flex-row items-center gap-[10px] mb-[12px] pb-[10px] border-b border-[#e2e8f0]">
                                                        <Text className="text-[22px]">🎈</Text>
                                                        <View className="flex-1">
                                                            <Text className="text-[15px] font-extrabold text-[#0f172a]">Company Event Form</Text>
                                                            <Text className="text-[11px] text-[#64748b] mt-[1px]">Town halls, summits, hackathons & all-hands</Text>
                                                        </View>
                                                    </View>

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">EVENT TITLE *</Text>
                                                    <TextInput
                                                        className="border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]"
                                                        placeholder="e.g. Annual Tech Summit 2026, Q4 All-Hands Townhall"
                                                        placeholderTextColor="#9ca3af"
                                                        value={celebTitle}
                                                        onChangeText={setCelebTitle}
                                                    />

                                                    <DatePickerField
                                                        label="EVENT DATE *"
                                                        value={celebDate}
                                                        onChange={setCelebDate}
                                                        required={true}
                                                    />

                                                    <View className="flex-row gap-[8px] mt-[6px]">
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 0)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">Today</Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 1)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">Tomorrow</Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity className="px-[10px] py-[4px] rounded-[14px] bg-[#f4f4f5]" onPress={() => setQuickDate('celeb', 7)}>
                                                            <Text className="text-[11px] font-semibold text-[#52525b]">+7 Days</Text>
                                                        </TouchableOpacity>
                                                    </View>

                                                    <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">VENUE / MEETING LINK / AGENDA</Text>
                                                    <TextInput
                                                        className={["border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]", "h-[56px]"].filter(Boolean).join(' ')}
                                                        placeholder="e.g. 5th Floor Auditorium or https://meet.google.com/xyz"
                                                        placeholderTextColor="#9ca3af"
                                                        value={celebDesc}
                                                        onChangeText={setCelebDesc}
                                                        multiline
                                                    />

                                                    {/* DAY OFF OPTION */}
                                                    <View className="flex-row items-center justify-between bg-[#ffffff] border-[1.5px] border-[#e2e8f0] rounded-[10px] p-[12px] mt-[14px]">
                                                        <View className="flex-1 mr-[12px]">
                                                            <View className="flex-row items-center gap-[6px]">
                                                                <Text className="text-[13px] font-bold text-[#1e293b]">Set this day as Day Off</Text>
                                                                <View className={["px-[6px] py-[2px] rounded-[4px]", (celebIsOff ? "bg-[#fee2e2]" : "bg-[#f1f5f9]")].filter(Boolean).join(' ')}>
                                                                    <Text className={["text-[9px] font-extrabold", (celebIsOff ? "text-[#dc2626]" : "text-[#64748b]")].filter(Boolean).join(' ')}>
                                                                        {celebIsOff ? 'DAY OFF' : 'WORKING DAY'}
                                                                    </Text>
                                                                </View>
                                                            </View>
                                                            <Text className="text-[11px] text-[#64748b] mt-[3px] leading-[15px]">
                                                                {celebIsOff
                                                                    ? '🏢 Office closed (Non-working day for employees)'
                                                                    : '💼 Normal working day (Celebration during office hours)'}
                                                            </Text>
                                                        </View>
                                                        <Switch
                                                            value={celebIsOff}
                                                            onValueChange={setCelebIsOff}
                                                            trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                                            thumbColor={celebIsOff ? '#2563eb' : '#f4f4f5'}
                                                        />
                                                    </View>
                                                </View>
                                            )}

                                            {/* MODAL ACTIONS */}
                                            <View className="flex-row justify-end gap-[10px] mt-[20px]">
                                                <TouchableOpacity
                                                    className="px-[16px] py-[10px] rounded-[8px] bg-[#f4f4f5]"
                                                    onPress={() => setModalType(null)}
                                                    disabled={submitting}
                                                >
                                                    <Text className="text-[13px] font-semibold text-[#52525b]">Cancel</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    className={["px-[18px] py-[10px] rounded-[8px] bg-[#2563eb]", "bg-[#7c3aed]"].filter(Boolean).join(' ')}
                                                    onPress={handleSaveCelebration}
                                                    disabled={submitting}
                                                >
                                                    {submitting ? (
                                                        <ActivityIndicator color="#ffffff" size="small" />
                                                    ) : (
                                                        <Text className="text-[13px] font-bold text-[#ffffff]">
                                                            Save {celebType} {celebIsOff ? '(Day Off)' : ''}
                                                        </Text>
                                                    )}
                                                </TouchableOpacity>
                                            </View>
                                        </ScrollView>
                    </View>
                        </KeyboardAvoidingView>
                    </Modal>

                    {/* MODAL 3: CONFIGURE REGULAR WEEKLY OFF */}
                    <Modal
                        visible={weeklyOffModalVisible}
                        transparent
                        animationType="fade"
                        onRequestClose={() => setWeeklyOffModalVisible(false)}
                    >
                        <KeyboardAvoidingView
                            className="flex-1"
                            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                        >
                            <View className="flex-1 bg-[rgba(0,0,0,0.5)] justify-center items-center p-[16px]">
                                <View className="w-[100%] max-w-[440px] rounded-[16px] p-[20px] max-h-[90%]" style={inlineStyles.modalBox}>
                                    <View className="flex-row justify-between items-start mb-[12px]">
                                        <View className="flex-1">
                                            <Text className="text-[18px] font-bold text-[#09090b]">
                                                {selectedWeeklyOff ? 'Edit Weekly Off Pattern' : 'Configure Weekly Off'}
                                            </Text>
                                            <Text className="text-[12px] text-[#71717a] mt-[2px] mb-[14px]">
                                                Select any days from Monday to Sunday as non-working weekly offs
                                            </Text>
                                        </View>
                                        <TouchableOpacity onPress={() => setWeeklyOffModalVisible(false)} className="p-[4px]">
                                            <Text className="text-[18px] text-[#64748b] font-bold">✕</Text>
                                        </TouchableOpacity>
                                    </View>

                                    <ScrollView className="max-h-[460px]" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                                        {/* Location / Scope */}
                                        <Text className="text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase">LOCATION / SCOPE *</Text>
                                        <TextInput
                                            className="border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]"
                                            placeholder="e.g. Company Default (All Locations) or Noida"
                                            placeholderTextColor="#9ca3af"
                                            value={woLocation}
                                            onChangeText={setWoLocation}
                                        />

                                        {/* Quick Presets */}
                                        <Text className={["text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase", "mt-[12px]"].filter(Boolean).join(' ')}>QUICK PRESETS</Text>
                                        <View className="flex-row flex-wrap gap-[6px] mb-[10px]">
                                            <TouchableOpacity className="bg-[#f1f5f9] border border-[#cbd5e1] px-[9px] py-[5px] rounded-[6px]" onPress={() => applyPreset('5day')}>
                                                <Text className="text-[11px] font-semibold text-[#334155]">⚡ Sat & Sun (5-Day)</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity className="bg-[#f1f5f9] border border-[#cbd5e1] px-[9px] py-[5px] rounded-[6px]" onPress={() => applyPreset('6day')}>
                                                <Text className="text-[11px] font-semibold text-[#334155]">⚡ Sun Only (6-Day)</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity className="bg-[#f1f5f9] border border-[#cbd5e1] px-[9px] py-[5px] rounded-[6px]" onPress={() => applyPreset('gulf')}>
                                                <Text className="text-[11px] font-semibold text-[#334155]">⚡ Fri & Sat</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity className="bg-[#f1f5f9] border border-[#cbd5e1] px-[9px] py-[5px] rounded-[6px]" onPress={() => applyPreset('clear')}>
                                                <Text className="text-[11px] font-semibold text-[#334155]">Clear All</Text>
                                            </TouchableOpacity>
                                        </View>

                                        {/* 7 Days Toggle Buttons (Monday to Sunday) */}
                                        <Text className={["text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase", "mt-[14px]"].filter(Boolean).join(' ')}>
                                            SELECT WEEKLY OFF DAYS (MONDAY TO SUNDAY)
                                        </Text>
                                        <View className="flex-row gap-[5px] mb-[10px]">
                                            {ALL_WEEK_DAYS.map((d) => {
                                                const isSelected = woSelectedDays.includes(d.key);
                                                return (
                                                    <TouchableOpacity
                                                        key={d.key}
                                                        className={`flex-1 py-[8px] rounded-[8px] items-center justify-center border ${isSelected ? 'bg-[#09090b] border-[#09090b]' : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                                            }`}
                                                        onPress={() => toggleWeeklyOffDay(d.key)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text
                                                            className={`text-[12px] font-extrabold ${isSelected ? 'text-[#ffffff]' : 'text-[#18181b]'}`}
                                                        >
                                                            {d.short}
                                                        </Text>
                                                        <Text
                                                            className={`text-[9px] font-bold mt-[2px] ${isSelected ? 'text-[#d4d4d8]' : 'text-[#71717a]'}`}
                                                        >
                                                            {isSelected ? '✓ OFF' : 'WORK'}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>

                                        {/* Summary Box */}
                                        <View className="bg-[#f0f9ff] border border-[#bae6fd] p-[10px] rounded-[8px] mb-[12px]">
                                            <Text className="text-[12px] font-bold text-[#0369a1]">
                                                📋 Selected: {woSelectedDays.length === 0 ? 'No Weekly Off' : woSelectedDays.join(', ')}
                                            </Text>
                                            <Text className="text-[11px] text-[#0284c7] mt-[2px]">
                                                {woSelectedDays.length} off day(s) · {7 - woSelectedDays.length} working day(s) per week
                                            </Text>
                                        </View>

                                        {/* Alternate Saturdays Switch */}
                                        <View className="flex-row items-center justify-between bg-[#f8fafc] border border-[#e2e8f0] p-[12px] rounded-[8px] mb-[12px]">
                                            <View className="flex-1 mr-[8px]">
                                                <Text className="text-[13px] font-bold text-[#1e293b]">Alternate Saturdays Off</Text>
                                                <Text className="text-[11px] text-[#64748b] mt-[2px]">Declare 2nd & 4th Saturdays of every month as off</Text>
                                            </View>
                                            <Switch
                                                value={woAlternateSat}
                                                onValueChange={setWoAlternateSat}
                                                trackColor={{ false: '#e2e8f0', true: '#0284c7' }}
                                                thumbColor="#ffffff"
                                            />
                                        </View>

                                        {/* Pattern Title / Note */}
                                        <Text className={["text-[11px] font-bold text-[#52525b] mb-[4px] mt-[8px] uppercase", "mt-[12px]"].filter(Boolean).join(' ')}>SCHEDULE TITLE / PATTERN NOTE</Text>
                                        <TextInput
                                            className="border border-[#e4e4e7] rounded-[8px] px-[12px] py-[9px] text-[14px] text-[#09090b] bg-[#fafafa]"
                                            placeholder="e.g. 5-Day Week (Sat & Sun off)"
                                            placeholderTextColor="#9ca3af"
                                            value={woPatternNote}
                                            onChangeText={setWoPatternNote}
                                        />

                                        {/* Effective Date */}
                                        <DatePickerField
                                            label="EFFECTIVE FROM DATE"
                                            value={woEffectiveFrom}
                                            onChange={setWoEffectiveFrom}
                                        />
                                    </ScrollView>

                                    <View className={["flex-row justify-end gap-[10px] mt-[20px]", "mt-[14px]"].filter(Boolean).join(' ')}>
                                        <TouchableOpacity
                                            className="px-[16px] py-[10px] rounded-[8px] bg-[#f4f4f5]"
                                            onPress={() => setWeeklyOffModalVisible(false)}
                                            disabled={savingWeeklyOff}
                                        >
                                            <Text className="text-[13px] font-semibold text-[#52525b]">Cancel</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            className={["px-[18px] py-[10px] rounded-[8px] bg-[#2563eb]", "bg-[#0284c7]", (savingWeeklyOff ? "opacity-[0.7px]" : '')].filter(Boolean).join(' ')}
                                            onPress={handleSaveWeeklyOff}
                                            disabled={savingWeeklyOff}
                                        >
                                            {savingWeeklyOff ? (
                                                <ActivityIndicator size="small" color="#ffffff" />
                                            ) : (
                                                <Text className="text-[13px] font-bold text-[#ffffff]">Save Weekly Off</Text>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            </View>
                        </KeyboardAvoidingView>
                    </Modal>
                </SafeAreaView>
                );
}

                const inlineStyles: Record<string, any> = {
                    "safeArea": {backgroundColor: colors.background },
                "header": {backgroundColor: colors.surface, borderColor: colors.border },
                "actionToolbar": {backgroundColor: colors.surface, borderColor: colors.border },
                "tabBtnActive": {shadowColor: '#000', shadowOpacity: 0.05, shadowOffset: {width: 0, height: 1 }, shadowRadius: 2, elevation: 1 },
                "emptyCard": {backgroundColor: colors.surface, borderColor: colors.border },
                "eventCard": {backgroundColor: colors.surface, borderColor: colors.border },
                "modalBox": {backgroundColor: colors.surface },
                "weeklyCard": {backgroundColor: colors.surface, borderColor: colors.border },
                "suggestionsDropdown": {shadowColor: '#0f172a', shadowOffset: {width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 6 }
};