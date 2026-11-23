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

interface CalendarEventItem {
    id: string;
    name: string;
    date: string;
    type: 'Holiday' | 'Optional Holiday' | 'Event' | 'Celebration' | 'Birthday' | 'Anniversary' | string;
    isMandatory?: boolean;
    description?: string;
    createdBy?: string;
}

type TabCategory = 'all' | 'offs' | 'celebrations';
type CreationModalType = 'off' | 'celeb' | null;

export default function ManageCalendarEventsScreen({ navigation }: { navigation?: any }) {
    const [events, setEvents] = useState<CalendarEventItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<TabCategory>('all');

    // Modal state
    const [modalType, setModalType] = useState<CreationModalType>(null);
    const [submitting, setSubmitting] = useState(false);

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
            const res = await apiClient.get('/calendar/holidays');
            if (Array.isArray(res.data)) {
                setEvents(res.data);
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
            return { total: events.length, offs, celebs };
        }, [events]);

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
                    <TouchableOpacity
                        style={[styles.actionBtn, styles.actionBtnPrimary]}
                        onPress={() => setModalType('off')}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.actionBtnPrimaryText}>+ Declare Off</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.actionBtn, styles.actionBtnSecondary]}
                        onPress={() => setModalType('celeb')}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.actionBtnSecondaryText}>+ Add Celebration</Text>
                    </TouchableOpacity>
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
                            Company Offs ({counts.offs})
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
                    {loading && !refreshing ? (
                        <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 40 }} />
                    ) : filteredEvents.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyIcon}>📅</Text>
                            <Text style={styles.emptyTitle}>No Entries Found</Text>
                            <Text style={styles.emptySub}>
                                Tap above to declare a company off or add a birthday celebration.
                            </Text>
                        </View>
                    ) : (
                        filteredEvents.map((item) => {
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
                        })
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

        {/* MODAL 2: ADD BIRTHDAY, ANNIVERSARY, CELEBRATION & EVENT */ }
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
                                    <TextInput
                                        style={styles.modalInput}
                                        placeholder="e.g. Neha Sharma"
                                        placeholderTextColor="#9ca3af"
                                        value={celebPerson}
                                        onChangeText={setCelebPerson}
                                    />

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
                                    <TextInput
                                        style={styles.modalInput}
                                        placeholder="e.g. Rohan Verma"
                                        placeholderTextColor="#9ca3af"
                                        value={celebPerson}
                                        onChangeText={setCelebPerson}
                                    />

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
            </Modal >
        </SafeAreaView >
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
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: colors.surface,
        gap: 10,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    actionBtn: {
        flex: 1,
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
});