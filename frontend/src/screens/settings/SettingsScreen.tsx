import React from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

export default function SettingsScreen({ navigation }: { navigation: any }) {
    return (
        <SafeAreaView className="flex-1 bg-[#f8fafc]" edges={['top', 'left', 'right']}>
            {/* Header */}
            <View className="flex-row items-center px-4 py-[14px] bg-[#ffffff] border-b" style={{ borderBottomColor: '#f1f5f9' }}>
                <TouchableOpacity
                    className="w-9 h-9 rounded-[18px] items-center justify-center bg-[#f1f5f9]"
                    onPress={() => navigation.goBack()}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>
                <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text className="text-[16px] font-bold text-[#09090b]">Settings & Configurations</Text>
                    <Text className="text-[11px] text-[#64748b] mt-[1px]">Manage company rules, timings & parameters</Text>
                </View>
            </View>

            <ScrollView
                className="flex-1"
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* ========================================================
                    CARD 1: ATTENDANCE & SHIFTS (NAVIGATES TO DEDICATED SCREEN)
                    ======================================================== */}
                <TouchableOpacity
                    className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] mb-[14px] overflow-hidden"
                    onPress={() => navigation.navigate('AttendanceSettings')}
                    activeOpacity={0.7}
                >
                    <View className="flex-row items-center p-4">
                        <View className="w-11 h-11 rounded-xl bg-[#e0f2fe] items-center justify-center">
                            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                                <Path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </Svg>
                        </View>
                        <View style={{ flex: 1, marginLeft: 14 }}>
                            <View className="flex-row items-center justify-between flex-wrap gap-[6px]">
                                <Text className="text-[14px] font-bold text-[#09090b] shrink">Attendance & Shift Rules</Text>
                                <View className="bg-[#dcfce7] px-2 py-[2px] rounded-lg shrink-0">
                                    <Text className="text-[10px] font-bold text-[#16a34a]">Configured</Text>
                                </View>
                            </View>
                            <Text className="text-[12px] text-[#64748b] mt-[3px] leading-[16px]">
                                Office timings, geofencing coordinates, grace period & reminders
                            </Text>
                        </View>
                        <Text className="text-[20px] font-semibold text-[#94a3b8] ml-2">›</Text>
                    </View>
                </TouchableOpacity>

                {/* ========================================================
                    CARD 2: LEAVE & QUOTA POLICIES
                    ======================================================== */}
                <TouchableOpacity
                    className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] mb-[14px] overflow-hidden"
                    onPress={() => navigation.navigate('LeaveSettings')}
                    activeOpacity={0.7}
                >
                    <View className="flex-row items-center p-4">
                        <View style={[styles.cardIconBox, { backgroundColor: '#fef3c7' }]}>
                            <Text style={{ fontSize: 20 }}>🏖️</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 14 }}>
                            <View className="flex-row items-center justify-between flex-wrap gap-[6px]">
                                <Text className="text-[14px] font-bold text-[#09090b] shrink">Leave Policies & Quotas</Text>
                                    <View className="bg-[#dcfce7] px-2 py-[2px] rounded-lg shrink-0">
                                        <Text className="text-[10px] font-bold text-[#16a34a]">Configured</Text>
                                    </View>
                                </View>
                                <Text className="text-[12px] text-[#64748b] mt-[3px] leading-[16px]">
                                    Annual allocations, carry-forward caps, sandwich rules & notice days
                                </Text>
                            </View>
                            <Text className="text-[20px] font-semibold text-[#94a3b8] ml-2">›</Text>
                        </View>
                </TouchableOpacity>

                {/* ========================================================
                    CARD 3: TASK ENGINE & ASSIGNEES
                    ======================================================== */}
                <TouchableOpacity
                    className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] mb-[14px] overflow-hidden"
                    onPress={() => navigation.navigate('TaskWorkflowSettings')}
                    activeOpacity={0.7}
                >
                    <View className="flex-row items-center p-4">
                        <View style={[styles.cardIconBox, { backgroundColor: '#e0e7ff' }]}>
                            <Text style={{ fontSize: 20 }}>📋</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 14 }}>
                            <View className="flex-row items-center justify-between flex-wrap gap-[6px]">
                                <Text className="text-[14px] font-bold text-[#09090b] shrink">Task Engine & Max Assignees</Text>
                                <View className="bg-[#dcfce7] px-2 py-[2px] rounded-lg shrink-0">
                                    <Text className="text-[10px] font-bold text-[#16a34a]">Configured</Text>
                                </View>
                            </View>
                            <Text className="text-[12px] text-[#64748b] mt-[3px] leading-[16px]">
                                Max assignees, watchers, individual WIP task limits & sequential prefixes
                            </Text>
                        </View>
                        <Text className="text-[20px] font-semibold text-[#94a3b8] ml-2">›</Text>
                    </View>
                </TouchableOpacity>

                {/* ========================================================
                    CARD 4: TIMESHEETS & WORKLOAD RULES
                    ======================================================== */}
                <TouchableOpacity
                    className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] mb-[14px] overflow-hidden"
                    onPress={() => navigation.navigate('WorkSettings')}
                    activeOpacity={0.7}
                >
                    <View className="flex-row items-center p-4">
                        <View style={[styles.cardIconBox, { backgroundColor: '#f3e8ff' }]}>
                            <Text style={{ fontSize: 20 }}>📊</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 14 }}>
                            <View className="flex-row items-center justify-between flex-wrap gap-[6px]">
                                <Text className="text-[14px] font-bold text-[#09090b] shrink">Timesheet & Work Settings</Text>
                                <View className="bg-[#dcfce7] px-2 py-[2px] rounded-lg shrink-0">
                                    <Text className="text-[10px] font-bold text-[#16a34a]">Configured</Text>
                                </View>
                            </View>
                            <Text className="text-[12px] text-[#64748b] mt-[3px] leading-[16px]">
                                Weekly auto-lock cutoffs, daily evening reminders & notification alert templates
                            </Text>
                        </View>
                        <Text className="text-[20px] font-semibold text-[#94a3b8] ml-2">›</Text>
                    </View>
                </TouchableOpacity>

                {/* ========================================================
                    CARD 5: AUDIT TRAIL & ACTIVITY LOGS
                    ======================================================== */}
                <TouchableOpacity
                    className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] mb-[14px] overflow-hidden"
                    onPress={() => navigation.navigate('AuditLog')}
                    activeOpacity={0.7}
                >
                    <View className="flex-row items-center p-4">
                        <View style={[styles.cardIconBox, { backgroundColor: '#eff6ff' }]}>
                            <Text style={{ fontSize: 20 }}>📋</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 14 }}>
                            <View className="flex-row items-center justify-between flex-wrap gap-[6px]">
                                <Text className="text-[14px] font-bold text-[#09090b] shrink">Audit Trail & Activity Logs</Text>
                                <View className="bg-[#dcfce7] px-2 py-[2px] rounded-lg shrink-0">
                                    <Text className="text-[10px] font-bold text-[#16a34a]">Live</Text>
                                </View>
                            </View>
                            <Text className="text-[12px] text-[#64748b] mt-[3px] leading-[16px]">
                                Category-segregated activity logs for tasks, attendance, settings, projects & balance edits
                            </Text>
                        </View>
                        <Text className="text-[20px] font-semibold text-[#94a3b8] ml-2">›</Text>
                    </View>
                </TouchableOpacity>

                {/* ========================================================
                    CARD 6: AUDIT SETTINGS & RETENTION
                    ======================================================== */}
                <TouchableOpacity
                    className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] mb-[14px] overflow-hidden"
                    onPress={() => navigation.navigate('AuditSettings')}
                    activeOpacity={0.7}
                >
                    <View className="flex-row items-center p-4">
                        <View style={[styles.cardIconBox, { backgroundColor: '#fef2f2' }]}>
                            <Text style={{ fontSize: 20 }}>🛡️</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 14 }}>
                            <View className="flex-row items-center justify-between flex-wrap gap-[6px]">
                                <Text className="text-[14px] font-bold text-[#09090b] shrink">Audit Settings & Retention</Text>
                                <View className="bg-[#dcfce7] px-2 py-[2px] rounded-lg shrink-0">
                                    <Text className="text-[10px] font-bold text-[#16a34a]">Active</Text>
                                </View>
                            </View>
                            <Text className="text-[12px] text-[#64748b] mt-[3px] leading-[16px]">
                                Configure retention duration, domain tracking toggles & legal compliance export
                            </Text>
                        </View>
                        <Text className="text-[20px] font-semibold text-[#94a3b8] ml-2">›</Text>
                    </View>
                </TouchableOpacity>
                {/* ========================================================
                    CARD 7: NOTIFICATION PREFERENCES
                    ======================================================== */}
                <TouchableOpacity
                    className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] mb-[14px] overflow-hidden"
                    onPress={() => navigation.navigate('NotificationSettings')}
                    activeOpacity={0.7}
                >
                    <View className="flex-row items-center p-4">
                        <View style={[styles.cardIconBox, { backgroundColor: '#fef3c7' }]}>
                            <Text style={{ fontSize: 20 }}>🔔</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 14 }}>
                            <View className="flex-row items-center justify-between flex-wrap gap-[6px]">
                                <Text className="text-[14px] font-bold text-[#09090b] shrink">Notification Preferences</Text>
                                <View className="bg-[#e0f2fe] px-2 py-[2px] rounded-lg shrink-0">
                                    <Text className="text-[10px] font-bold text-[#0284c7]">Configurable</Text>
                                </View>
                            </View>
                            <Text className="text-[12px] text-[#64748b] mt-[3px] leading-[16px]">
                                Choose which alerts are needed (tasks, leaves, shift check-ins, reminders & holidays)
                            </Text>
                        </View>
                        <Text className="text-[20px] font-semibold text-[#94a3b8] ml-2">›</Text>
                    </View>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeContainer: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    headerBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f1f5f9',
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#09090b',
    },
    headerSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40,
    },
    card: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 14,
        overflow: 'hidden',
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    cardIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#e0f2fe',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 6,
    },
    cardTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
        flexShrink: 1,
    },
    activeTag: {
        backgroundColor: '#dcfce7',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
        flexShrink: 0,
    },
    activeTagText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#16a34a',
    },
    cardSub: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 3,
        lineHeight: 16,
    },
    chevronIcon: {
        fontSize: 20,
        fontWeight: '600',
        color: '#94a3b8',
        marginLeft: 8,
    },
});
