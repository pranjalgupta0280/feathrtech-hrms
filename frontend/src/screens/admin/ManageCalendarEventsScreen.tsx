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
    Switch,
    KeyboardAvoidingView,
    Platform,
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
        <View style={styles.searchMemberWrapper}>
            <View style={styles.inputWithIconBox}>
                <TextInput
                    style={styles.inputWithIcon}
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
                        style={styles.clearBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        onPress={() => {
                            setCelebPerson('');
                            setAutoFilledBadge(null);
                            setMemberSearchFocused(true);
                        }}
                    >
                        <Text style={styles.clearBtnText}>✕</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Auto-filled notification badge */}
            {autoFilledBadge && (
                <View style={styles.autoFillSuccessBanner}>
                    <Text style={styles.autoFillSuccessText}>{autoFilledBadge}</Text>
                </View>
            )}

            {/* Suggestions Dropdown */}
            {memberSearchFocused && memberSuggestions.length > 0 && (
                <View style={styles.suggestionsDropdown}>
                    <View style={styles.suggestionsHeader}>
                        <Text style={styles.suggestionsHeaderText}>
                            {occasion === 'Birthday' ? 'Select Member (Auto-fills Birthday)' : 'Select Member (Auto-fills Milestone)'}
                        </Text>
                        <TouchableOpacity onPress={() => setMemberSearchFocused(false)}>
                            <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>Close</Text>
                        </TouchableOpacity>
                    </View>
                    <ScrollView
                        style={{ maxHeight: 200 }}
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
                                    style={styles.suggestionRow}
                                    onPress={() => handleSelectMember(m)}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.suggestionAvatar}>
                                        <Text style={styles.suggestionAvatarText}>{initials}</Text>
                                    </View>
                                    <View style={{ flex: 1, marginRight: 8 }}>
                                        <Text style={styles.suggestionName} numberOfLines={1}>{m.fullName}</Text>
                                        <Text style={styles.suggestionSub} numberOfLines={1}>
                                            {m.designation || m.department || 'Employee'}
                                        </Text>
                                    </View>
                                    <View style={[styles.suggestionBadge, hasDate ? styles.suggestionBadgeActive : null]}>
                                        <Text style={[styles.suggestionBadgeText, hasDate ? styles.suggestionBadgeTextActive : null]}>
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
            <View key={wo.id || idx} style={styles.weeklyCard}>
                <View style={styles.cardHeaderRow}>
                    <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={styles.weeklyCardTitle}>{wo.location}</Text>
                            <View style={styles.recurringBadge}>
                                <Text style={styles.recurringBadgeText}>🔁 RECURRING</Text>
                            </View>
                        </View>
                        <Text style={styles.weeklyCardSub}>{wo.pattern}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 30 }}>
                        <TouchableOpacity
                            style={styles.editPillBtn}
                            onPress={() => openEditWeeklyOff(wo)}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.editPillBtnText}> Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.deletePillBtn}
                            onPress={() => handleDeleteWeeklyOff(wo)}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.deletePillBtnText}>🗑️</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* 7-DAY VISUAL ROW */}
                <View style={styles.sevenDayRow}>
                    {ALL_WEEK_DAYS.map((d) => {
                        const isOff = days.some(
                            (dayName: string) => dayName.toLowerCase() === d.key.toLowerCase()
                        );
                        return (
                            <View
                                key={d.key}
                                style={[
                                    styles.dayDisplayPill,
                                    isOff ? styles.dayDisplayPillOff : styles.dayDisplayPillWork,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.dayDisplayDayText,
                                        isOff ? styles.dayDisplayDayTextOff : styles.dayDisplayDayTextWork,
                                    ]}
                                >
                                    {d.short}
                                </Text>
                                <Text
                                    style={[
                                        styles.dayDisplayStatusText,
                                        isOff ? styles.dayDisplayStatusTextOff : styles.dayDisplayStatusTextWork,
                                    ]}
                                >
                                    {isOff ? 'OFF' : 'WORK'}
                                </Text>
                            </View>
                        );
                    })}
                </View>

                {/* Badges */}
                <View style={styles.badgeRow}>
                    {days.map((d: string, dIdx: number) => (
                        <View key={dIdx} style={[styles.metaChip, { backgroundColor: '#fef3c7' }]}>
                            <Text style={[styles.metaChipText, { color: '#92400e' }]}>🗓️ {d}</Text>
                        </View>
                    ))}
                    {wo.effectiveFrom && (
                        <View style={[styles.metaChip, { backgroundColor: '#f1f5f9' }]}>
                            <Text style={[styles.metaChipText, { color: '#475569' }]}>Eff: {wo.effectiveFrom}</Text>
                        </View>
                    )}
                </View>
            </View>
        );
    };

    const renderEventCard = (item: CalendarEventItem) => {
        const badge = getEventBadge(item.type);
        return (
            <View key={item.id} style={styles.eventCard}>
                <View style={styles.cardHeader}>
                    <View style={styles.iconCircle}>
                        <Text style={styles.iconEmoji}>{badge.icon}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={styles.eventName}>{item.name}</Text>
                        <Text style={styles.eventDate}>📅 {item.date}</Text>
                    </View>
                    <View style={[styles.typeBadge, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.typeBadgeText, { color: badge.text }]}>
                            {badge.label}
                        </Text>
                    </View>
                </View>

                {item.description ? (
                    <Text style={styles.eventDesc}>{item.description}</Text>
                ) : null}

                <View style={styles.cardFooter}>
                    <Text style={styles.mandateNotice}>
                        {item.isMandatory ? 'Mandatory Off (Closed)' : 'Non-working / Celebration'}
                    </Text>
                    <TouchableOpacity
                        style={styles.removeBtn}
                        onPress={() => handleDeleteEvent(item)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.removeBtnText}>Remove</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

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
                        <Text style={styles.headerTitle}>Offs & Celebrations</Text>
                        <Text style={styles.headerSub}>Admin Calendar Management</Text>
                    </View>
                </View>
            </View>

            {/* Quick Action Buttons */}
            <View style={styles.actionToolbar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actionScrollContent}>
                    <TouchableOpacity
                        style={[styles.actionBtn, styles.actionBtnPrimary]}
                        onPress={() => setModalType('off')}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.actionBtnPrimaryText}>+ Declare Off</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.actionBtn, styles.actionBtnWeekly]}
                        onPress={openAddWeeklyOff}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.actionBtnWeeklyText}>+ Weekly Off</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.actionBtn, styles.actionBtnSecondary]}
                        onPress={() => {
                            setAutoFilledBadge(null);
                            setMemberSearchFocused(false);
                            setModalType('celeb');
                        }}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.actionBtnSecondaryText}>+ Celebration</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.actionBtn, styles.actionBtnCopy]}
                        onPress={handleCopyLastYearOffs}
                        disabled={copyingLastYear}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.actionBtnCopyText}>
                            {copyingLastYear ? 'Copying...' : '📋 Copy Last Year'}
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>

            {/* Segmented Filter Tabs */}
            <View style={styles.tabsRow}>
                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'all' && styles.tabBtnActive]}
                    onPress={() => setActiveTab('all')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>
                        All ({counts.total})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'offs' && styles.tabBtnActive]}
                    onPress={() => setActiveTab('offs')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'offs' && styles.tabTextActive]}>
                        Offs ({counts.offs})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'weekly' && styles.tabBtnActive]}
                    onPress={() => setActiveTab('weekly')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'weekly' && styles.tabTextActive]}>
                        Weekly ({counts.weekly})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'celebrations' && styles.tabBtnActive]}
                    onPress={() => setActiveTab('celebrations')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'celebrations' && styles.tabTextActive]}>
                        Celebrations ({counts.celebs})
                    </Text>
                </TouchableOpacity>
            </View>

            {/* Content List */}
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563eb" />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* On-screen Notice if no last year list or copy status */}
                {copyNoticeMessage && (
                    <View style={styles.copyNoticeBanner}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                            <Text style={styles.copyNoticeIcon}>⚠️</Text>
                            <Text style={styles.copyNoticeText}>{copyNoticeMessage}</Text>
                        </View>
                        <TouchableOpacity onPress={() => setCopyNoticeMessage(null)}>
                            <Text style={styles.copyNoticeClose}>✕</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* Offs Tab Top Banner */}
                {activeTab === 'offs' && (
                    <View style={styles.offsHeaderBar}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.offsHeaderTitle}>Annual Company Offs ({counts.offs})</Text>
                            <Text style={styles.offsHeaderSub}>Declared official holidays & public off-days</Text>
                        </View>
                        <TouchableOpacity
                            style={styles.copyLastYearPill}
                            onPress={handleCopyLastYearOffs}
                            disabled={copyingLastYear}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.copyLastYearPillText}>
                                {copyingLastYear ? 'Copying...' : '📋 Copy Last Year'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}

                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 40 }} />
                ) : activeTab === 'weekly' ? (
                    weeklyOffs.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyIcon}>🗓️</Text>
                            <Text style={styles.emptyTitle}>No Weekly Offs Configured</Text>
                            <Text style={styles.emptySub}>
                                Tap "+ Weekly Off" above to declare recurring non-working days (e.g. Sat & Sun).
                            </Text>
                        </View>
                    ) : (
                        weeklyOffs.map((wo, idx) => renderWeeklyOffCard(wo, idx))
                    )
                ) : activeTab === 'all' ? (
                    counts.total === 0 ? (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyIcon}>📅</Text>
                            <Text style={styles.emptyTitle}>No Entries Found</Text>
                            <Text style={styles.emptySub}>
                                Tap above to declare a company off, weekly recurring off, or celebration.
                            </Text>
                        </View>
                    ) : (
                        <>
                            {weeklyOffs.length > 0 && (
                                <View style={{ marginBottom: 16 }}>
                                    <View style={styles.sectionHeaderRow}>
                                        <Text style={styles.sectionHeading}>WEEKLY RECURRING OFFS ({weeklyOffs.length})</Text>
                                    </View>
                                    {weeklyOffs.map((wo, idx) => renderWeeklyOffCard(wo, idx))}
                                </View>
                            )}
                            {filteredEvents.length > 0 && (
                                <View>
                                    {weeklyOffs.length > 0 && (
                                        <View style={styles.sectionHeaderRow}>
                                            <Text style={styles.sectionHeading}>CALENDAR OFFS & CELEBRATIONS ({filteredEvents.length})</Text>
                                        </View>
                                    )}
                                    {filteredEvents.map((item) => renderEventCard(item))}
                                </View>
                            )}
                        </>
                    )
                ) : filteredEvents.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyIcon}>📅</Text>
                        <Text style={styles.emptyTitle}>
                            {activeTab === 'offs' ? 'No Company Offs Found' : 'No Entries Found'}
                        </Text>
                        <Text style={styles.emptySub}>
                            {activeTab === 'offs'
                                ? 'Tap "+ Declare Off" above to declare a holiday, or copy the entire list from last year.'
                                : 'Tap above to declare a company off or add a birthday celebration.'}
                        </Text>
                        {activeTab === 'offs' && (
                            <TouchableOpacity
                                style={styles.emptyActionBtn}
                                onPress={handleCopyLastYearOffs}
                                disabled={copyingLastYear}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.emptyActionBtnText}>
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
                    style={styles.modalOverlay}
                >
                    <View style={styles.modalBox}>
                        <ScrollView
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                            contentContainerStyle={{ paddingBottom: 16 }}
                        >
                            <Text style={styles.modalHeader}>Declare Company Off</Text>
                            <Text style={styles.modalSub}>Adds a public holiday or company shutdown day</Text>

                            <Text style={styles.inputLabel}>OFF / HOLIDAY TITLE *</Text>
                            <TextInput
                                style={styles.modalInput}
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
                            <View style={styles.quickRow}>
                                <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('off', 0)}>
                                    <Text style={styles.quickChipText}>Today</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('off', 1)}>
                                    <Text style={styles.quickChipText}>Tomorrow</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('off', 7)}>
                                    <Text style={styles.quickChipText}>+7 Days</Text>
                                </TouchableOpacity>
                            </View>

                            <Text style={styles.inputLabel}>OFF TYPE</Text>
                            <View style={styles.typeSelectorRow}>
                                <TouchableOpacity
                                    style={[styles.typeSelectBtn, offType === 'Holiday' && styles.typeSelectBtnActive]}
                                    onPress={() => { setOffType('Holiday'); setOffIsMandatory(true); }}
                                >
                                    <Text style={[styles.typeSelectText, offType === 'Holiday' && styles.typeSelectTextActive]}>
                                        Mandatory Holiday
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.typeSelectBtn, offType === 'Optional Holiday' && styles.typeSelectBtnActive]}
                                    onPress={() => { setOffType('Optional Holiday'); setOffIsMandatory(false); }}
                                >
                                    <Text style={[styles.typeSelectText, offType === 'Optional Holiday' && styles.typeSelectTextActive]}>
                                        Optional Off
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.toggleRow}>
                                <Text style={styles.toggleLabel}>Enforce as Mandatory Off</Text>
                                <Switch
                                    value={offIsMandatory}
                                    onValueChange={setOffIsMandatory}
                                    trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                    thumbColor={offIsMandatory ? '#2563eb' : '#f4f4f5'}
                                />
                            </View>

                            <Text style={styles.inputLabel}>DESCRIPTION / NOTE</Text>
                            <TextInput
                                style={[styles.modalInput, { height: 60 }]}
                                placeholder="Optional notes for employees"
                                placeholderTextColor="#9ca3af"
                                value={offDesc}
                                onChangeText={setOffDesc}
                                multiline
                            />

                            <View style={styles.modalActions}>
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={() => setModalType(null)}
                                    disabled={submitting}
                                >
                                    <Text style={styles.cancelBtnText}>Cancel</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.saveBtn}
                                    onPress={handleSaveOff}
                                    disabled={submitting}
                                >
                                    {submitting ? (
                                        <ActivityIndicator color="#ffffff" size="small" />
                                    ) : (
                                        <Text style={styles.saveBtnText}>Declare Off</Text>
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
                    style={styles.modalOverlay}
                >
                    <View style={styles.modalBox}>
                        <ScrollView
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                            contentContainerStyle={{ paddingBottom: 16 }}
                        >
                            <Text style={styles.modalHeader}>Add Celebration or Event</Text>
                            <Text style={styles.modalSub}>Select category below to open its dedicated schedule form</Text>

                            {/* 4 ICON BOXES (Birthday, Anniversary, Celebration, Event) */}
                            <Text style={styles.inputLabel}>SELECT CATEGORY</Text>
                            <View style={styles.celebBoxesGrid}>
                                {CELEB_BOXES.map((box) => {
                                    const isSelected = celebType === box.type;
                                    return (
                                        <TouchableOpacity
                                            key={box.type}
                                            style={[
                                                styles.celebBoxCard,
                                                isSelected && {
                                                    borderColor: box.activeBorder,
                                                    backgroundColor: box.activeBg,
                                                    borderWidth: 2,
                                                },
                                            ]}
                                            onPress={() => setCelebType(box.type)}
                                            activeOpacity={0.7}
                                        >
                                            <View style={styles.celebBoxTopRow}>
                                                <Text style={styles.celebBoxIcon}>{box.icon}</Text>
                                                {isSelected && (
                                                    <View style={[styles.celebSelectedBadge, { backgroundColor: box.activeColor }]}>
                                                        <Text style={styles.celebSelectedBadgeText}>✓</Text>
                                                    </View>
                                                )}
                                            </View>
                                            <Text style={[styles.celebBoxTitle, isSelected && { color: box.activeColor, fontWeight: '800' }]}>
                                                {box.title}
                                            </Text>
                                            <Text style={styles.celebBoxTag}>{box.tag}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* DEDICATED FORM 1: BIRTHDAY */}
                            {celebType === 'Birthday' && (
                                <View style={styles.dedicatedFormCard}>
                                    <View style={styles.formSectionHeader}>
                                        <Text style={styles.formSectionEmoji}>🎂</Text>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.formSectionTitle}>Employee Birthday Form</Text>
                                            <Text style={styles.formSectionSub}>Record birthday greetings & party plans</Text>
                                        </View>
                                    </View>

                                    <Text style={styles.inputLabel}>EMPLOYEE NAME *</Text>
                                    {renderMemberSearchField("Search member or enter name...", "Birthday")}

                                    <Text style={styles.inputLabel}>BIRTHDAY OCCASION / TITLE (OPTIONAL)</Text>
                                    <TextInput
                                        style={styles.modalInput}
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

                                    <View style={styles.quickRow}>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 0)}>
                                            <Text style={styles.quickChipText}>Today</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 1)}>
                                            <Text style={styles.quickChipText}>Tomorrow</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 7)}>
                                            <Text style={styles.quickChipText}>+7 Days</Text>
                                        </TouchableOpacity>
                                    </View>

                                    <Text style={styles.inputLabel}>CELEBRATION DETAILS / VENUE</Text>
                                    <TextInput
                                        style={[styles.modalInput, { height: 56 }]}
                                        placeholder="e.g. Cake cutting at 4:30 PM in 4th floor cafeteria"
                                        placeholderTextColor="#9ca3af"
                                        value={celebDesc}
                                        onChangeText={setCelebDesc}
                                        multiline
                                    />

                                    {/* DAY OFF OPTION */}
                                    <View style={styles.offToggleCard}>
                                        <View style={{ flex: 1, marginRight: 12 }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                <Text style={styles.offToggleTitle}>Set this day as Day Off</Text>
                                                <View style={[styles.offToggleBadge, celebIsOff ? styles.offBadgeActive : styles.offBadgeInactive]}>
                                                    <Text style={[styles.offToggleBadgeText, celebIsOff ? styles.offBadgeTextActive : styles.offBadgeTextInactive]}>
                                                        {celebIsOff ? 'DAY OFF' : 'WORKING DAY'}
                                                    </Text>
                                                </View>
                                            </View>
                                            <Text style={styles.offToggleSub}>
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
                                <View style={styles.dedicatedFormCard}>
                                    <View style={styles.formSectionHeader}>
                                        <Text style={styles.formSectionEmoji}>🎉</Text>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.formSectionTitle}>Work Anniversary Form</Text>
                                            <Text style={styles.formSectionSub}>Acknowledge employee service milestones</Text>
                                        </View>
                                    </View>

                                    <Text style={styles.inputLabel}>EMPLOYEE NAME *</Text>
                                    {renderMemberSearchField("Search member or enter name...", "Anniversary")}

                                    <Text style={styles.inputLabel}>MILESTONE TITLE (OPTIONAL)</Text>
                                    <TextInput
                                        style={styles.modalInput}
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

                                    <View style={styles.quickRow}>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 0)}>
                                            <Text style={styles.quickChipText}>Today</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 1)}>
                                            <Text style={styles.quickChipText}>Tomorrow</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 7)}>
                                            <Text style={styles.quickChipText}>+7 Days</Text>
                                        </TouchableOpacity>
                                    </View>

                                    <Text style={styles.inputLabel}>CELEBRATION DETAILS / MEMENTO PLAN</Text>
                                    <TextInput
                                        style={[styles.modalInput, { height: 56 }]}
                                        placeholder="e.g. Team lunch and loyalty badge presentation"
                                        placeholderTextColor="#9ca3af"
                                        value={celebDesc}
                                        onChangeText={setCelebDesc}
                                        multiline
                                    />

                                    {/* DAY OFF OPTION */}
                                    <View style={styles.offToggleCard}>
                                        <View style={{ flex: 1, marginRight: 12 }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                <Text style={styles.offToggleTitle}>Set this day as Day Off</Text>
                                                <View style={[styles.offToggleBadge, celebIsOff ? styles.offBadgeActive : styles.offBadgeInactive]}>
                                                    <Text style={[styles.offToggleBadgeText, celebIsOff ? styles.offBadgeTextActive : styles.offBadgeTextInactive]}>
                                                        {celebIsOff ? 'DAY OFF' : 'WORKING DAY'}
                                                    </Text>
                                                </View>
                                            </View>
                                            <Text style={styles.offToggleSub}>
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
                                <View style={styles.dedicatedFormCard}>
                                    <View style={styles.formSectionHeader}>
                                        <Text style={styles.formSectionEmoji}>✨</Text>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.formSectionTitle}>Office Celebration Form</Text>
                                            <Text style={styles.formSectionSub}>Festivals, team achievements & parties</Text>
                                        </View>
                                    </View>

                                    <Text style={styles.inputLabel}>CELEBRATION TITLE / OCCASION *</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        placeholder="e.g. Diwali Fiesta, Product Launch Bash, Holi Gathering"
                                        placeholderTextColor="#9ca3af"
                                        value={celebTitle}
                                        onChangeText={setCelebTitle}
                                    />

                                    <Text style={styles.inputLabel}>ORGANIZING TEAM / HOST (OPTIONAL)</Text>
                                    <TextInput
                                        style={styles.modalInput}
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

                                    <View style={styles.quickRow}>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 0)}>
                                            <Text style={styles.quickChipText}>Today</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 1)}>
                                            <Text style={styles.quickChipText}>Tomorrow</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 7)}>
                                            <Text style={styles.quickChipText}>+7 Days</Text>
                                        </TouchableOpacity>
                                    </View>

                                    <Text style={styles.inputLabel}>DETAILS & VENUE</Text>
                                    <TextInput
                                        style={[styles.modalInput, { height: 56 }]}
                                        placeholder="e.g. Sweets distribution, games and gifts in Main Cafeteria"
                                        placeholderTextColor="#9ca3af"
                                        value={celebDesc}
                                        onChangeText={setCelebDesc}
                                        multiline
                                    />

                                    {/* DAY OFF OPTION */}
                                    <View style={styles.offToggleCard}>
                                        <View style={{ flex: 1, marginRight: 12 }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                <Text style={styles.offToggleTitle}>Set this day as Day Off</Text>
                                                <View style={[styles.offToggleBadge, celebIsOff ? styles.offBadgeActive : styles.offBadgeInactive]}>
                                                    <Text style={[styles.offToggleBadgeText, celebIsOff ? styles.offBadgeTextActive : styles.offBadgeTextInactive]}>
                                                        {celebIsOff ? 'DAY OFF' : 'WORKING DAY'}
                                                    </Text>
                                                </View>
                                            </View>
                                            <Text style={styles.offToggleSub}>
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
                                <View style={styles.dedicatedFormCard}>
                                    <View style={styles.formSectionHeader}>
                                        <Text style={styles.formSectionEmoji}>🎈</Text>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.formSectionTitle}>Company Event Form</Text>
                                            <Text style={styles.formSectionSub}>Town halls, summits, hackathons & all-hands</Text>
                                        </View>
                                    </View>

                                    <Text style={styles.inputLabel}>EVENT TITLE *</Text>
                                    <TextInput
                                        style={styles.modalInput}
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

                                    <View style={styles.quickRow}>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 0)}>
                                            <Text style={styles.quickChipText}>Today</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 1)}>
                                            <Text style={styles.quickChipText}>Tomorrow</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.quickChip} onPress={() => setQuickDate('celeb', 7)}>
                                            <Text style={styles.quickChipText}>+7 Days</Text>
                                        </TouchableOpacity>
                                    </View>

                                    <Text style={styles.inputLabel}>VENUE / MEETING LINK / AGENDA</Text>
                                    <TextInput
                                        style={[styles.modalInput, { height: 56 }]}
                                        placeholder="e.g. 5th Floor Auditorium or https://meet.google.com/xyz"
                                        placeholderTextColor="#9ca3af"
                                        value={celebDesc}
                                        onChangeText={setCelebDesc}
                                        multiline
                                    />

                                    {/* DAY OFF OPTION */}
                                    <View style={styles.offToggleCard}>
                                        <View style={{ flex: 1, marginRight: 12 }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                <Text style={styles.offToggleTitle}>Set this day as Day Off</Text>
                                                <View style={[styles.offToggleBadge, celebIsOff ? styles.offBadgeActive : styles.offBadgeInactive]}>
                                                    <Text style={[styles.offToggleBadgeText, celebIsOff ? styles.offBadgeTextActive : styles.offBadgeTextInactive]}>
                                                        {celebIsOff ? 'DAY OFF' : 'WORKING DAY'}
                                                    </Text>
                                                </View>
                                            </View>
                                            <Text style={styles.offToggleSub}>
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
                            <View style={styles.modalActions}>
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={() => setModalType(null)}
                                    disabled={submitting}
                                >
                                    <Text style={styles.cancelBtnText}>Cancel</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.saveBtn, { backgroundColor: '#7c3aed' }]}
                                    onPress={handleSaveCelebration}
                                    disabled={submitting}
                                >
                                    {submitting ? (
                                        <ActivityIndicator color="#ffffff" size="small" />
                                    ) : (
                                        <Text style={styles.saveBtnText}>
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
                    style={{ flex: 1 }}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalBox}>
                            <View style={styles.modalHeaderRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.modalHeader}>
                                        {selectedWeeklyOff ? 'Edit Weekly Off Pattern' : 'Configure Weekly Off'}
                                    </Text>
                                    <Text style={styles.modalSub}>
                                        Select any days from Monday to Sunday as non-working weekly offs
                                    </Text>
                                </View>
                                <TouchableOpacity onPress={() => setWeeklyOffModalVisible(false)} style={styles.modalCloseBtn}>
                                    <Text style={styles.modalCloseText}>✕</Text>
                                </TouchableOpacity>
                            </View>

                            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                                {/* Location / Scope */}
                                <Text style={styles.inputLabel}>LOCATION / SCOPE *</Text>
                                <TextInput
                                    style={styles.modalInput}
                                    placeholder="e.g. Company Default (All Locations) or Noida"
                                    placeholderTextColor="#9ca3af"
                                    value={woLocation}
                                    onChangeText={setWoLocation}
                                />

                                {/* Quick Presets */}
                                <Text style={[styles.inputLabel, { marginTop: 12 }]}>QUICK PRESETS</Text>
                                <View style={styles.presetsRow}>
                                    <TouchableOpacity style={styles.presetPill} onPress={() => applyPreset('5day')}>
                                        <Text style={styles.presetPillText}>⚡ Sat & Sun (5-Day)</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.presetPill} onPress={() => applyPreset('6day')}>
                                        <Text style={styles.presetPillText}>⚡ Sun Only (6-Day)</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.presetPill} onPress={() => applyPreset('gulf')}>
                                        <Text style={styles.presetPillText}>⚡ Fri & Sat</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.presetPill} onPress={() => applyPreset('clear')}>
                                        <Text style={styles.presetPillText}>Clear All</Text>
                                    </TouchableOpacity>
                                </View>

                                {/* 7 Days Toggle Buttons (Monday to Sunday) */}
                                <Text style={[styles.inputLabel, { marginTop: 14 }]}>
                                    SELECT WEEKLY OFF DAYS (MONDAY TO SUNDAY)
                                </Text>
                                <View style={styles.daysSelectorRow}>
                                    {ALL_WEEK_DAYS.map((d) => {
                                        const isSelected = woSelectedDays.includes(d.key);
                                        return (
                                            <TouchableOpacity
                                                key={d.key}
                                                style={[
                                                    styles.daySelectBtn,
                                                    isSelected ? styles.daySelectBtnActive : styles.daySelectBtnInactive,
                                                ]}
                                                onPress={() => toggleWeeklyOffDay(d.key)}
                                                activeOpacity={0.7}
                                            >
                                                <Text
                                                    style={[
                                                        styles.daySelectShort,
                                                        isSelected ? styles.daySelectShortActive : styles.daySelectShortInactive,
                                                    ]}
                                                >
                                                    {d.short}
                                                </Text>
                                                <Text
                                                    style={[
                                                        styles.daySelectSub,
                                                        isSelected ? styles.daySelectSubActive : styles.daySelectSubInactive,
                                                    ]}
                                                >
                                                    {isSelected ? '✓ OFF' : 'WORK'}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>

                                {/* Summary Box */}
                                <View style={styles.summaryInfoBox}>
                                    <Text style={styles.summaryInfoTitle}>
                                        📋 Selected: {woSelectedDays.length === 0 ? 'No Weekly Off' : woSelectedDays.join(', ')}
                                    </Text>
                                    <Text style={styles.summaryInfoSub}>
                                        {woSelectedDays.length} off day(s) · {7 - woSelectedDays.length} working day(s) per week
                                    </Text>
                                </View>

                                {/* Alternate Saturdays Switch */}
                                <View style={styles.switchRow}>
                                    <View style={{ flex: 1, marginRight: 8 }}>
                                        <Text style={styles.switchTitle}>Alternate Saturdays Off</Text>
                                        <Text style={styles.switchSub}>Declare 2nd & 4th Saturdays of every month as off</Text>
                                    </View>
                                    <Switch
                                        value={woAlternateSat}
                                        onValueChange={setWoAlternateSat}
                                        trackColor={{ false: '#e2e8f0', true: '#0284c7' }}
                                        thumbColor="#ffffff"
                                    />
                                </View>

                                {/* Pattern Title / Note */}
                                <Text style={[styles.inputLabel, { marginTop: 12 }]}>SCHEDULE TITLE / PATTERN NOTE</Text>
                                <TextInput
                                    style={styles.modalInput}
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

                            <View style={[styles.modalActions, { marginTop: 14 }]}>
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={() => setWeeklyOffModalVisible(false)}
                                    disabled={savingWeeklyOff}
                                >
                                    <Text style={styles.cancelBtnText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.saveBtn, { backgroundColor: '#0284c7' }, savingWeeklyOff && { opacity: 0.7 }]}
                                    onPress={handleSaveWeeklyOff}
                                    disabled={savingWeeklyOff}
                                >
                                    {savingWeeklyOff ? (
                                        <ActivityIndicator size="small" color="#ffffff" />
                                    ) : (
                                        <Text style={styles.saveBtnText}>Save Weekly Off</Text>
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

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backBtn: {
        marginRight: 12,
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 6,
        backgroundColor: '#f4f4f5',
    },
    backBtnText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#18181b',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#09090b',
    },
    headerSub: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 1,
    },
    actionToolbar: {
        flexDirection: 'row',
        paddingVertical: 10,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    actionScrollContent: {
        paddingHorizontal: 16,
        gap: 8,
    },
    actionBtn: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionBtnPrimary: {
        backgroundColor: '#18181b',
    },
    actionBtnPrimaryText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '600',
    },
    actionBtnSecondary: {
        backgroundColor: '#f3e8ff',
        borderWidth: 1,
        borderColor: '#d8b4fe',
    },
    actionBtnSecondaryText: {
        color: '#6b21a8',
        fontSize: 13,
        fontWeight: '600',
    },
    actionBtnWeekly: {
        backgroundColor: '#0284c7',
    },
    actionBtnWeeklyText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '600',
    },
    actionBtnCopy: {
        backgroundColor: '#f0fdf4',
        borderWidth: 1,
        borderColor: '#bbf7d0',
    },
    actionBtnCopyText: {
        color: '#166534',
        fontSize: 13,
        fontWeight: '600',
    },
    copyNoticeBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fef3c7',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#fde68a',
        marginBottom: 14,
        gap: 8,
    },
    copyNoticeIcon: {
        fontSize: 16,
    },
    copyNoticeText: {
        fontSize: 13,
        color: '#92400e',
        fontWeight: '600',
        flex: 1,
    },
    copyNoticeClose: {
        fontSize: 14,
        color: '#92400e',
        fontWeight: '700',
        paddingHorizontal: 4,
    },
    offsHeaderBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8fafc',
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 14,
        gap: 8,
    },
    offsHeaderTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0f172a',
    },
    offsHeaderSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    copyLastYearPill: {
        backgroundColor: '#18181b',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
    },
    copyLastYearPillText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
    emptyActionBtn: {
        marginTop: 14,
        backgroundColor: '#18181b',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 8,
    },
    emptyActionBtnText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
    },
    tabsRow: {
        flexDirection: 'row',
        backgroundColor: '#f4f4f5',
        marginHorizontal: 16,
        marginTop: 12,
        marginBottom: 6,
        borderRadius: 8,
        padding: 4,
    },
    tabBtn: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        borderRadius: 6,
    },
    tabBtnActive: {
        backgroundColor: '#ffffff',
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowOffset: { width: 0, height: 1 },
        shadowRadius: 2,
        elevation: 1,
    },
    tabText: {
        fontSize: 12,
        fontWeight: '500',
        color: '#71717a',
    },
    tabTextActive: {
        fontWeight: '700',
        color: '#09090b',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        paddingBottom: 40,
    },
    emptyCard: {
        padding: 32,
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        marginTop: 20,
    },
    emptyIcon: {
        fontSize: 36,
        marginBottom: 8,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#09090b',
        marginBottom: 4,
    },
    emptySub: {
        fontSize: 13,
        color: '#71717a',
        textAlign: 'center',
    },
    eventCard: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconCircle: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#f4f4f5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconEmoji: {
        fontSize: 18,
    },
    eventName: {
        fontSize: 15,
        fontWeight: '700',
        color: '#09090b',
    },
    eventDate: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 2,
    },
    typeBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    typeBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    eventDesc: {
        fontSize: 13,
        color: '#52525b',
        marginTop: 8,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#f4f4f5',
    },
    cardFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#f4f4f5',
    },
    mandateNotice: {
        fontSize: 11,
        color: '#71717a',
    },
    removeBtn: {
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 6,
        backgroundColor: '#fef2f2',
    },
    removeBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#b91c1c',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalBox: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 20,
        maxHeight: '90%',
    },
    modalHeader: {
        fontSize: 18,
        fontWeight: '700',
        color: '#09090b',
    },
    modalSub: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 2,
        marginBottom: 14,
    },
    inputLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#52525b',
        marginBottom: 4,
        marginTop: 8,
        textTransform: 'uppercase',
    },
    modalInput: {
        borderWidth: 1,
        borderColor: '#e4e4e7',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 14,
        color: '#09090b',
        backgroundColor: '#fafafa',
    },
    quickRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 6,
    },
    quickChip: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 14,
        backgroundColor: '#f4f4f5',
    },
    quickChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#52525b',
    },
    typeSelectorRow: {
        flexDirection: 'row',
        gap: 6,
        marginTop: 4,
    },
    typeSelectBtn: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#e4e4e7',
        alignItems: 'center',
        backgroundColor: '#fafafa',
    },
    typeSelectBtnActive: {
        borderColor: '#2563eb',
        backgroundColor: '#eff6ff',
    },
    typeSelectText: {
        fontSize: 12,
        fontWeight: '500',
        color: '#52525b',
    },
    typeSelectTextActive: {
        color: '#1d4ed8',
        fontWeight: '700',
    },
    typeMiniBtn: {
        flex: 1,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#e4e4e7',
        alignItems: 'center',
        backgroundColor: '#fafafa',
    },
    typeMiniText: {
        fontSize: 11,
        fontWeight: '500',
        color: '#52525b',
    },
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 12,
        paddingVertical: 4,
    },
    toggleLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#27272a',
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 20,
    },
    cancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 8,
        backgroundColor: '#f4f4f5',
    },
    cancelBtnText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#52525b',
    },
    saveBtn: {
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 8,
        backgroundColor: '#2563eb',
    },
    saveBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#ffffff',
    },
    celebBoxesGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 16,
    },
    celebBoxCard: {
        width: '48%',
        backgroundColor: '#fafafa',
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#e4e4e7',
        padding: 12,
    },
    celebBoxTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    celebBoxIcon: {
        fontSize: 24,
    },
    celebSelectedBadge: {
        width: 18,
        height: 18,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
    },
    celebSelectedBadgeText: {
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '800',
    },
    celebBoxTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#18181b',
    },
    celebBoxTag: {
        fontSize: 11,
        color: '#71717a',
        marginTop: 2,
    },
    dedicatedFormCard: {
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 14,
        marginBottom: 12,
    },
    formSectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderColor: '#e2e8f0',
    },
    formSectionEmoji: {
        fontSize: 22,
    },
    formSectionTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#0f172a',
    },
    formSectionSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    offToggleCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderWidth: 1.5,
        borderColor: '#e2e8f0',
        borderRadius: 10,
        padding: 12,
        marginTop: 14,
    },
    offToggleTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#1e293b',
    },
    offToggleSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 3,
        lineHeight: 15,
    },
    offToggleBadge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    offBadgeActive: {
        backgroundColor: '#fee2e2',
    },
    offBadgeInactive: {
        backgroundColor: '#f1f5f9',
    },
    offToggleBadgeText: {
        fontSize: 9,
        fontWeight: '800',
    },
    offBadgeTextActive: {
        color: '#dc2626',
    },
    offBadgeTextInactive: {
        color: '#64748b',
    },
    weeklyCard: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    weeklyCardTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0f172a',
    },
    weeklyCardSub: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 2,
    },
    recurringBadge: {
        backgroundColor: '#e0f2fe',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    recurringBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#0369a1',
    },
    editPillBtn: {
        backgroundColor: '#e0f2fe',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    editPillBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0369a1',
    },
    deletePillBtn: {
        backgroundColor: '#fee2e2',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    deletePillBtnText: {
        fontSize: 12,
    },
    sevenDayRow: {
        flexDirection: 'row',
        gap: 5,
        marginVertical: 10,
    },
    dayDisplayPill: {
        flex: 1,
        paddingVertical: 6,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dayDisplayPillOff: {
        backgroundColor: '#fef3c7',
        borderWidth: 1,
        borderColor: '#fde68a',
    },
    dayDisplayPillWork: {
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    dayDisplayDayText: {
        fontSize: 11,
        fontWeight: '800',
    },
    dayDisplayDayTextOff: {
        color: '#92400e',
    },
    dayDisplayDayTextWork: {
        color: '#64748b',
    },
    dayDisplayStatusText: {
        fontSize: 9,
        fontWeight: '700',
        marginTop: 1,
    },
    dayDisplayStatusTextOff: {
        color: '#b45309',
    },
    dayDisplayStatusTextWork: {
        color: '#94a3b8',
    },
    badgeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 4,
    },
    metaChip: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    metaChipText: {
        fontSize: 11,
        fontWeight: '600',
    },
    sectionHeaderRow: {
        marginBottom: 8,
        marginTop: 4,
    },
    sectionHeading: {
        fontSize: 12,
        fontWeight: '800',
        color: '#64748b',
        letterSpacing: 0.5,
    },
    presetsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 10,
    },
    presetPill: {
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 6,
    },
    presetPillText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#334155',
    },
    daysSelectorRow: {
        flexDirection: 'row',
        gap: 5,
        marginBottom: 10,
    },
    daySelectBtn: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    daySelectBtnActive: {
        backgroundColor: '#0284c7',
        borderWidth: 1,
        borderColor: '#0369a1',
    },
    daySelectBtnInactive: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    daySelectShort: {
        fontSize: 12,
        fontWeight: '800',
    },
    daySelectShortActive: {
        color: '#ffffff',
    },
    daySelectShortInactive: {
        color: '#475569',
    },
    daySelectSub: {
        fontSize: 9,
        fontWeight: '700',
        marginTop: 2,
    },
    daySelectSubActive: {
        color: '#e0f2fe',
    },
    daySelectSubInactive: {
        color: '#94a3b8',
    },
    summaryInfoBox: {
        backgroundColor: '#f0f9ff',
        borderWidth: 1,
        borderColor: '#bae6fd',
        padding: 10,
        borderRadius: 8,
        marginBottom: 12,
    },
    summaryInfoTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0369a1',
    },
    summaryInfoSub: {
        fontSize: 11,
        color: '#0284c7',
        marginTop: 2,
    },
    switchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 12,
        borderRadius: 8,
        marginBottom: 12,
    },
    switchTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#1e293b',
    },
    switchSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    modalHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    modalCloseBtn: {
        padding: 4,
    },
    modalCloseText: {
        fontSize: 18,
        color: '#64748b',
        fontWeight: '700',
    },
    searchMemberWrapper: {
        position: 'relative',
        zIndex: 50,
        marginBottom: 8,
    },
    inputWithIconBox: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e4e4e7',
        borderRadius: 8,
        backgroundColor: '#fafafa',
        paddingHorizontal: 10,
    },
    inputWithIcon: {
        flex: 1,
        paddingVertical: 9,
        paddingHorizontal: 4,
        fontSize: 14,
        color: '#09090b',
    },
    clearBtn: {
        padding: 4,
    },
    clearBtnText: {
        fontSize: 13,
        color: '#94a3b8',
        fontWeight: '700',
    },
    suggestionsDropdown: {
        backgroundColor: '#ffffff',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginTop: 4,
        maxHeight: 220,
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 6,
        overflow: 'hidden',
    },
    suggestionsHeader: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: '#f8fafc',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    suggestionsHeaderText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#64748b',
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    suggestionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#f8fafc',
    },
    suggestionAvatar: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#fce7f3',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    suggestionAvatarText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#db2777',
    },
    suggestionName: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
    },
    suggestionSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    suggestionBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
        backgroundColor: '#f1f5f9',
    },
    suggestionBadgeActive: {
        backgroundColor: '#fdf2f8',
    },
    suggestionBadgeText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
    },
    suggestionBadgeTextActive: {
        color: '#db2777',
        fontWeight: '700',
    },
    autoFillSuccessBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fdf2f8',
        borderWidth: 1,
        borderColor: '#fbcfe8',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        marginTop: 6,
        marginBottom: 2,
    },
    autoFillSuccessText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#be185d',
        flex: 1,
    },
});