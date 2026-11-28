import React, { useState, useEffect, useCallback } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    Switch,
    TextInput,
    ActivityIndicator,
    Alert,
    RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

export default function WorkSettingsScreen({ navigation }: { navigation: any }) {
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [saving, setSaving] = useState(false);

    // Work Settings State
    const [workSettings, setWorkSettings] = useState<any>({
        timeLogLockDay: 'Every Monday 11:59 PM',
        dailyTimesheetReminder: true,
        workloadRedThreshold: 100,
    });

    // Notification Templates State
    const [notificationTemplates, setNotificationTemplates] = useState<any[]>([]);

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = useCallback(async () => {
        try {
            setLoading(true);
            const [settingsRes, templatesRes] = await Promise.all([
                apiClient.get('/admin/work-settings').catch(() => ({ data: {} })),
                apiClient.get('/admin/notification-templates').catch(() => ({ data: [] })),
            ]);

            if (settingsRes.data && Object.keys(settingsRes.data).length > 0) {
                setWorkSettings((prev: any) => ({ ...prev, ...settingsRes.data }));
            }
            if (Array.isArray(templatesRes.data)) {
                setNotificationTemplates(templatesRes.data);
            }
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to load work settings');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    const onRefresh = () => {
        setRefreshing(true);
        fetchSettings();
    };

    const handleToggleTimesheetReminder = (val: boolean) => {
        const updated = { ...workSettings, dailyTimesheetReminder: val };
        setWorkSettings(updated);
        apiClient.patch('/admin/work-settings', updated).catch(() => { });
    };

    const handleSelectLockDay = (day: string) => {
        const updated = { ...workSettings, timeLogLockDay: day };
        setWorkSettings(updated);
        apiClient.patch('/admin/work-settings', updated).catch(() => { });
    };

    const handleSaveThreshold = () => {
        apiClient.patch('/admin/work-settings', workSettings)
            .then(() => Alert.alert('Saved', 'Workload warning threshold updated successfully!'))
            .catch(() => Alert.alert('Error', 'Failed to update threshold'));
    };

    const handleToggleNotificationTemplate = async (key: string, enabled: boolean) => {
        setNotificationTemplates(prev =>
            prev.map(t => (t.key === key ? { ...t, isEnabled: enabled } : t))
        );
        try {
            await apiClient.post('/admin/notification-templates', { key, isEnabled: enabled });
        } catch {
            fetchSettings();
        }
    };

    const lockDayOptions = [
        'Every Monday 11:59 PM',
        'Every Sunday 11:59 PM',
        'Last Day of the Month',
        'No Automated Lock',
    ];

    return (
        <SafeAreaView className="flex-1 bg-[#f8fafc]">
            {/* Header */}
            <View className="flex-row items-center px-4 py-3 bg-[#ffffff] border-b" style={{ borderBottomColor: '#f1f5f9' }}>
                <TouchableOpacity
                    className="p-[6px]"
                    onPress={() => navigation.goBack()}
                    activeOpacity={0.7}
                >
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                        <Path d="M19 12H5M12 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>
                <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text className="text-[16px] font-extrabold text-[#09090b]">Timesheet & Work Settings</Text>
                    <Text className="text-[11.5px] text-[#64748b] mt-[1px]">Lock day cutoffs, reminders & notification alerts</Text>
                </View>
            </View>

            {loading ? (
                <View className="flex-1 items-center justify-center gap-[10px]">
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text className="text-[13px] text-[#64748b]">Loading configurations...</Text>
                </View>
            ) : (
                <ScrollView
                    className="flex-1"
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            tintColor="#09090b"
                        />
                    }
                    showsVerticalScrollIndicator={false}
                >
                    {/* SECTION 1: TIMESHEET & CAPACITY WORK RULES */}
                    <Text className="text-[11px] font-extrabold text-[#64748b] tracking-[0.8px] mt-2 mb-[10px]">ORGANIZATIONAL WORK SETTINGS</Text>
                    <View className="bg-[#ffffff] rounded-xl p-4 border border-[#e2e8f0] mb-[14px]">
                        {/* Weekly Timesheet Lock */}
                        <Text className="text-[13.5px] font-bold text-[#0f172a]">Weekly Timesheet Auto-Lock</Text>
                        <Text className="text-[11.5px] text-[#64748b] mt-[2px] mb-[10px]">Prevents editing past time logs after the designated weekly cutoff</Text>
                        <View className="flex-row flex-wrap gap-[6px] mb-4">
                            {lockDayOptions.map((opt) => {
                                const isSelected = workSettings.timeLogLockDay === opt;
                                return (
                                    <TouchableOpacity
                                        key={opt}
                                        style={[styles.optionPill, isSelected && styles.optionPillSelected]}
                                        onPress={() => handleSelectLockDay(opt)}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={[styles.optionPillText, isSelected && styles.optionPillTextSelected]}>
                                            {opt}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Evening Reminder Toggle */}
                        <View className="flex-row items-center justify-between pt-3 border-t" style={{ borderTopColor: '#f1f5f9' }}>
                            <View style={{ flex: 1 }}>
                                <Text className="text-[13px] font-bold text-[#0f172a]">Daily Timesheet Reminder (Evening)</Text>
                                <Text className="text-[11.5px] text-[#64748b] mt-[2px]">Pushes 6:00 PM notification on working days to log daily hours</Text>
                            </View>
                            <Switch
                                value={workSettings.dailyTimesheetReminder !== false}
                                onValueChange={handleToggleTimesheetReminder}
                                trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                thumbColor={workSettings.dailyTimesheetReminder ? '#2563eb' : '#f4f4f5'}
                            />
                        </View>

                        {/* Team Monitoring Warning Threshold */}
                        <View className="flex-row items-center justify-between pt-[14px] mt-3 border-t" style={{ borderTopColor: '#f1f5f9' }}>
                            <View style={{ flex: 1 }}>
                                <Text className="text-[13px] font-bold text-[#0f172a]">Team Monitoring Load Warning (%)</Text>
                                <Text className="text-[11.5px] text-[#64748b] mt-[2px]">Highlights member card red when workload exceeds threshold</Text>
                            </View>
                            <View className="flex-row items-center gap-[6px]">
                                <TextInput
                                    className="w-[54px] h-9 border border-[#cbd5e1] rounded-lg text-center text-[13px] font-bold text-[#09090b] bg-[#f8fafc]"
                                    value={String(workSettings.workloadRedThreshold ?? 100)}
                                    onChangeText={(txt) => setWorkSettings({ ...workSettings, workloadRedThreshold: Number(txt) || 100 })}
                                    keyboardType="numeric"
                                    maxLength={3}
                                />
                                <TouchableOpacity className="bg-[#09090b] px-[10px] py-2 rounded-lg" onPress={handleSaveThreshold} activeOpacity={0.8}>
                                    <Text className="text-[11px] font-bold text-[#ffffff]">Set</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>

                    {/* SECTION 2: NOTIFICATION TEMPLATES (TABLE 14) */}
                    <Text className="text-[11px] font-extrabold text-[#64748b] tracking-[0.8px] mt-2 mb-[10px]">NOTIFICATION TEMPLATES (TABLE 14)</Text>
                    {notificationTemplates.map((tpl) => (
                        <View key={tpl.key} className="bg-[#ffffff] rounded-xl p-4 border border-[#e2e8f0] mb-[14px]">
                            <View className="flex-row items-start justify-between mb-2">
                                <View style={{ flex: 1 }}>
                                    <View className="flex-row items-center gap-[6px] flex-wrap">
                                        <Text className="text-[14px] font-bold text-[#09090b]">{tpl.name}</Text>
                                        <View className="bg-[#f1f5f9] px-[6px] py-[2px] rounded">
                                            <Text className="text-[9.5px] font-bold text-[#475569]">{tpl.recipient}</Text>
                                        </View>
                                    </View>
                                    <Text className="text-[11px] text-[#94a3b8] mt-[2px]">Trigger Key: {tpl.key}</Text>
                                </View>
                                <Switch
                                    value={tpl.isEnabled !== false}
                                    onValueChange={(val) => handleToggleNotificationTemplate(tpl.key, val)}
                                    trackColor={{ false: '#e4e4e7', true: '#93c5fd' }}
                                    thumbColor={tpl.isEnabled ? '#2563eb' : '#f4f4f5'}
                                />
                            </View>
                            <View className="bg-[#f8fafc] rounded-lg p-[10px] mt-1" style={{ borderLeftWidth: 3, borderLeftColor: '#3b82f6' }}>
                                <Text className="text-[12px] font-bold text-[#1e293b] mb-[2px]">📢 {tpl.title}</Text>
                                <Text className="text-[11.5px] text-[#475569] leading-[16px]">{tpl.body}</Text>
                            </View>
                        </View>
                    ))}

                    <View style={{ height: 40 }} />
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    backBtn: {
        padding: 6,
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#09090b',
    },
    headerSub: {
        fontSize: 11.5,
        color: '#64748b',
        marginTop: 1,
    },
    loadingContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    loadingText: {
        fontSize: 13,
        color: '#64748b',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
    },
    sectionHeading: {
        fontSize: 11,
        fontWeight: '800',
        color: '#64748b',
        letterSpacing: 0.8,
        marginTop: 8,
        marginBottom: 10,
    },
    card: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 14,
    },
    fieldTitle: {
        fontSize: 13.5,
        fontWeight: '700',
        color: '#0f172a',
    },
    fieldSub: {
        fontSize: 11.5,
        color: '#64748b',
        marginTop: 2,
        marginBottom: 10,
    },
    optionPillGroup: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 16,
    },
    optionPill: {
        paddingVertical: 7,
        paddingHorizontal: 11,
        borderRadius: 8,
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    optionPillSelected: {
        backgroundColor: '#eff6ff',
        borderColor: '#3b82f6',
    },
    optionPillText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: '#475569',
    },
    optionPillTextSelected: {
        color: '#1d4ed8',
        fontWeight: '700',
    },
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
    },
    toggleTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
    },
    toggleSub: {
        fontSize: 11.5,
        color: '#64748b',
        marginTop: 2,
    },
    thresholdRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 14,
        marginTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
    },
    thresholdInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    thresholdInput: {
        width: 54,
        height: 36,
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 8,
        textAlign: 'center',
        fontSize: 13,
        fontWeight: '700',
        color: '#09090b',
        backgroundColor: '#f8fafc',
    },
    saveMiniBtn: {
        backgroundColor: '#09090b',
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 8,
    },
    saveMiniBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#ffffff',
    },
    cardHeaderRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    tplNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flexWrap: 'wrap',
    },
    cardTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    recipientBadge: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    recipientBadgeText: {
        fontSize: 9.5,
        fontWeight: '700',
        color: '#475569',
    },
    cardSub: {
        fontSize: 11,
        color: '#94a3b8',
        marginTop: 2,
    },
    templatePreview: {
        backgroundColor: '#f8fafc',
        borderRadius: 8,
        padding: 10,
        borderLeftWidth: 3,
        borderLeftColor: '#3b82f6',
        marginTop: 4,
    },
    tplTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1e293b',
        marginBottom: 2,
    },
    tplBody: {
        fontSize: 11.5,
        color: '#475569',
        lineHeight: 16,
    },
});
