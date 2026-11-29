// frontend/src/screens/settings/AuditSettingsScreen.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Switch,
    ActivityIndicator,
    Alert,
    Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

const RETENTION_OPTIONS = [
    { days: 30, label: '30 Days' },
    { days: 90, label: '90 Days (Standard)' },
    { days: 180, label: '180 Days' },
    { days: 365, label: '1 Year' },
    { days: 0, label: 'Indefinite (Forever)' },
];

export default function AuditSettingsScreen({ navigation }: { navigation: any }) {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [exporting, setExporting] = useState(false);

    // Settings state
    const [retentionDays, setRetentionDays] = useState(90);
    const [trackTasks, setTrackTasks] = useState(true);
    const [trackAttendance, setTrackAttendance] = useState(true);
    const [trackTimesheets, setTrackTimesheets] = useState(true);
    const [trackProjects, setTrackProjects] = useState(true);
    const [trackSettings, setTrackSettings] = useState(true);
    const [trackLeaves, setTrackLeaves] = useState(true);
    const [trackUserManagement, setTrackUserManagement] = useState(true);
    const [notifyCriticalEvents, setNotifyCriticalEvents] = useState(true);

    const fetchSettings = useCallback(async () => {
        try {
            setLoading(true);
            const res = await apiClient.get('/audit/settings');
            if (res.data) {
                const s = res.data;
                setRetentionDays(s.retentionDays !== undefined ? s.retentionDays : 90);
                setTrackTasks(s.trackTasks ?? true);
                setTrackAttendance(s.trackAttendance ?? true);
                setTrackTimesheets(s.trackTimesheets ?? true);
                setTrackProjects(s.trackProjects ?? true);
                setTrackSettings(s.trackSettings ?? true);
                setTrackLeaves(s.trackLeaves ?? true);
                setTrackUserManagement(s.trackUserManagement ?? true);
                setNotifyCriticalEvents(s.notifyCriticalEvents ?? true);
            }
        } catch (err) {
            console.error('Failed to load audit settings:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSettings();
    }, [fetchSettings]);

    const handleSave = async () => {
        try {
            setSaving(true);
            await apiClient.patch('/audit/settings', {
                retentionDays,
                trackTasks,
                trackAttendance,
                trackTimesheets,
                trackProjects,
                trackSettings,
                trackLeaves,
                trackUserManagement,
                notifyCriticalEvents,
            });

            Alert.alert(
                'Audit Settings Saved',
                'Compliance tracking rules and retention policy have been updated successfully.',
                [{ text: 'OK' }]
            );
        } catch (err: any) {
            Alert.alert(
                'Save Failed',
                err.response?.data?.message || 'Could not update audit settings'
            );
        } finally {
            setSaving(false);
        }
    };

    const handleExportAuditLogs = async () => {
        try {
            setExporting(true);
            const res = await apiClient.get('/audit/export');
            const data = res.data;

            if (!Array.isArray(data) || data.length === 0) {
                Alert.alert('Export Empty', 'No audit logs found to export.');
                return;
            }

            // Create CSV representation
            const headers = ['Timestamp', 'Category', 'Severity', 'Action', 'Summary', 'User', 'Role'];
            const rows = data.map((item: any) => [
                `"${item.timestamp || ''}"`,
                `"${item.category || ''}"`,
                `"${item.severity || ''}"`,
                `"${item.action || ''}"`,
                `"${(item.summary || '').replace(/"/g, '""')}"`,
                `"${item.userName || ''}"`,
                `"${item.userRole || ''}"`,
            ].join(','));

            const csvContent = [headers.join(','), ...rows].join('\n');

            await Share.share({
                title: 'Audit Trail Export',
                message: csvContent,
            });
        } catch (err: any) {
            console.error('Export failed:', err);
        } finally {
            setExporting(false);
        }
    };

    return (
        <SafeAreaView className="flex-1 bg-[#f4f4f5]" style={{ backgroundColor: colors.background }}>
            {/* Header */}
            <View className="px-[16px] pt-[8px] pb-[12px] bg-white border-b border-[#e4e4e7] flex-row items-center justify-between">
                <View className="flex-row items-center gap-[10px]">
                    <TouchableOpacity
                        className="w-[36px] h-[36px] rounded-full bg-[#f4f4f5] items-center justify-center"
                        onPress={() => navigation?.goBack()}
                        activeOpacity={0.7}
                    >
                        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M19 12H5M12 19l-7-7 7-7" />
                        </Svg>
                    </TouchableOpacity>

                    <View>
                        <Text className="text-[17px] font-extrabold text-[#09090b]">
                            Audit Settings
                        </Text>
                        <Text className="text-[11px] font-medium text-[#71717a]">
                            Retention, tracked events & compliance
                        </Text>
                    </View>
                </View>

                <TouchableOpacity
                    className="px-[14px] py-[8px] rounded-[8px] bg-[#09090b] items-center"
                    onPress={handleSave}
                    disabled={saving}
                    activeOpacity={0.8}
                >
                    {saving ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                        <Text className="text-[12px] font-bold text-white">Save</Text>
                    )}
                </TouchableOpacity>
            </View>

            {loading ? (
                <View className="flex-1 items-center justify-center p-[40px]">
                    <ActivityIndicator size="large" color="#09090b" />
                    <Text className="text-[13px] text-[#71717a] mt-[10px]">
                        Loading audit configuration...
                    </Text>
                </View>
            ) : (
                <ScrollView
                    className="flex-1"
                    contentContainerClassName="p-[16px] pb-[50px]"
                    showsVerticalScrollIndicator={false}
                >
                    {/* SECTION 1: LOG RETENTION POLICY */}
                    <View className="mb-[16px] p-[16px] bg-white rounded-[14px] border border-[#e4e4e7]">
                        <View className="flex-row items-center gap-[6px] mb-[4px]">
                            <Text className="text-[15px]">🗓️</Text>
                            <Text className="text-[14px] font-extrabold text-[#09090b]">
                                Data Retention Policy
                            </Text>
                        </View>
                        <Text className="text-[12px] text-[#71717a] mb-[12px] leading-[16px]">
                            Historical logs older than this duration will be archived automatically.
                        </Text>

                        <View className="gap-[8px]">
                            {RETENTION_OPTIONS.map((opt) => {
                                const isSelected = retentionDays === opt.days;
                                return (
                                    <TouchableOpacity
                                        key={opt.days}
                                        className={`flex-row items-center justify-between p-[12px] rounded-[10px] border ${
                                            isSelected
                                                ? 'bg-[#eff6ff] border-[#2563eb]'
                                                : 'bg-[#fafafa] border-[#e4e4e7]'
                                        }`}
                                        onPress={() => setRetentionDays(opt.days)}
                                        activeOpacity={0.7}
                                    >
                                        <Text
                                            className={`text-[13px] font-bold ${
                                                isSelected ? 'text-[#1d4ed8]' : 'text-[#27272a]'
                                            }`}
                                        >
                                            {opt.label}
                                        </Text>
                                        <View
                                            className={`w-[18px] h-[18px] rounded-full border items-center justify-center ${
                                                isSelected
                                                    ? 'border-[#2563eb] bg-[#2563eb]'
                                                    : 'border-[#d4d4d8] bg-white'
                                            }`}
                                        >
                                            {isSelected && (
                                                <View className="w-[8px] h-[8px] rounded-full bg-white" />
                                            )}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    {/* SECTION 2: TRACKED EVENT CATEGORIES */}
                    <View className="mb-[16px] p-[16px] bg-white rounded-[14px] border border-[#e4e4e7]">
                        <View className="flex-row items-center gap-[6px] mb-[4px]">
                            <Text className="text-[15px]">⚡</Text>
                            <Text className="text-[14px] font-extrabold text-[#09090b]">
                                Tracked Event Categories
                            </Text>
                        </View>
                        <Text className="text-[12px] text-[#71717a] mb-[14px] leading-[16px]">
                            Select which domain actions should be captured in the permanent audit trail.
                        </Text>

                        {/* Toggle Rows */}
                        {[
                            {
                                label: 'Tasks & Completions',
                                desc: 'Task creation, status updates, completion & assignments',
                                value: trackTasks,
                                setter: setTrackTasks,
                                icon: '✅',
                            },
                            {
                                label: 'Attendance & Geofencing',
                                desc: 'Shift overrides, geofence radius & check-in parameters',
                                value: trackAttendance,
                                setter: setTrackAttendance,
                                icon: '⏱️',
                            },
                            {
                                label: 'Timesheet Approvals',
                                desc: 'Weekly timesheet approvals, submissions & rejections',
                                value: trackTimesheets,
                                setter: setTrackTimesheets,
                                icon: '📊',
                            },
                            {
                                label: 'Projects & Milestones',
                                desc: 'New project creation, budget changes & client deliverables',
                                value: trackProjects,
                                setter: setTrackProjects,
                                icon: '📁',
                            },
                            {
                                label: 'Configuration & Settings',
                                desc: 'Changes to leave policy, task engine, work settings',
                                value: trackSettings,
                                setter: setTrackSettings,
                                icon: '⚙️',
                            },
                            {
                                label: 'Leave Balances & Approvals',
                                desc: 'Credit/debit balance adjustments and approval audits',
                                value: trackLeaves,
                                setter: setTrackLeaves,
                                icon: '🏖️',
                            },
                            {
                                label: 'User Account Management',
                                desc: 'Account provisioning, role assignments & deactivations',
                                value: trackUserManagement,
                                setter: setTrackUserManagement,
                                icon: '👤',
                            },
                        ].map((row, idx) => (
                            <View
                                key={row.label}
                                className={`flex-row items-center justify-between py-[12px] ${
                                    idx !== 0 ? 'border-t border-[#f4f4f5]' : ''
                                }`}
                            >
                                <View className="flex-1 mr-[12px]">
                                    <View className="flex-row items-center gap-[6px]">
                                        <Text className="text-[13px]">{row.icon}</Text>
                                        <Text className="text-[13px] font-bold text-[#09090b]">
                                            {row.label}
                                        </Text>
                                    </View>
                                    <Text className="text-[11px] text-[#71717a] mt-[2px] leading-[15px]">
                                        {row.desc}
                                    </Text>
                                </View>
                                <Switch
                                    value={row.value}
                                    onValueChange={row.setter}
                                    trackColor={{ false: '#e4e4e7', true: '#2563eb' }}
                                    thumbColor="#ffffff"
                                />
                            </View>
                        ))}
                    </View>

                    {/* SECTION 3: SECURITY ALERTS */}
                    <View className="mb-[16px] p-[16px] bg-white rounded-[14px] border border-[#e4e4e7]">
                        <View className="flex-row items-center gap-[6px] mb-[4px]">
                            <Text className="text-[15px]">🚨</Text>
                            <Text className="text-[14px] font-extrabold text-[#09090b]">
                                Security Notifications
                            </Text>
                        </View>
                        <Text className="text-[12px] text-[#71717a] mb-[12px] leading-[16px]">
                            Dispatch instant alerts on high-severity actions.
                        </Text>

                        <View className="flex-row items-center justify-between pt-[4px]">
                            <View className="flex-1 mr-[12px]">
                                <Text className="text-[13px] font-bold text-[#09090b]">
                                    Alert on Critical Events
                                </Text>
                                <Text className="text-[11px] text-[#71717a] mt-[2px] leading-[15px]">
                                    Notify Super Admins when system settings or employee balances are modified.
                                </Text>
                            </View>
                            <Switch
                                value={notifyCriticalEvents}
                                onValueChange={setNotifyCriticalEvents}
                                trackColor={{ false: '#e4e4e7', true: '#2563eb' }}
                                thumbColor="#ffffff"
                            />
                        </View>
                    </View>

                    {/* SECTION 4: EXPORT AUDIT LOGS */}
                    <View className="p-[16px] bg-white rounded-[14px] border border-[#e4e4e7]">
                        <View className="flex-row items-center gap-[6px] mb-[4px]">
                            <Text className="text-[15px]">📤</Text>
                            <Text className="text-[14px] font-extrabold text-[#09090b]">
                                Compliance & Legal Export
                            </Text>
                        </View>
                        <Text className="text-[12px] text-[#71717a] mb-[14px] leading-[16px]">
                            Export complete company activity logs as standard CSV for legal, HR, or SOC2 compliance.
                        </Text>

                        <TouchableOpacity
                            className="flex-row items-center justify-center p-[12px] rounded-[10px] bg-[#f4f4f5] border border-[#e4e4e7]"
                            onPress={handleExportAuditLogs}
                            disabled={exporting}
                            activeOpacity={0.7}
                        >
                            {exporting ? (
                                <ActivityIndicator size="small" color="#09090b" />
                            ) : (
                                <>
                                    <Text className="text-[13px] font-bold text-[#09090b] mr-[6px]">
                                        Export Audit Logs (CSV / Share)
                                    </Text>
                                    <Text className="text-[12px]">📄</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            )}
        </SafeAreaView>
    );
}
