// frontend/src/screens/settings/NotificationSettingsScreen.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    Switch,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import * as Notifications from 'expo-notifications';
import { registerForPushNotificationsAsync } from '../../utils/notifications';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

interface NotificationSettingsState {
    notifyTaskAssigned: boolean;
    notifyTaskStatusChanged: boolean;
    notifyTaskDueDate: boolean;

    notifyLeaveRequests: boolean;
    notifyLeaveDecisions: boolean;
    notifyLeaveEscalations: boolean;

    notifyCheckInReminder: boolean;
    notifyCheckOutReminder: boolean;
    notifyLateArrival: boolean;

    notifyTimesheetDailyReminder: boolean;
    notifyTimesheetWeeklyLock: boolean;
    notifyTimesheetApprovals: boolean;

    notifyUpcomingHolidays: boolean;
    notifyBirthdaysAnniversaries: boolean;

    inAppAlerts: boolean;
    pushNotifications: boolean;
    emailDigest: boolean;
}

const DEFAULT_SETTINGS: NotificationSettingsState = {
    notifyTaskAssigned: true,
    notifyTaskStatusChanged: true,
    notifyTaskDueDate: true,

    notifyLeaveRequests: true,
    notifyLeaveDecisions: true,
    notifyLeaveEscalations: true,

    notifyCheckInReminder: true,
    notifyCheckOutReminder: true,
    notifyLateArrival: false,

    notifyTimesheetDailyReminder: true,
    notifyTimesheetWeeklyLock: true,
    notifyTimesheetApprovals: true,

    notifyUpcomingHolidays: true,
    notifyBirthdaysAnniversaries: true,

    inAppAlerts: true,
    pushNotifications: true,
    emailDigest: false,
};

export default function NotificationSettingsScreen({ navigation }: { navigation: any }) {
    const [settings, setSettings] = useState<NotificationSettingsState>(DEFAULT_SETTINGS);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testingPush, setTestingPush] = useState(false);
    const [saveStatus, setSaveStatus] = useState<string | null>(null);

    const handleTestPush = async () => {
        try {
            setTestingPush(true);
            await registerForPushNotificationsAsync();

            // Schedule a notification 2s from now so device displays it in system notification tray
            try {
                await Notifications.scheduleNotificationAsync({
                    content: {
                        title: '🔔 Test Notification (Feathr HRMS)',
                        body: 'Background notifications are working! Tap to open.',
                        data: { targetScreen: 'MainTabs' },
                    },
                    trigger: {
                        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
                        seconds: 2,
                    },
                });
            } catch (schedErr: any) {
                console.warn('Could not schedule local test notification:', schedErr?.message);
            }

            const res = await apiClient.post('/notifications/test-push');
            if (res.data?.success) {
                Alert.alert(
                    'Push Dispatched 🔔',
                    'Notification will pop up in 2 seconds! Press your phone Home button now to view it in your notification tray.',
                );
            } else {
                Alert.alert('Notice', res.data?.message || 'Could not dispatch test push.');
            }
        } catch (err: any) {
            Alert.alert('Test Failed', err.response?.data?.message || 'Error triggering test notification.');
        } finally {
            setTestingPush(false);
        }
    };

    const fetchSettings = useCallback(async () => {
        try {
            setLoading(true);
            const res = await apiClient.get('/notifications/settings');
            if (res.data) {
                setSettings({
                    notifyTaskAssigned: res.data.notifyTaskAssigned ?? true,
                    notifyTaskStatusChanged: res.data.notifyTaskStatusChanged ?? true,
                    notifyTaskDueDate: res.data.notifyTaskDueDate ?? true,
                    notifyLeaveRequests: res.data.notifyLeaveRequests ?? true,
                    notifyLeaveDecisions: res.data.notifyLeaveDecisions ?? true,
                    notifyLeaveEscalations: res.data.notifyLeaveEscalations ?? true,
                    notifyCheckInReminder: res.data.notifyCheckInReminder ?? true,
                    notifyCheckOutReminder: res.data.notifyCheckOutReminder ?? true,
                    notifyLateArrival: res.data.notifyLateArrival ?? false,
                    notifyTimesheetDailyReminder: res.data.notifyTimesheetDailyReminder ?? true,
                    notifyTimesheetWeeklyLock: res.data.notifyTimesheetWeeklyLock ?? true,
                    notifyTimesheetApprovals: res.data.notifyTimesheetApprovals ?? true,
                    notifyUpcomingHolidays: res.data.notifyUpcomingHolidays ?? true,
                    notifyBirthdaysAnniversaries: res.data.notifyBirthdaysAnniversaries ?? true,
                    inAppAlerts: res.data.inAppAlerts ?? true,
                    pushNotifications: res.data.pushNotifications ?? true,
                    emailDigest: res.data.emailDigest ?? false,
                });
            }
        } catch {
            // Keep UI functional with defaults
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSettings();
    }, [fetchSettings]);

    const handleToggle = async (key: keyof NotificationSettingsState, value: boolean) => {
        const nextState = { ...settings, [key]: value };
        setSettings(nextState);
        setSaving(true);
        setSaveStatus(null);

        try {
            await apiClient.patch('/notifications/settings', { [key]: value });
            setSaveStatus('Saved');
            setTimeout(() => setSaveStatus(null), 1800);
        } catch {
            // Revert on error
            setSettings(settings);
            Alert.alert('Error', 'Failed to update notification setting');
        } finally {
            setSaving(false);
        }
    };

    const applyPreset = async (preset: 'all' | 'essential' | 'quiet') => {
        let presetValues: Partial<NotificationSettingsState> = {};

        if (preset === 'all') {
            presetValues = {
                notifyTaskAssigned: true,
                notifyTaskStatusChanged: true,
                notifyTaskDueDate: true,
                notifyLeaveRequests: true,
                notifyLeaveDecisions: true,
                notifyLeaveEscalations: true,
                notifyCheckInReminder: true,
                notifyCheckOutReminder: true,
                notifyLateArrival: true,
                notifyTimesheetDailyReminder: true,
                notifyTimesheetWeeklyLock: true,
                notifyTimesheetApprovals: true,
                notifyUpcomingHolidays: true,
                notifyBirthdaysAnniversaries: true,
                inAppAlerts: true,
                pushNotifications: true,
            };
        } else if (preset === 'essential') {
            presetValues = {
                notifyTaskAssigned: true,
                notifyTaskStatusChanged: true,
                notifyTaskDueDate: true,
                notifyLeaveRequests: true,
                notifyLeaveDecisions: true,
                notifyLeaveEscalations: true,
                notifyCheckInReminder: true,
                notifyCheckOutReminder: false,
                notifyLateArrival: false,
                notifyTimesheetDailyReminder: true,
                notifyTimesheetWeeklyLock: true,
                notifyTimesheetApprovals: true,
                notifyUpcomingHolidays: false,
                notifyBirthdaysAnniversaries: false,
                inAppAlerts: true,
                pushNotifications: true,
            };
        } else if (preset === 'quiet') {
            presetValues = {
                notifyTaskAssigned: true,
                notifyTaskStatusChanged: false,
                notifyTaskDueDate: true,
                notifyLeaveRequests: true,
                notifyLeaveDecisions: true,
                notifyLeaveEscalations: true,
                notifyCheckInReminder: false,
                notifyCheckOutReminder: false,
                notifyLateArrival: false,
                notifyTimesheetDailyReminder: false,
                notifyTimesheetWeeklyLock: false,
                notifyTimesheetApprovals: false,
                notifyUpcomingHolidays: false,
                notifyBirthdaysAnniversaries: false,
                inAppAlerts: true,
                pushNotifications: false,
            };
        }

        const nextState = { ...settings, ...presetValues };
        setSettings(nextState);
        setSaving(true);

        try {
            await apiClient.patch('/notifications/settings', presetValues);
            setSaveStatus('Preset applied');
            setTimeout(() => setSaveStatus(null), 1800);
        } catch {
            setSettings(settings);
            Alert.alert('Error', 'Failed to apply preset');
        } finally {
            setSaving(false);
        }
    };

    const renderToggleRow = (
        title: string,
        subtitle: string,
        key: keyof NotificationSettingsState,
        isLast = false
    ) => (
        <View
            className={`flex-row items-center justify-between py-3 px-4 ${
                !isLast ? 'border-b border-slate-100' : ''
            }`}
        >
            <View className="flex-1 mr-3">
                <Text className="text-[13px] font-bold text-zinc-900">{title}</Text>
                <Text className="text-[11px] text-slate-500 mt-0.5 leading-4">{subtitle}</Text>
            </View>
            <Switch
                value={settings[key]}
                onValueChange={(val) => handleToggle(key, val)}
                trackColor={{ false: '#e2e8f0', true: '#0284c7' }}
                thumbColor={settings[key] ? '#ffffff' : '#f8fafc'}
                ios_backgroundColor="#e2e8f0"
            />
        </View>
    );

    return (
        <SafeAreaView className="flex-1 bg-slate-50" edges={['top', 'left', 'right']}>
            {/* Header */}
            <View className="flex-row items-center justify-between px-4 py-3 bg-white border-b border-slate-100">
                <View className="flex-row items-center flex-1">
                    <TouchableOpacity
                        className="w-9 h-9 rounded-full items-center justify-center bg-slate-100 mr-3"
                        onPress={() => navigation.goBack()}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    >
                        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                            <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                        </Svg>
                    </TouchableOpacity>
                    <View className="flex-1">
                        <Text className="text-base font-bold text-zinc-950">Notification Settings</Text>
                        <Text className="text-[11px] text-slate-500">Choose which alerts are needed</Text>
                    </View>
                </View>

                {saveStatus && (
                    <View className="bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                        <Text className="text-[10px] font-bold text-emerald-700">{saveStatus}</Text>
                    </View>
                )}
            </View>

            {loading ? (
                <View className="flex-1 items-center justify-center">
                    <ActivityIndicator size="large" color="#0284c7" />
                    <Text className="text-xs text-slate-500 mt-2">Loading preferences...</Text>
                </View>
            ) : (
                <ScrollView
                    className="flex-1"
                    contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Quick Presets */}
                    <View className="mb-4">
                        <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                            Quick Presets
                        </Text>
                        <View className="flex-row gap-2">
                            <TouchableOpacity
                                className="flex-1 bg-white border border-slate-200 rounded-xl py-2 px-3 items-center active:bg-slate-50"
                                onPress={() => applyPreset('all')}
                            >
                                <Text className="text-xs font-bold text-sky-700">Enable All</Text>
                                <Text className="text-[10px] text-slate-400 mt-0.5">Full updates</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="flex-1 bg-white border border-sky-300 rounded-xl py-2 px-3 items-center active:bg-sky-50"
                                onPress={() => applyPreset('essential')}
                            >
                                <Text className="text-xs font-bold text-sky-700">Essential</Text>
                                <Text className="text-[10px] text-slate-400 mt-0.5">Tasks & Leaves</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="flex-1 bg-white border border-slate-200 rounded-xl py-2 px-3 items-center active:bg-slate-50"
                                onPress={() => applyPreset('quiet')}
                            >
                                <Text className="text-xs font-bold text-slate-700">Quiet Mode</Text>
                                <Text className="text-[10px] text-slate-400 mt-0.5">Minimal noise</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* 1. Tasks & Delivery */}
                    <View className="bg-white rounded-xl border border-slate-200 mb-3.5 overflow-hidden shadow-xs">
                        <View className="flex-row items-center px-4 py-3 bg-slate-50/60 border-b border-slate-100">
                            <Text className="text-base mr-2">📌</Text>
                            <Text className="text-[13px] font-extrabold text-zinc-950">Tasks & Deliverables</Text>
                        </View>
                        {renderToggleRow(
                            'Task Assigned to You',
                            'Receive an alert when assigned to a new task or story',
                            'notifyTaskAssigned'
                        )}
                        {renderToggleRow(
                            'Task Status Updates',
                            'Alert when tasks change to In Progress, Done, or Blocked',
                            'notifyTaskStatusChanged'
                        )}
                        {renderToggleRow(
                            'Approaching Due Dates',
                            'Remind 24h prior to task deadlines or when overdue',
                            'notifyTaskDueDate',
                            true
                        )}
                    </View>

                    {/* 2. Leave Management */}
                    <View className="bg-white rounded-xl border border-slate-200 mb-3.5 overflow-hidden shadow-xs">
                        <View className="flex-row items-center px-4 py-3 bg-slate-50/60 border-b border-slate-100">
                            <Text className="text-base mr-2">🏖️</Text>
                            <Text className="text-[13px] font-extrabold text-zinc-950">Leaves & Approvals</Text>
                        </View>
                        {renderToggleRow(
                            'New Leave Requests',
                            'Notify approvers when a team member submits leave',
                            'notifyLeaveRequests'
                        )}
                        {renderToggleRow(
                            'Leave Decision Updates',
                            'Alert when your leave is Approved, Rejected, or Returned',
                            'notifyLeaveDecisions'
                        )}
                        {renderToggleRow(
                            'Approval Escalations',
                            'Alert HR Admin when requests exceed SLA (>48h overdue)',
                            'notifyLeaveEscalations',
                            true
                        )}
                    </View>

                    {/* 3. Attendance & Shifts */}
                    <View className="bg-white rounded-xl border border-slate-200 mb-3.5 overflow-hidden shadow-xs">
                        <View className="flex-row items-center px-4 py-3 bg-slate-50/60 border-b border-slate-100">
                            <Text className="text-base mr-2">⏱️</Text>
                            <Text className="text-[13px] font-extrabold text-zinc-950">Attendance & Shifts</Text>
                        </View>
                        {renderToggleRow(
                            'Morning Check-in Reminder',
                            '15 minutes before shift start timing on working days',
                            'notifyCheckInReminder'
                        )}
                        {renderToggleRow(
                            'Evening Clock-out Reminder',
                            'Shift end timing reminder to complete daily punch out',
                            'notifyCheckOutReminder'
                        )}
                        {renderToggleRow(
                            'Late Arrival Alerts',
                            'Alert when punch-in crosses grace threshold',
                            'notifyLateArrival',
                            true
                        )}
                    </View>

                    {/* 4. Timesheets & Monitoring */}
                    <View className="bg-white rounded-xl border border-slate-200 mb-3.5 overflow-hidden shadow-xs">
                        <View className="flex-row items-center px-4 py-3 bg-slate-50/60 border-b border-slate-100">
                            <Text className="text-base mr-2">📊</Text>
                            <Text className="text-[13px] font-extrabold text-zinc-950">Timesheets & Hours</Text>
                        </View>
                        {renderToggleRow(
                            'Daily Time Log Reminder',
                            'Evening notification to log hours against assigned tasks',
                            'notifyTimesheetDailyReminder'
                        )}
                        {renderToggleRow(
                            'Weekly Timesheet Cutoff',
                            'Alert before weekly auto-lock runs on Friday / Saturday',
                            'notifyTimesheetWeeklyLock'
                        )}
                        {renderToggleRow(
                            'Timesheet Approvals',
                            'Alert when weekly timesheet is approved or returned',
                            'notifyTimesheetApprovals',
                            true
                        )}
                    </View>

                    {/* 5. Company Holidays & Celebrations */}
                    <View className="bg-white rounded-xl border border-slate-200 mb-3.5 overflow-hidden shadow-xs">
                        <View className="flex-row items-center px-4 py-3 bg-slate-50/60 border-b border-slate-100">
                            <Text className="text-base mr-2">🎉</Text>
                            <Text className="text-[13px] font-extrabold text-zinc-950">Holidays & Celebrations</Text>
                        </View>
                        {renderToggleRow(
                            'Upcoming Company Holidays',
                            'Advance notification 1 day prior to official company offs',
                            'notifyUpcomingHolidays'
                        )}
                        {renderToggleRow(
                            'Team Birthdays & Anniversaries',
                            'Celebration alerts for team member milestones',
                            'notifyBirthdaysAnniversaries',
                            true
                        )}
                    </View>

                    {/* 6. Alert Delivery Channels */}
                    <View className="bg-white rounded-xl border border-slate-200 mb-3.5 overflow-hidden shadow-xs">
                        <View className="flex-row items-center px-4 py-3 bg-slate-50/60 border-b border-slate-100">
                            <Text className="text-base mr-2">🔔</Text>
                            <Text className="text-[13px] font-extrabold text-zinc-950">Delivery Channels</Text>
                        </View>
                        {renderToggleRow(
                            'In-App Notification Center',
                            'Store notifications in your top bell feed',
                            'inAppAlerts'
                        )}
                        {renderToggleRow(
                            'Mobile Push Notifications',
                            'Receive pop-up alert banners on your phone',
                            'pushNotifications'
                        )}
                        {renderToggleRow(
                            'Daily Email Summary',
                            'Optional morning email digest of active items',
                            'emailDigest',
                            true
                        )}
                    </View>

                    {/* Test Push Notification CTA */}
                    <TouchableOpacity
                        className="bg-sky-600 rounded-xl py-3 px-4 items-center justify-center flex-row mb-6 active:bg-sky-700"
                        onPress={handleTestPush}
                        disabled={testingPush}
                        activeOpacity={0.8}
                    >
                        {testingPush ? (
                            <ActivityIndicator color="#ffffff" size="small" />
                        ) : (
                            <Text className="text-white text-xs font-bold">🔔 Send Test Background Push Notification</Text>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            )}
        </SafeAreaView>
    );
}
