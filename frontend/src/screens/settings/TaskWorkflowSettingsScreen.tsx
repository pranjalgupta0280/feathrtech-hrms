import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    ScrollView,
    TextInput,
    Switch,
    Alert,
    Modal,
    FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import apiClient from '../../api/client';

interface EmployeeItem {
    id: string;
    name: string;
    employeeCode: string;
    department: string;
    designation: string;
    maxConcurrentTasks: number;
    hasCustomWip?: boolean;
    warnLeaveOverlap: boolean;
}

export default function TaskWorkflowSettingsScreen({ navigation }: { navigation: any }) {
    // Loading & Saving states
    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);

    // Target Scope State: All Employees vs Specific Employees
    const [employees, setEmployees] = useState<EmployeeItem[]>([]);
    const [isAllEmployees, setIsAllEmployees] = useState<boolean>(true);
    const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
    const [modalVisible, setModalVisible] = useState<boolean>(false);
    const [searchQuery, setSearchQuery] = useState<string>('');

    // Workflow Configuration States
    const [maxConcurrentTasks, setMaxConcurrentTasks] = useState<number>(5);
    const [defaultWipLimit, setDefaultWipLimit] = useState<number>(5);
    const [maxAssignees, setMaxAssignees] = useState<number>(10);
    const [maxWatchers, setMaxWatchers] = useState<number>(10);
    const [defaultSprintDurationDays, setDefaultSprintDurationDays] = useState<number>(14);
    const [overdueGraceDays, setOverdueGraceDays] = useState<number>(1);
    const [taskCodePrefix, setTaskCodePrefix] = useState<string>('TK-');
    const [warnLeaveOverlap, setWarnLeaveOverlap] = useState<boolean>(true);
    const [autoCloseOnSubtasksDone, setAutoCloseOnSubtasksDone] = useState<boolean>(false);
    const [timeLogLockDay, setTimeLogLockDay] = useState<string>('Monday (11:59 PM)');
    const [dailyTimesheetReminder, setDailyTimesheetReminder] = useState<boolean>(true);
    const [reminderTime, setReminderTime] = useState<string>('18:00');

    // Fetch Overview (Work Settings & Active Employees)
    const fetchSettings = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get('/admin/work-settings');
            if (res.data) {
                const fetchedEmployees: EmployeeItem[] = res.data.employees || [];
                setEmployees(fetchedEmployees);

                const s = res.data.settings || res.data;
                if (s) {
                    if (s.defaultWipLimit != null) {
                        setMaxConcurrentTasks(s.defaultWipLimit);
                        setDefaultWipLimit(s.defaultWipLimit);
                    }
                    if (s.maxAssignees != null) setMaxAssignees(s.maxAssignees);
                    if (s.maxWatchers != null) setMaxWatchers(s.maxWatchers);
                    if (s.defaultSprintDurationDays != null) setDefaultSprintDurationDays(s.defaultSprintDurationDays);
                    if (s.overdueGraceDays != null) setOverdueGraceDays(s.overdueGraceDays);
                    if (s.taskCodePrefix) setTaskCodePrefix(s.taskCodePrefix);
                    if (s.warnLeaveOverlap !== undefined) setWarnLeaveOverlap(s.warnLeaveOverlap);
                    if (s.autoCloseOnSubtasksDone !== undefined) setAutoCloseOnSubtasksDone(s.autoCloseOnSubtasksDone);
                    if (s.timeLogLockDay) setTimeLogLockDay(s.timeLogLockDay);
                    if (s.dailyTimesheetReminder !== undefined) setDailyTimesheetReminder(s.dailyTimesheetReminder);
                    if (s.reminderTime) setReminderTime(s.reminderTime);
                }
            }
        } catch {
            // Keep resilient
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSettings();
    }, [fetchSettings]);

    // Fast filter for employee search in modal
    const filteredEmployees = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return employees;
        return employees.filter(
            (e) =>
                (e.name && e.name.toLowerCase().includes(q)) ||
                (e.department && e.department.toLowerCase().includes(q)) ||
                (e.employeeCode && e.employeeCode.toLowerCase().includes(q)) ||
                (e.designation && e.designation.toLowerCase().includes(q))
        );
    }, [employees, searchQuery]);

    // Choose "All Employees"
    const handleSelectAllScope = () => {
        setIsAllEmployees(true);
        setSelectedEmployeeIds([]);
        setMaxConcurrentTasks(defaultWipLimit);
        setModalVisible(false);
    };

    // Toggle single employee selection
    const handleToggleEmployee = (empId: string) => {
        setIsAllEmployees(false);
        setSelectedEmployeeIds((prev) => {
            const next = prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId];
            if (next.length === 1) {
                const emp = employees.find((e) => e.id === next[0]);
                setMaxConcurrentTasks(emp?.maxConcurrentTasks != null ? emp.maxConcurrentTasks : defaultWipLimit);
            } else if (next.length === 0) {
                setIsAllEmployees(true);
                setMaxConcurrentTasks(defaultWipLimit);
            }
            return next;
        });
    };

    // Toggle select all filtered employees
    const handleToggleSelectAllInCustom = () => {
        setIsAllEmployees(false);
        if (selectedEmployeeIds.length === filteredEmployees.length && filteredEmployees.length > 0) {
            setSelectedEmployeeIds([]);
            setIsAllEmployees(true);
            setMaxConcurrentTasks(defaultWipLimit);
        } else {
            setSelectedEmployeeIds(filteredEmployees.map((e) => e.id));
        }
    };

    // Remove single employee from badges on main screen
    const handleRemoveSelectedEmployee = (empId: string) => {
        setSelectedEmployeeIds((prev) => {
            const next = prev.filter((id) => id !== empId);
            if (next.length === 0) {
                setIsAllEmployees(true);
                setMaxConcurrentTasks(defaultWipLimit);
            } else if (next.length === 1) {
                const emp = employees.find((e) => e.id === next[0]);
                setMaxConcurrentTasks(emp?.maxConcurrentTasks != null ? emp.maxConcurrentTasks : defaultWipLimit);
            }
            return next;
        });
    };

    // Save Task & Workflow Configuration
    const handleSaveSettings = async () => {
        if (!isAllEmployees && selectedEmployeeIds.length === 0) {
            Alert.alert('No Employees Selected', 'Please select at least one employee or switch to All Employees.');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                targetScope: isAllEmployees ? 'all' : 'custom',
                userIds: isAllEmployees ? [] : selectedEmployeeIds,
                maxConcurrentTasks,
                maxAssignees,
                maxWatchers,
                defaultSprintDurationDays,
                overdueGraceDays,
                taskCodePrefix: taskCodePrefix.trim() || 'TK-',
                warnLeaveOverlap,
                autoCloseOnSubtasksDone,
                timeLogLockDay: timeLogLockDay.trim(),
                dailyTimesheetReminder,
                reminderTime: reminderTime.trim(),
            };

            await apiClient.patch('/admin/work-settings', payload);
            Alert.alert(
                'Settings Saved',
                isAllEmployees
                    ? 'Task engine and workflow settings saved successfully for all employees.'
                    : `Workload limit of ${maxConcurrentTasks} tasks saved for ${selectedEmployeeIds.length} selected employee(s).`
            );
            fetchSettings();
        } catch (err: any) {
            Alert.alert('Save Failed', err.response?.data?.message || 'Failed to save work settings.');
        } finally {
            setSaving(false);
        }
    };

    // Preset Options
    const WIP_PRESETS = [2, 3, 5, 8, 10];
    const ASSIGNEE_PRESETS = [1, 3, 5, 10, 15, 20];
    const WATCHER_PRESETS = [3, 5, 10, 15, 20];
    const SPRINT_DAYS_PRESETS = [7, 14, 21, 30];
    const GRACE_DAYS_PRESETS = [0, 1, 2, 3];
    const LOCK_DAY_PRESETS = ['Monday (11:59 PM)', 'Sunday (11:59 PM)', 'Friday (6:00 PM)'];
    const REMINDER_TIME_PRESETS = ['17:30', '18:00', '18:30', '19:00'];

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
                        <Text className="text-[16px] font-bold text-[#09090b]">Task & Workflow Settings</Text>
                        <Text className="text-[11px] text-[#64748b] mt-[1px]">Assignee limits, WIP limits & task automation</Text>
                    </View>
                </View>

                {loading ? (
                    <View className="flex-1 items-center justify-center p-5">
                        <ActivityIndicator size="large" color="#0284c7" />
                        <Text className="text-[13px] text-[#64748b] mt-[10px]">Loading task and workflow configurations...</Text>
                    </View>
                ) : (
                    <ScrollView
                        className="flex-1"
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                    >
                        {/* TARGET SCOPE SELECTION DROPDOWN */}
                        <View className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] p-4 mb-[14px]">
                            <Text className="text-[11px] font-bold text-[#475569] uppercase tracking-[0.3px] mb-[6px]">CONFIGURATION TARGET SCOPE</Text>
                            <TouchableOpacity
                                className="flex-row items-center bg-[#f8fafc] border-[1.5px] border-[#e2e8f0] rounded-xl p-3 mt-1"
                                onPress={() => setModalVisible(true)}
                                activeOpacity={0.7}
                            >
                                <View className="w-[38px] h-[38px] rounded-lg bg-[#e0e7ff] items-center justify-center">
                                    <Text className="text-[18px]">{isAllEmployees ? '🏢' : '👥'}</Text>
                                </View>
                                <View style={{ flex: 1, marginHorizontal: 10 }}>
                                    <Text className="text-[13px] font-bold text-[#0f172a]">
                                        {isAllEmployees
                                            ? 'All Employees (Company Default)'
                                            : `${selectedEmployeeIds.length} Employee${selectedEmployeeIds.length === 1 ? '' : 's'} Selected`}
                                    </Text>
                                    <Text className="text-[11px] text-[#64748b] mt-[2px]">
                                        {isAllEmployees
                                            ? `Standard task limits & workflows apply to all ${employees.length} members`
                                            : 'Custom WIP task limit override for selected team members'}
                                    </Text>
                                </View>
                                <View className="px-2 py-1">
                                    <Text className="text-[12px] text-[#64748b] font-bold">▼</Text>
                                </View>
                            </TouchableOpacity>

                            {/* Selected employee badges when custom selection is active */}
                            {!isAllEmployees && (
                                <View className="mt-3 pt-3 border-t" style={{ borderTopColor: '#f1f5f9' }}>
                                    <View className="flex-row items-center justify-between mb-2">
                                        <Text className="text-[11px] font-bold text-[#475569]">
                                            Selected Staff ({selectedEmployeeIds.length}):
                                        </Text>
                                        <View style={{ flexDirection: 'row', gap: 10 }}>
                                            <TouchableOpacity
                                                onPress={() => setModalVisible(true)}
                                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                            >
                                                <Text className="text-[11px] font-bold text-[#0284c7]">+ Add / Edit</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                onPress={handleSelectAllScope}
                                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                            >
                                                <Text style={[styles.manageLinkText, { color: '#ef4444' }]}>
                                                    Reset to All
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>

                                    <View className="flex-row flex-wrap gap-[6px]">
                                        {selectedEmployeeIds.map((id) => {
                                            const emp = employees.find((e) => e.id === id);
                                            if (!emp) return null;
                                            const hasCustom = emp.hasCustomWip || (emp.maxConcurrentTasks != null && emp.maxConcurrentTasks !== defaultWipLimit);
                                            return (
                                                        <View key={id} style={[styles.employeeBadge, hasCustom && styles.employeeBadgeCustom]}>
                                                            <Text style={[styles.employeeBadgeText, hasCustom && styles.employeeBadgeTextCustom]} numberOfLines={1}>
                                                                👤 {emp.name} {hasCustom ? '⚡' : ''}
                                                            </Text>
                                                            <TouchableOpacity
                                                                onPress={() => handleRemoveSelectedEmployee(id)}
                                                                style={[styles.removeBadgeBtn, hasCustom && styles.removeBadgeBtnCustom]}
                                                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                                            >
                                                                <Text style={[styles.removeBadgeText, hasCustom && styles.removeBadgeTextCustom]}>✕</Text>
                                                            </TouchableOpacity>
                                                        </View>
                                                        );
                                        })}
                                                </View>
                                </View>
                            )}
                                </View>

                        {/* SECTION 1: WORKLOAD & WIP TASK LIMITS */}
                                {(() => {
                                    const singleEmp = selectedEmployeeIds.length === 1 ? employees.find((e) => e.id === selectedEmployeeIds[0]) : null;
                                    const isWipModified = !isAllEmployees && (maxConcurrentTasks !== defaultWipLimit);
                                    const empLabel = singleEmp ? singleEmp.name : `${selectedEmployeeIds.length} Staff`;

                            return (
                            <View style={[styles.sectionCard, isWipModified && styles.sectionCardModified]}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                    <Text className="text-[14px] font-bold text-[#09090b] mb-1">⚡ Workload & In-Progress Task Limits (WIP)</Text>
                                    {isWipModified ? (
                                        <View className="bg-[#4f46e5] px-2 py-[3px] rounded-md">
                                            <Text className="text-[10px] font-bold text-[#ffffff]">
                                                ⚡ Custom WIP for {singleEmp ? singleEmp.name.split(' ')[0] : 'Staff'}
                                            </Text>
                                        </View>
                                    ) : (
                                        !isAllEmployees && (
                                            <View className="bg-[#f1f5f9] px-[7px] py-[2px] rounded-md">
                                                <Text className="text-[10px] font-semibold text-[#64748b]">✓ Matches Default</Text>
                                            </View>
                                        )
                                    )}
                                </View>

                                <Text className="text-[11px] text-[#64748b] mb-2">
                                    Saved Initial Company WIP: <Text className="font-bold text-[#0f172a]">{defaultWipLimit} Tasks</Text>
                                </Text>

                                {/* Explanation banner if modified specifically for employee */}
                                {isWipModified && (
                                    <View className="bg-[#e0e7ff] border-[#c7d2fe] border rounded-lg p-2 mb-[10px] flex-row items-center justify-between flex-wrap gap-[6px]">
                                        <Text className="text-[11px] text-[#3730a3] flex-1">
                                            ⚡ Changed specifically for <Text style={{ fontWeight: '700' }}>{empLabel}</Text>: <Text style={{ fontWeight: '800', color: '#4338ca' }}>{maxConcurrentTasks} Tasks</Text> (Default: {defaultWipLimit} Tasks)
                                        </Text>
                                        <TouchableOpacity
                                            className="bg-[#4f46e5] px-2 py-1 rounded-md"
                                            onPress={() => setMaxConcurrentTasks(defaultWipLimit)}
                                            activeOpacity={0.7}
                                        >
                                            <Text className="text-[10px] font-bold text-[#ffffff]">↺ Revert to Default ({defaultWipLimit})</Text>
                                        </TouchableOpacity>
                                    </View>
                                )}

                                <Text style={[styles.inputLabel, { marginTop: 10 }]}>
                                    {isAllEmployees
                                        ? 'MAX CONCURRENT TASKS PER USER (DEFAULT WIP LIMIT)'
                                        : 'MAX CONCURRENT TASKS (SELECTED EMPLOYEES)'}
                                </Text>
                                <View className="flex-row flex-wrap gap-[6px] mb-2">
                                    {WIP_PRESETS.map((limit) => (
                                        <TouchableOpacity
                                            key={limit}
                                            style={[
                                                styles.chip,
                                                maxConcurrentTasks === limit && styles.chipActive,
                                                limit === defaultWipLimit && maxConcurrentTasks !== limit && styles.chipDefaultRef,
                                            ]}
                                            onPress={() => setMaxConcurrentTasks(limit)}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    maxConcurrentTasks === limit && styles.chipTextActive,
                                                    limit === defaultWipLimit && maxConcurrentTasks !== limit && styles.chipDefaultRefText,
                                                ]}
                                            >
                                                {limit} Tasks{limit === defaultWipLimit ? ' (Default)' : ''}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <TextInput
                                    style={[styles.textInput, isWipModified && styles.textInputModified]}
                                    value={String(maxConcurrentTasks)}
                                    onChangeText={(v) => setMaxConcurrentTasks(parseInt(v, 10) || 1)}
                                    keyboardType="numeric"
                                    placeholder="Max concurrent tasks"
                                    placeholderTextColor="#94a3b8"
                                />
                            </View>
                            );
                        })()}

                            {/* SECTION 2: TASK ASSIGNMENTS & WATCHERS LIMITS */}
                            <View className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] p-4 mb-[14px]">
                                <Text className="text-[14px] font-bold text-[#09090b] mb-1">👥 Task Assignment & Collaboration Limits</Text>

                                <Text className="text-[11px] font-bold text-[#475569] uppercase tracking-[0.3px] mb-[6px]">MAX ASSIGNEES PER TASK</Text>
                                <View className="flex-row flex-wrap gap-[6px] mb-2">
                                    {ASSIGNEE_PRESETS.map((num) => (
                                        <TouchableOpacity
                                            key={num}
                                            style={[styles.chip, maxAssignees === num && styles.chipActive]}
                                            onPress={() => setMaxAssignees(num)}
                                        >
                                            <Text style={[styles.chipText, maxAssignees === num && styles.chipTextActive]}>
                                                {num} Max
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <TextInput
                                    className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                    value={String(maxAssignees)}
                                    onChangeText={(v) => setMaxAssignees(parseInt(v, 10) || 1)}
                                    keyboardType="numeric"
                                    placeholder="Maximum assignees"
                                    placeholderTextColor="#94a3b8"
                                />

                                <Text style={[styles.inputLabel, { marginTop: 8 }]}>MAX WATCHERS PER TASK</Text>
                                <View className="flex-row flex-wrap gap-[6px] mb-2">
                                    {WATCHER_PRESETS.map((num) => (
                                        <TouchableOpacity
                                            key={num}
                                            style={[styles.chip, maxWatchers === num && styles.chipActive]}
                                            onPress={() => setMaxWatchers(num)}
                                        >
                                            <Text style={[styles.chipText, maxWatchers === num && styles.chipTextActive]}>
                                                {num} Max
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <TextInput
                                    className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                    value={String(maxWatchers)}
                                    onChangeText={(v) => setMaxWatchers(parseInt(v, 10) || 1)}
                                    keyboardType="numeric"
                                    placeholder="Maximum watchers"
                                    placeholderTextColor="#94a3b8"
                                />
                            </View>

                            {/* SECTION 3: SPRINT DURATION & SEQUENTIAL CODING */}
                            <View className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] p-4 mb-[14px]">
                                <Text className="text-[14px] font-bold text-[#09090b] mb-1">⏱️ Delivery Cycles & Sequential Coding</Text>

                                <Text className="text-[11px] font-bold text-[#475569] uppercase tracking-[0.3px] mb-[6px]">DEFAULT TASK / SPRINT DURATION (DAYS)</Text>
                                <View className="flex-row flex-wrap gap-[6px] mb-2">
                                    {SPRINT_DAYS_PRESETS.map((days) => (
                                        <TouchableOpacity
                                            key={days}
                                            style={[styles.chip, defaultSprintDurationDays === days && styles.chipActive]}
                                            onPress={() => setDefaultSprintDurationDays(days)}
                                        >
                                            <Text style={[styles.chipText, defaultSprintDurationDays === days && styles.chipTextActive]}>
                                                {days} Days
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <TextInput
                                    className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                    value={String(defaultSprintDurationDays)}
                                    onChangeText={(v) => setDefaultSprintDurationDays(parseInt(v, 10) || 1)}
                                    keyboardType="numeric"
                                    placeholder="Duration in days"
                                    placeholderTextColor="#94a3b8"
                                />

                                <Text style={[styles.inputLabel, { marginTop: 8 }]}>OVERDUE GRACE PERIOD (DAYS)</Text>
                                <View className="flex-row flex-wrap gap-[6px] mb-2">
                                    {GRACE_DAYS_PRESETS.map((days) => (
                                        <TouchableOpacity
                                            key={days}
                                            style={[styles.chip, overdueGraceDays === days && styles.chipActive]}
                                            onPress={() => setOverdueGraceDays(days)}
                                        >
                                            <Text style={[styles.chipText, overdueGraceDays === days && styles.chipTextActive]}>
                                                {days === 0 ? '0d (Strict)' : `${days} Days`}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <TextInput
                                    className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                    value={String(overdueGraceDays)}
                                    onChangeText={(v) => setOverdueGraceDays(parseInt(v, 10) || 0)}
                                    keyboardType="numeric"
                                    placeholder="Grace period in days"
                                    placeholderTextColor="#94a3b8"
                                />

                                <Text style={[styles.inputLabel, { marginTop: 8 }]}>TASK CODE IDENTIFIER PREFIX</Text>
                                <TextInput
                                    className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                    value={taskCodePrefix}
                                    onChangeText={setTaskCodePrefix}
                                    placeholder="e.g. TK- or PMS-"
                                    placeholderTextColor="#94a3b8"
                                    autoCapitalize="characters"
                                />
                                <Text className="text-[11px] text-[#64748b] mb-[10px]" style={{ marginTop: -4 }}>
                                    Sequential tasks generated in projects will use this prefix (e.g. {taskCodePrefix}101).
                                </Text>
                            </View>

                            {/* SECTION 4: AVAILABILITY & AUTOMATION SAFEGUARDS */}
                            <View className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] p-4 mb-[14px]">
                                <Text className="text-[14px] font-bold text-[#09090b] mb-1">🛡️ Safeguards & Workflow Automation</Text>

                                {/* Warn on Leave / Holiday Overlap */}
                                <View className="flex-row items-center justify-between bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-3 mt-[6px] mb-[10px]">
                                    <View style={{ flex: 1, marginRight: 10 }}>
                                        <Text className="text-[13px] font-bold text-[#0f172a]">Warn on Leave / Holiday Overlap</Text>
                                        <Text className="text-[11px] text-[#64748b] mt-[2px] leading-[15px]">
                                            Alerts managers if assigning a task with due date falling on an employee's approved leave or declared holiday.
                                        </Text>
                                    </View>
                                    <Switch
                                        value={warnLeaveOverlap}
                                        onValueChange={setWarnLeaveOverlap}
                                        trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                        thumbColor={warnLeaveOverlap ? '#0284c7' : '#f8fafc'}
                                    />
                                </View>

                                {/* Auto-Complete Task on All Subtasks Done */}
                                <View className="flex-row items-center justify-between bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-3 mt-[6px] mb-[10px]">
                                    <View style={{ flex: 1, marginRight: 10 }}>
                                        <Text className="text-[13px] font-bold text-[#0f172a]">Auto-Complete on Subtasks Done</Text>
                                        <Text className="text-[11px] text-[#64748b] mt-[2px] leading-[15px]">
                                            Automatically moves parent task status to 'Done' when 100% of its subtasks are marked completed.
                                        </Text>
                                    </View>
                                    <Switch
                                        value={autoCloseOnSubtasksDone}
                                        onValueChange={setAutoCloseOnSubtasksDone}
                                        trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                        thumbColor={autoCloseOnSubtasksDone ? '#0284c7' : '#f8fafc'}
                                    />
                                </View>
                            </View>

                            {/* SECTION 5: TIMESHEET SUBMISSION RULES */}
                            <View className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] p-4 mb-[14px]">
                                <Text className="text-[14px] font-bold text-[#09090b] mb-1">⏰ Timesheet Submission & Reminders</Text>

                                <Text className="text-[11px] font-bold text-[#475569] uppercase tracking-[0.3px] mb-[6px]">WEEKLY TIMESHEET LOCK CUTOFF</Text>
                                <View className="flex-row flex-wrap gap-[6px] mb-2">
                                    {LOCK_DAY_PRESETS.map((preset) => (
                                        <TouchableOpacity
                                            key={preset}
                                            style={[styles.chip, timeLogLockDay === preset && styles.chipActive]}
                                            onPress={() => setTimeLogLockDay(preset)}
                                        >
                                            <Text style={[styles.chipText, timeLogLockDay === preset && styles.chipTextActive]}>
                                                {preset}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <TextInput
                                    className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                    value={timeLogLockDay}
                                    onChangeText={setTimeLogDay => setTimeLogLockDay(setTimeLogDay)}
                                    placeholder="e.g. Monday (11:59 PM)"
                                    placeholderTextColor="#94a3b8"
                                />

                                {/* Daily Reminder Toggle */}
                                <View className="flex-row items-center justify-between bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-3 mt-[6px] mb-[10px]">
                                    <View style={{ flex: 1, marginRight: 10 }}>
                                        <Text className="text-[13px] font-bold text-[#0f172a]">Daily Timesheet Reminder</Text>
                                        <Text className="text-[11px] text-[#64748b] mt-[2px] leading-[15px]">
                                            Send push notification reminders to employees with unlogged hours on working days.
                                        </Text>
                                    </View>
                                    <Switch
                                        value={dailyTimesheetReminder}
                                        onValueChange={setDailyTimesheetReminder}
                                        trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                        thumbColor={dailyTimesheetReminder ? '#0284c7' : '#f8fafc'}
                                    />
                                </View>

                                {dailyTimesheetReminder && (
                                    <View style={{ marginTop: 6 }}>
                                        <Text className="text-[11px] font-bold text-[#475569] uppercase tracking-[0.3px] mb-[6px]">REMINDER PUSH TIME (24H)</Text>
                                        <View className="flex-row flex-wrap gap-[6px] mb-2">
                                            {REMINDER_TIME_PRESETS.map((t) => (
                                                <TouchableOpacity
                                                    key={t}
                                                    style={[styles.chip, reminderTime === t && styles.chipActive]}
                                                    onPress={() => setReminderTime(t)}
                                                >
                                                    <Text style={[styles.chipText, reminderTime === t && styles.chipTextActive]}>
                                                        {t}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                        <TextInput
                                            className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                            value={reminderTime}
                                            onChangeText={setReminderTime}
                                            placeholder="e.g. 18:00"
                                            placeholderTextColor="#94a3b8"
                                        />
                                    </View>
                                )}
                            </View>

                            {/* SAVE BUTTON */}
                            <TouchableOpacity
                                className="bg-[#4f46e5] rounded-lg py-[14px] items-center justify-center mt-[6px]"
                                onPress={handleSaveSettings}
                                disabled={saving}
                                activeOpacity={0.8}
                            >
                                {saving ? (
                                    <ActivityIndicator size="small" color="#ffffff" />
                                ) : (
                                    <Text className="text-[14px] font-bold text-[#ffffff]">
                                        {isAllEmployees
                                            ? 'Save Task & Workflow Settings (All Employees)'
                                            : `Save Workload Limits for ${selectedEmployeeIds.length} Selected Staff`}
                                    </Text>
                                )}
                            </TouchableOpacity>
                    </ScrollView>
                )}

                {/* EMPLOYEE MULTI-SELECT & SCOPE MODAL */}
                <Modal
                    visible={modalVisible}
                    animationType="slide"
                    transparent={true}
                    onRequestClose={() => setModalVisible(false)}
                >
                    <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
                        <View className="bg-[#ffffff] px-4 pt-4 pb-6" style={{ borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '85%' }}>
                            {/* Modal Header */}
                            <View className="flex-row items-center justify-between pb-3 border-b" style={{ borderBottomColor: '#f1f5f9' }}>
                                <View>
                                    <Text className="text-[16px] font-bold text-[#09090b]">Select Target Scope</Text>
                                    <Text className="text-[11px] text-[#64748b] mt-[1px]">Configure company-wide or specific employees</Text>
                                </View>
                                <TouchableOpacity
                                    className="w-8 h-8 rounded-2xl bg-[#f1f5f9] items-center justify-center"
                                    onPress={() => setModalVisible(false)}
                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                >
                                    <Text className="text-[13px] text-[#64748b] font-bold">✕</Text>
                                </TouchableOpacity>
                            </View>

                            {/* Option 1: All Employees */}
                            <TouchableOpacity
                                style={[styles.allEmployeesOption, isAllEmployees && styles.allEmployeesOptionActive]}
                                onPress={handleSelectAllScope}
                                activeOpacity={0.7}
                            >
                                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                    <Text style={{ fontSize: 22, marginRight: 12 }}>🏢</Text>
                                    <View style={{ flex: 1 }}>
                                        <Text style={[styles.allOptionTitle, isAllEmployees && styles.allOptionTitleActive]}>
                                            All Employees (Company Default)
                                        </Text>
                                        <Text className="text-[11px] text-[#64748b] mt-[2px]">
                                            Applies standard WIP limits & rules to all {employees.length} members
                                        </Text>
                                    </View>
                                </View>
                                <View style={[styles.radioCircle, isAllEmployees && styles.radioCircleActive]}>
                                    {isAllEmployees && <View className="w-[10px] h-[10px] rounded-[5px] bg-[#4f46e5]" />}
                                </View>
                            </TouchableOpacity>

                            <View className="flex-row items-center my-[14px]">
                                <View className="flex-1 h-[1px] bg-[#e2e8f0]" />
                                <Text className="text-[10px] font-bold text-[#94a3b8] mx-[10px] tracking-[0.5px]">OR SELECT MULTIPLE EMPLOYEES</Text>
                                <View className="flex-1 h-[1px] bg-[#e2e8f0]" />
                            </View>

                            {/* Search and Action Bar */}
                            <View className="relative mb-2">
                                <TextInput
                                    className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-2 text-[13px] text-[#09090b] pr-8"
                                    placeholder="🔍 Search name, dept, or code..."
                                    placeholderTextColor="#94a3b8"
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                    autoCapitalize="none"
                                />
                                {searchQuery.length > 0 && (
                                    <TouchableOpacity
                                        className="absolute" style={{ right: 10, top: 10 }}
                                        onPress={() => setSearchQuery('')}
                                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                    >
                                        <Text style={{ color: '#94a3b8', fontSize: 13, fontWeight: '700' }}>✕</Text>
                                    </TouchableOpacity>
                                )}
                            </View>

                            <View className="flex-row items-center justify-between mb-2 px-[2px]">
                                <Text className="text-[11px] font-semibold text-[#64748b]">
                                    {!isAllEmployees ? selectedEmployeeIds.length : 0} of {employees.length} selected
                                </Text>
                                <TouchableOpacity
                                    className="px-2 py-[3px] rounded-md bg-[#f1f5f9]"
                                    onPress={handleToggleSelectAllInCustom}
                                >
                                    <Text className="text-[11px] font-bold text-[#4f46e5]">
                                        {!isAllEmployees &&
                                            selectedEmployeeIds.length === filteredEmployees.length &&
                                            filteredEmployees.length > 0
                                            ? 'Deselect All'
                                            : 'Select All Filtered'}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {/* Fast Scrollable list of employees */}
                            <FlatList
                                data={filteredEmployees}
                                keyExtractor={(item) => item.id}
                                showsVerticalScrollIndicator={false}
                                style={{ maxHeight: 320 }}
                                initialNumToRender={15}
                                maxToRenderPerBatch={20}
                                renderItem={({ item }) => {
                                    const isSelected = !isAllEmployees && selectedEmployeeIds.includes(item.id);
                                    const hasCustom = item.hasCustomWip || (item.maxConcurrentTasks != null && item.maxConcurrentTasks !== defaultWipLimit);

                                    return (
                                        <TouchableOpacity
                                            style={[styles.empListItem, isSelected && styles.empListItemSelected]}
                                            onPress={() => handleToggleEmployee(item.id)}
                                            activeOpacity={0.7}
                                        >
                                            <View style={[styles.empCheckbox, isSelected && styles.empCheckboxSelected]}>
                                                {isSelected && <Text className="text-[#ffffff] text-[12px] font-extrabold">✓</Text>}
                                            </View>
                                            <View className="w-8 h-8 rounded-2xl bg-[#e2e8f0] items-center justify-center">
                                                <Text className="text-[12px] font-bold text-[#334155]">
                                                    {item.name ? item.name.charAt(0).toUpperCase() : 'U'}
                                                </Text>
                                            </View>
                                            <View style={{ flex: 1, marginHorizontal: 8 }}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                    <Text className="text-[12px] font-bold text-[#0f172a]" numberOfLines={1}>
                                                        {item.name}
                                                    </Text>
                                                    {hasCustom && (
                                                        <View className="bg-[#e0e7ff] px-[5px] py-[1px] rounded">
                                                            <Text className="text-[9px] font-extrabold text-[#4f46e5]">⚡ Custom WIP</Text>
                                                        </View>
                                                    )}
                                                </View>
                                                <Text className="text-[10px] text-[#64748b] mt-[1px]" numberOfLines={1}>
                                                    {item.department || 'General'} • {item.designation || 'Staff'}
                                                    {item.employeeCode ? ` (${item.employeeCode})` : ''}
                                                </Text>
                                            </View>
                                                    <View style={[styles.empLimitBadge, hasCustom && styles.empLimitBadgeCustom]}>
                                                        <Text style={[styles.empLimitText, hasCustom && styles.empLimitTextCustom]}>
                                                            {hasCustom ? `⚡ Max ${item.maxConcurrentTasks} (Custom)` : `📋 Max ${item.maxConcurrentTasks ?? 5}`}
                                                        </Text>
                                                    </View>
                                                </TouchableOpacity>
                                                );
                                }}
                                                ListEmptyComponent={
                                                    <View className="p-5 items-center">
                                                        <Text className="text-[12px] text-[#94a3b8]">No employees found matching "{searchQuery}"</Text>
                                                    </View>
                                                }
                            />

                                                {/* Modal Bottom Done Bar */}
                                                <View className="pt-3 border-t mt-[6px]" style={{ borderTopColor: '#f1f5f9' }}>
                                                    <TouchableOpacity
                                                        className="bg-[#4f46e5] rounded-lg py-3 items-center"
                                                        onPress={() => setModalVisible(false)}
                                                    >
                                                        <Text className="text-[13px] font-bold text-[#ffffff]">
                                                            {isAllEmployees
                                                                ? 'Apply Company-Wide (All Employees)'
                                                                : `Apply Selection (${selectedEmployeeIds.length} Staff)`}
                                                        </Text>
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                        </View>
                </Modal>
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
                loaderCenter: {
                    flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                padding: 20,
    },
                loaderText: {
                    fontSize: 13,
                color: '#64748b',
                marginTop: 10,
    },
                container: {
                    flex: 1,
    },
                scrollContent: {
                    padding: 16,
                paddingBottom: 40,
    },
                sectionCard: {
                    backgroundColor: '#ffffff',
                borderRadius: 14,
                borderWidth: 1,
                borderColor: '#e2e8f0',
                padding: 16,
                marginBottom: 14,
    },
                subSectionTitle: {
                    fontSize: 14,
                fontWeight: '700',
                color: '#09090b',
                marginBottom: 4,
    },
                inputLabel: {
                    fontSize: 11,
                fontWeight: '700',
                color: '#475569',
                textTransform: 'uppercase',
                letterSpacing: 0.3,
                marginBottom: 6,
    },

                // Dropdown Trigger Styles
                dropdownTrigger: {
                    flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#f8fafc',
                borderWidth: 1.5,
                borderColor: '#e2e8f0',
                borderRadius: 12,
                padding: 12,
                marginTop: 4,
    },
                scopeIconBox: {
                    width: 38,
                height: 38,
                borderRadius: 10,
                backgroundColor: '#e0e7ff',
                alignItems: 'center',
                justifyContent: 'center',
    },
                scopeIcon: {
                    fontSize: 18,
    },
                scopeTitle: {
                    fontSize: 13,
                fontWeight: '700',
                color: '#0f172a',
    },
                scopeSub: {
                    fontSize: 11,
                color: '#64748b',
                marginTop: 2,
    },
                chevronBox: {
                    paddingHorizontal: 8,
                paddingVertical: 4,
    },
                chevronText: {
                    fontSize: 12,
                color: '#64748b',
                fontWeight: '700',
    },

                // Selected Employee Badges on Main Screen
                selectedPillsContainer: {
                    marginTop: 12,
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: '#f1f5f9',
    },
                selectedPillsHeader: {
                    flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
    },
                selectedCountText: {
                    fontSize: 11,
                fontWeight: '700',
                color: '#475569',
    },
                manageLinkText: {
                    fontSize: 11,
                fontWeight: '700',
                color: '#0284c7',
    },
                pillsWrap: {
                    flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 6,
    },
                employeeBadge: {
                    flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#e0e7ff',
                borderColor: '#c7d2fe',
                borderWidth: 1,
                borderRadius: 14,
                paddingLeft: 10,
                paddingRight: 6,
                paddingVertical: 4,
                maxWidth: 160,
    },
                employeeBadgeText: {
                    fontSize: 11,
                fontWeight: '600',
                color: '#4338ca',
                flexShrink: 1,
                marginRight: 4,
    },
                removeBadgeBtn: {
                    width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: '#c7d2fe',
                alignItems: 'center',
                justifyContent: 'center',
    },
                removeBadgeText: {
                    fontSize: 9,
                fontWeight: '800',
                color: '#4338ca',
    },

                // Form inputs & quick chips
                quickChipsRow: {
                    flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 6,
                marginBottom: 8,
    },
                chip: {
                    paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 8,
                backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderColor: '#e2e8f0',
    },
                chipActive: {
                    backgroundColor: '#e0e7ff',
                borderColor: '#4f46e5',
    },
                chipText: {
                    fontSize: 12,
                fontWeight: '600',
                color: '#475569',
    },
                chipTextActive: {
                    color: '#4f46e5',
                fontWeight: '700',
    },
                textInput: {
                    backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderColor: '#e2e8f0',
                borderRadius: 8,
                paddingHorizontal: 12,
                paddingVertical: 9,
                fontSize: 13,
                color: '#09090b',
                marginBottom: 10,
    },
                toggleRow: {
                    flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderColor: '#e2e8f0',
                borderRadius: 10,
                padding: 12,
                marginTop: 6,
                marginBottom: 10,
    },
                toggleTitle: {
                    fontSize: 13,
                fontWeight: '700',
                color: '#0f172a',
    },
                toggleSub: {
                    fontSize: 11,
                color: '#64748b',
                marginTop: 2,
                lineHeight: 15,
    },
                helperText: {
                    fontSize: 11,
                color: '#64748b',
                marginTop: -4,
                marginBottom: 10,
    },
                saveBtn: {
                    backgroundColor: '#4f46e5',
                borderRadius: 10,
                paddingVertical: 14,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 6,
    },
                saveBtnText: {
                    fontSize: 14,
                fontWeight: '700',
                color: '#ffffff',
    },

                // Modal Styles
                modalOverlay: {
                    flex: 1,
                backgroundColor: 'rgba(15, 23, 42, 0.55)',
                justifyContent: 'flex-end',
    },
                modalContent: {
                    backgroundColor: '#ffffff',
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                paddingHorizontal: 16,
                paddingTop: 16,
                paddingBottom: 24,
                maxHeight: '85%',
    },
                modalHeader: {
                    flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: 12,
                borderBottomWidth: 1,
                borderBottomColor: '#f1f5f9',
    },
                modalTitle: {
                    fontSize: 16,
                fontWeight: '700',
                color: '#09090b',
    },
                modalSub: {
                    fontSize: 11,
                color: '#64748b',
                marginTop: 1,
    },
                modalCloseBtn: {
                    width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: '#f1f5f9',
                alignItems: 'center',
                justifyContent: 'center',
    },
                modalCloseText: {
                    fontSize: 13,
                color: '#64748b',
                fontWeight: '700',
    },
                allEmployeesOption: {
                    flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#f8fafc',
                borderWidth: 1.5,
                borderColor: '#e2e8f0',
                borderRadius: 12,
                padding: 12,
                marginTop: 12,
    },
                allEmployeesOptionActive: {
                    backgroundColor: '#eef2ff',
                borderColor: '#4f46e5',
    },
                allOptionTitle: {
                    fontSize: 13,
                fontWeight: '700',
                color: '#0f172a',
    },
                allOptionTitleActive: {
                    color: '#4f46e5',
    },
                allOptionSub: {
                    fontSize: 11,
                color: '#64748b',
                marginTop: 2,
    },
                radioCircle: {
                    width: 20,
                height: 20,
                borderRadius: 10,
                borderWidth: 2,
                borderColor: '#cbd5e1',
                alignItems: 'center',
                justifyContent: 'center',
                marginLeft: 10,
    },
                radioCircleActive: {
                    borderColor: '#4f46e5',
    },
                radioInner: {
                    width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: '#4f46e5',
    },
                dividerRow: {
                    flexDirection: 'row',
                alignItems: 'center',
                marginVertical: 14,
    },
                dividerLine: {
                    flex: 1,
                height: 1,
                backgroundColor: '#e2e8f0',
    },
                dividerText: {
                    fontSize: 10,
                fontWeight: '700',
                color: '#94a3b8',
                marginHorizontal: 10,
                letterSpacing: 0.5,
    },
                searchBarContainer: {
                    position: 'relative',
                marginBottom: 8,
    },
                searchBarInput: {
                    backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderColor: '#e2e8f0',
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                fontSize: 13,
                color: '#09090b',
                paddingRight: 32,
    },
                clearSearchBtn: {
                    position: 'absolute',
                right: 10,
                top: 10,
    },
                multiActionRow: {
                    flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
                paddingHorizontal: 2,
    },
                multiActionCount: {
                    fontSize: 11,
                fontWeight: '600',
                color: '#64748b',
    },
                toggleSelectAllBtn: {
                    paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 6,
                backgroundColor: '#f1f5f9',
    },
                toggleSelectAllText: {
                    fontSize: 11,
                fontWeight: '700',
                color: '#4f46e5',
    },
                empListItem: {
                    flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 8,
                paddingHorizontal: 8,
                borderRadius: 10,
                marginBottom: 4,
                backgroundColor: '#ffffff',
    },
                empListItemSelected: {
                    backgroundColor: '#eef2ff',
    },
                empCheckbox: {
                    width: 20,
                height: 20,
                borderRadius: 6,
                borderWidth: 1.5,
                borderColor: '#cbd5e1',
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 8,
    },
                empCheckboxSelected: {
                    backgroundColor: '#4f46e5',
                borderColor: '#4f46e5',
    },
                empCheckmark: {
                    color: '#ffffff',
                fontSize: 12,
                fontWeight: '800',
    },
                empAvatar: {
                    width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: '#e2e8f0',
                alignItems: 'center',
                justifyContent: 'center',
    },
                empAvatarText: {
                    fontSize: 12,
                fontWeight: '700',
                color: '#334155',
    },
                empListName: {
                    fontSize: 12,
                fontWeight: '700',
                color: '#0f172a',
    },
                empListSub: {
                    fontSize: 10,
                color: '#64748b',
                marginTop: 1,
    },
                empLimitBadge: {
                    backgroundColor: '#f1f5f9',
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 6,
    },
                empLimitText: {
                    fontSize: 10,
                fontWeight: '600',
                color: '#475569',
    },
                emptyList: {
                    padding: 20,
                alignItems: 'center',
    },
                emptyListText: {
                    fontSize: 12,
                color: '#94a3b8',
    },
                modalBottomBar: {
                    paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: '#f1f5f9',
                marginTop: 6,
    },
                modalDoneBtn: {
                    backgroundColor: '#4f46e5',
                borderRadius: 10,
                paddingVertical: 12,
                alignItems: 'center',
    },
                modalDoneBtnText: {
                    fontSize: 13,
                fontWeight: '700',
                color: '#ffffff',
    },

                // Custom WIP Limit Highlights
                sectionCardModified: {
                    borderColor: '#4f46e5',
                borderWidth: 1.5,
                backgroundColor: '#eef2ff',
    },
                savedDefaultCountText: {
                    fontSize: 11,
                color: '#64748b',
                marginBottom: 8,
    },
                savedCountStrong: {
                    fontWeight: '700',
                color: '#0f172a',
    },
                customHighlightBadge: {
                    backgroundColor: '#4f46e5',
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 6,
    },
                customHighlightBadgeText: {
                    fontSize: 10,
                fontWeight: '700',
                color: '#ffffff',
    },
                standardMatchBadge: {
                    backgroundColor: '#f1f5f9',
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: 6,
    },
                standardMatchBadgeText: {
                    fontSize: 10,
                fontWeight: '600',
                color: '#64748b',
    },
                modifiedExplanationBox: {
                    backgroundColor: '#e0e7ff',
                borderColor: '#c7d2fe',
                borderWidth: 1,
                borderRadius: 8,
                padding: 8,
                marginBottom: 10,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 6,
    },
                modifiedExplanationText: {
                    fontSize: 11,
                color: '#3730a3',
                flex: 1,
    },
                revertActionBtn: {
                    backgroundColor: '#4f46e5',
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 6,
    },
                revertActionBtnText: {
                    fontSize: 10,
                fontWeight: '700',
                color: '#ffffff',
    },
                chipDefaultRef: {
                    borderColor: '#4f46e5',
    },
                chipDefaultRefText: {
                    color: '#4f46e5',
                fontWeight: '700',
    },
                textInputModified: {
                    borderColor: '#4f46e5',
                borderWidth: 1.5,
                backgroundColor: '#ffffff',
    },
                employeeBadgeCustom: {
                    backgroundColor: '#e0e7ff',
                borderColor: '#4f46e5',
    },
                employeeBadgeTextCustom: {
                    color: '#3730a3',
                fontWeight: '700',
    },
                removeBadgeBtnCustom: {
                    backgroundColor: '#c7d2fe',
    },
                removeBadgeTextCustom: {
                    color: '#3730a3',
    },
                empCustomPill: {
                    backgroundColor: '#e0e7ff',
                paddingHorizontal: 5,
                paddingVertical: 1,
                borderRadius: 4,
    },
                empCustomPillText: {
                    fontSize: 9,
                fontWeight: '800',
                color: '#4f46e5',
    },
                empLimitBadgeCustom: {
                    backgroundColor: '#e0e7ff',
    },
                empLimitTextCustom: {
                    fontSize: 10,
                fontWeight: '700',
                color: '#3730a3',
    },
});
