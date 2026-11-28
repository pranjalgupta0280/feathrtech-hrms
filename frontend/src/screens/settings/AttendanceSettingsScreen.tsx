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
import * as Location from 'expo-location';
import apiClient from '../../api/client';
interface EmployeeItem {
    id: string;
    name: string;
    employeeCode: string;
    department: string;
    designation: string;
    shiftStartTime: string;
    hasCustomShift?: boolean;
}

export default function AttendanceSettingsScreen({ navigation }: { navigation: any }) {
    // Loading & Saving states
    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);
    const [detectingGps, setDetectingGps] = useState<boolean>(false);

    // Target Scope State: All Employees vs Specific Employees
    const [employees, setEmployees] = useState<EmployeeItem[]>([]);
    const [isAllEmployees, setIsAllEmployees] = useState<boolean>(true);
    const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
    const [modalVisible, setModalVisible] = useState<boolean>(false);
    const [searchQuery, setSearchQuery] = useState<string>('');

    // Attendance configuration form state
    const [shiftStartTime, setShiftStartTime] = useState<string>('09:00');
    const [defaultShiftStartTime, setDefaultShiftStartTime] = useState<string>('09:00');
    const [lateThreshold, setLateThreshold] = useState<number>(15);
    const [allowLateCheckIn, setAllowLateCheckIn] = useState<boolean>(true);
    const [enforceGeofence, setEnforceGeofence] = useState<boolean>(true); // inverse of allowOutsideRadius
    const [officeLat, setOfficeLat] = useState<string>('28.5355');
    const [officeLng, setOfficeLng] = useState<string>('77.3910');
    const [allowedRadiusMeters, setAllowedRadiusMeters] = useState<number>(300);
    const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5]); // Mon-Fri
    const [checkoutReminder1, setCheckoutReminder1] = useState<string>('17:00');
    const [checkoutReminder2, setCheckoutReminder2] = useState<string>('18:30');
    const [autoCheckoutTime, setAutoCheckoutTime] = useState<string>('19:00');

    // Fetch Overview (Employees and existing company configs)
    const fetchConfigs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get('/attendance/config/overview');
            if (res.data) {
                const fetchedEmployees: EmployeeItem[] = res.data.employees || [];
                setEmployees(fetchedEmployees);

                // Populate with company default / first config
                const configs = res.data.configs || [];
                const defaultShift = res.data.defaultShiftStartTime || configs[0]?.shiftStartTime || '09:00';
                setDefaultShiftStartTime(defaultShift);
                setShiftStartTime(defaultShift);

                if (configs.length > 0) {
                    const cfg = configs[0];
                    setLateThreshold(cfg.lateThreshold ?? 15);
                    setAllowLateCheckIn(cfg.allowLateCheckIn ?? true);
                    setEnforceGeofence(cfg.allowOutsideRadius === false);
                    if (cfg.officeLat != null) setOfficeLat(String(cfg.officeLat));
                    if (cfg.officeLng != null) setOfficeLng(String(cfg.officeLng));
                    setAllowedRadiusMeters(cfg.allowedRadiusMeters ?? 300);
                    if (Array.isArray(cfg.workingDays)) setWorkingDays(cfg.workingDays);
                    if (cfg.checkoutReminder1) setCheckoutReminder1(cfg.checkoutReminder1);
                    if (cfg.checkoutReminder2) setCheckoutReminder2(cfg.checkoutReminder2);
                    if (cfg.autoCheckoutTime) setAutoCheckoutTime(cfg.autoCheckoutTime);
                }
            }
        } catch {
            // Keep UI resilient
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchConfigs();
    }, [fetchConfigs]);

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
        setShiftStartTime(defaultShiftStartTime);
        setModalVisible(false);
    };

    // Toggle single employee selection
    const handleToggleEmployee = (empId: string) => {
        setIsAllEmployees(false);
        setSelectedEmployeeIds((prev) => {
            const next = prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId];
            if (next.length === 1) {
                const emp = employees.find((e) => e.id === next[0]);
                setShiftStartTime(emp?.shiftStartTime || defaultShiftStartTime);
            } else if (next.length === 0) {
                setIsAllEmployees(true);
                setShiftStartTime(defaultShiftStartTime);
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
            setShiftStartTime(defaultShiftStartTime);
        } else {
            setSelectedEmployeeIds(filteredEmployees.map((e) => e.id));
        }
    };

    // Remove single employee from chips on main screen
    const handleRemoveSelectedEmployee = (empId: string) => {
        setSelectedEmployeeIds((prev) => {
            const next = prev.filter((id) => id !== empId);
            if (next.length === 0) {
                setIsAllEmployees(true);
                setShiftStartTime(defaultShiftStartTime);
            } else if (next.length === 1) {
                const emp = employees.find((e) => e.id === next[0]);
                setShiftStartTime(emp?.shiftStartTime || defaultShiftStartTime);
            }
            return next;
        });
    };

    // Auto-detect GPS coordinates with Expo Location
    const handleAutoDetectGps = async () => {
        setDetectingGps(true);
        try {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permission Denied', 'Please grant GPS permission to capture office coordinates.');
                return;
            }
            const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            if (pos && pos.coords) {
                setOfficeLat(pos.coords.latitude.toFixed(6));
                setOfficeLng(pos.coords.longitude.toFixed(6));
                Alert.alert(
                    'GPS Captured',
                    `Office location set to:\nLat: ${pos.coords.latitude.toFixed(6)}\nLng: ${pos.coords.longitude.toFixed(6)}`
                );
            }
        } catch (err: any) {
            Alert.alert('Location Error', err.message || 'Could not fetch current GPS coordinates.');
        } finally {
            setDetectingGps(false);
        }
    };

    // Toggle working day
    const toggleWorkingDay = (dayIndex: number) => {
        setWorkingDays((prev) => {
            if (prev.includes(dayIndex)) {
                if (prev.length === 1) {
                    Alert.alert('Invalid', 'At least one working day is required.');
                    return prev;
                }
                return prev.filter((d) => d !== dayIndex).sort();
            } else {
                return [...prev, dayIndex].sort();
            }
        });
    };

    // Save Attendance Configuration
    const handleSaveAttendanceConfig = async () => {
        const parsedLat = parseFloat(officeLat);
        const parsedLng = parseFloat(officeLng);

        if (enforceGeofence && (isNaN(parsedLat) || isNaN(parsedLng))) {
            Alert.alert('Invalid Location', 'Please provide valid latitude and longitude for office geofencing.');
            return;
        }

        if (!isAllEmployees && selectedEmployeeIds.length === 0) {
            Alert.alert('No Employees Selected', 'Please select at least one employee or switch to All Employees.');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                targetScope: isAllEmployees ? 'all' : 'custom',
                userIds: isAllEmployees ? [] : selectedEmployeeIds,
                shiftStartTime,
                roleId: 'all',
                allowOutsideRadius: !enforceGeofence,
                lateThreshold,
                allowLateCheckIn,
                officeLat: isNaN(parsedLat) ? null : parsedLat,
                officeLng: isNaN(parsedLng) ? null : parsedLng,
                allowedRadiusMeters,
                workingDays,
                checkoutReminder1: checkoutReminder1.trim() || null,
                checkoutReminder2: checkoutReminder2.trim() || null,
                autoCheckoutTime: autoCheckoutTime.trim() || null,
            };

            await apiClient.post('/attendance/config', payload);
            Alert.alert(
                'Settings Saved',
                isAllEmployees
                    ? 'Attendance configurations saved successfully for all employees.'
                    : `Shift start timing updated to ${shiftStartTime} for ${selectedEmployeeIds.length} selected employee(s).`
            );
            fetchConfigs();
        } catch (err: any) {
            Alert.alert('Save Failed', err.response?.data?.message || 'Failed to save attendance settings.');
        } finally {
            setSaving(false);
        }
    };

    const DAYS_MAP = [
        { id: 1, label: 'Mon' },
        { id: 2, label: 'Tue' },
        { id: 3, label: 'Wed' },
        { id: 4, label: 'Thu' },
        { id: 5, label: 'Fri' },
        { id: 6, label: 'Sat' },
        { id: 0, label: 'Sun' },
    ];

    const RADIUS_PRESETS = [50, 100, 200, 300, 500, 1000];
    const LATE_PRESETS = [5, 10, 15, 20, 30, 45];
    const SHIFT_START_PRESETS = ['08:30', '09:00', '09:30', '10:00'];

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
                        <Text className="text-[16px] font-bold text-[#09090b]">Attendance Settings</Text>
                        <Text className="text-[11px] text-[#64748b] mt-[1px]">Office timings, geofencing & reminders</Text>
                    </View>
                </View>

                {loading ? (
                    <View className="flex-1 items-center justify-center p-5">
                        <ActivityIndicator size="large" color="#0284c7" />
                        <Text className="text-[13px] text-[#64748b] mt-[10px]">Loading attendance configurations...</Text>
                    </View>
                ) : (
                    <ScrollView
                        className="flex-1"
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                    >
                        {/* SCOPE SELECTION DROPDOWN */}
                        <View className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] p-4 mb-[14px]">
                            <Text className="text-[11px] font-bold text-[#475569] uppercase tracking-[0.3px] mb-[6px]">CONFIGURATION TARGET SCOPE</Text>
                            <TouchableOpacity
                                className="flex-row items-center bg-[#f8fafc] border-[1.5px] border-[#e2e8f0] rounded-xl p-3 mt-1"
                                onPress={() => setModalVisible(true)}
                                activeOpacity={0.7}
                            >
                                <View className="w-[38px] h-[38px] rounded-lg bg-[#e0f2fe] items-center justify-center">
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
                                            ? `Default shift & geofence rules apply to all ${employees.length} members`
                                            : 'Custom shift timing override for selected team members'}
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
                                            const hasCustom = emp.hasCustomShift || (emp.shiftStartTime && emp.shiftStartTime !== defaultShiftStartTime);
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

                        {/* SECTION 1: SHIFT TIMINGS & GRACE */}
                        {(() => {
                            const singleEmp = selectedEmployeeIds.length === 1 ? employees.find((e) => e.id === selectedEmployeeIds[0]) : null;
                            const isShiftModified = !isAllEmployees && (shiftStartTime !== defaultShiftStartTime);
                            const empLabel = singleEmp ? singleEmp.name : `${selectedEmployeeIds.length} Staff`;

                            return (
                                <View style={[styles.sectionCard, isShiftModified && styles.sectionCardModified]}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                                        <Text style={[styles.subSectionTitle, { flexShrink: 1 }]}>⏰ Shift Timings & Grace Period</Text>
                                        {isShiftModified ? (
                                            <View className="bg-[#0284c7] px-2 py-[3px] rounded-md shrink-0">
                                                <Text className="text-[10px] font-bold text-[#ffffff]">
                                                    ⚡ Custom Shift ({singleEmp ? singleEmp.name.split(' ')[0] : 'Staff'})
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
                                                Saved Initial Company Shift: <Text className="font-bold text-[#0f172a]">{defaultShiftStartTime} AM</Text>
                                            </Text>

                                            {/* Explanation banner if modified specifically for employee */}
                                            {isShiftModified && (
                                                <View className="bg-[#e0f2fe] border-[#bae6fd] border rounded-lg p-2 mb-[10px] flex-row items-center justify-between flex-wrap gap-[6px]">
                                                    <Text className="text-[11px] text-[#0369a1] flex-1">
                                                        ⚡ Changed specifically for <Text style={{ fontWeight: '700' }}>{empLabel}</Text>: <Text style={{ fontWeight: '800', color: '#0369a1' }}>{shiftStartTime} AM</Text> (Default: {defaultShiftStartTime} AM)
                                                    </Text>
                                                    <TouchableOpacity
                                                        className="bg-[#0284c7] px-2 py-1 rounded-md"
                                                        onPress={() => setShiftStartTime(defaultShiftStartTime)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text className="text-[10px] font-bold text-[#ffffff]">↺ Revert to Default ({defaultShiftStartTime})</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            )}

                                            <Text style={[styles.inputLabel, { marginTop: 10 }]}>
                                                {isAllEmployees ? 'DEFAULT SHIFT START TIME' : 'TARGET SHIFT START TIME (SELECTED STAFF)'}
                                            </Text>
                                            <View className="flex-row flex-wrap gap-[6px] mb-2">
                                                {SHIFT_START_PRESETS.map((t) => (
                                                    <TouchableOpacity
                                                        key={t}
                                                        style={[
                                                            styles.chip,
                                                            shiftStartTime === t && styles.chipActive,
                                                            t === defaultShiftStartTime && shiftStartTime !== t && styles.chipDefaultRef,
                                                        ]}
                                                        onPress={() => setShiftStartTime(t)}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.chipText,
                                                                shiftStartTime === t && styles.chipTextActive,
                                                                t === defaultShiftStartTime && shiftStartTime !== t && styles.chipDefaultRefText,
                                                            ]}
                                                        >
                                                            {t} AM{t === defaultShiftStartTime ? ' (Default)' : ''}
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                            <TextInput
                                                style={[styles.textInput, isShiftModified && styles.textInputModified]}
                                                value={shiftStartTime}
                                                onChangeText={setShiftStartTime}
                                                placeholder="e.g. 09:00"
                                                placeholderTextColor="#94a3b8"
                                            />

                                            <Text className="text-[11px] font-bold text-[#475569] uppercase tracking-[0.3px] mb-[6px]">LATE ARRIVAL GRACE WINDOW (MINUTES)</Text>
                                            <View className="flex-row flex-wrap gap-[6px] mb-2">
                                                {LATE_PRESETS.map((mins) => (
                                                    <TouchableOpacity
                                                        key={mins}
                                                        style={[styles.chip, lateThreshold === mins && styles.chipActive]}
                                                        onPress={() => setLateThreshold(mins)}
                                                    >
                                                        <Text style={[styles.chipText, lateThreshold === mins && styles.chipTextActive]}>
                                                            {mins} min
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                            <TextInput
                                                className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                                value={String(lateThreshold)}
                                                onChangeText={(v) => setLateThreshold(parseInt(v, 10) || 0)}
                                                keyboardType="numeric"
                                                placeholder="Grace period in minutes"
                                                placeholderTextColor="#94a3b8"
                                            />

                                            {/* Allow Late Check-In */}
                                            <View className="flex-row items-center justify-between bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-3 mt-[6px] mb-[10px]">
                                                <View style={{ flex: 1, marginRight: 10 }}>
                                                    <Text className="text-[13px] font-bold text-[#0f172a]">Allow Late Check-In</Text>
                                                    <Text className="text-[11px] text-[#64748b] mt-[2px] leading-[15px]">
                                                        If enabled, employees can check in after grace period with a Late badge. If disabled, check-in button locks after cutoff.
                                                    </Text>
                                                </View>
                                                <Switch
                                                    value={allowLateCheckIn}
                                                    onValueChange={setAllowLateCheckIn}
                                                    trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                                    thumbColor={allowLateCheckIn ? '#0284c7' : '#f8fafc'}
                                                />
                                            </View>
                                        </View>
                                    );
                                })()}

                                {/* SECTION 2: GEOFENCING & GPS */}
                                <View className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] p-4 mb-[14px]">
                                    <Text className="text-[14px] font-bold text-[#09090b] mb-3">📍 Office Geofencing & Location</Text>

                                    {/* Enforce Geofence Toggle */}
                                    <View className="flex-row items-center justify-between bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-3 mt-[6px] mb-[10px]">
                                        <View style={{ flex: 1, marginRight: 10 }}>
                                            <Text className="text-[13px] font-bold text-[#0f172a]">Enforce Office Geofence</Text>
                                            <Text className="text-[11px] text-[#64748b] mt-[2px] leading-[15px]">
                                                Strictly require employees to be within office radius to check in. (Turn off for remote/field staff).
                                            </Text>
                                        </View>
                                        <Switch
                                            value={enforceGeofence}
                                            onValueChange={setEnforceGeofence}
                                            trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                            thumbColor={enforceGeofence ? '#0284c7' : '#f8fafc'}
                                        />
                                    </View>

                                    {enforceGeofence && (
                                        <View className="bg-[#f0f9ff] rounded-lg border border-[#bae6fd] p-3 mb-[10px]">
                                            <View className="flex-row items-center justify-between flex-wrap gap-[6px] mb-2">
                                                <Text style={[styles.inputLabel, { flexShrink: 1, marginBottom: 0 }]}>OFFICE GPS COORDINATES</Text>
                                                <TouchableOpacity
                                                    className="px-[10px] py-1 rounded-lg bg-[#ffffff] border border-[#0284c7]"
                                                    onPress={handleAutoDetectGps}
                                                    disabled={detectingGps}
                                                >
                                                    {detectingGps ? (
                                                        <ActivityIndicator size="small" color="#0284c7" />
                                                    ) : (
                                                        <Text className="text-[11px] font-bold text-[#0284c7]">📍 Auto-Detect GPS</Text>
                                                    )}
                                                </TouchableOpacity>
                                            </View>

                                            <View className="flex-row items-center">
                                                <View style={{ flex: 1, marginRight: 8 }}>
                                                    <Text className="text-[10px] font-bold text-[#0369a1] mb-1">Latitude</Text>
                                                    <TextInput
                                                        className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                                        value={officeLat}
                                                        onChangeText={setOfficeLat}
                                                        keyboardType="numeric"
                                                        placeholder="e.g. 28.5355"
                                                        placeholderTextColor="#94a3b8"
                                                    />
                                                </View>
                                                <View style={{ flex: 1 }}>
                                                    <Text className="text-[10px] font-bold text-[#0369a1] mb-1">Longitude</Text>
                                                    <TextInput
                                                        className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                                        value={officeLng}
                                                        onChangeText={setOfficeLng}
                                                        keyboardType="numeric"
                                                        placeholder="e.g. 77.3910"
                                                        placeholderTextColor="#94a3b8"
                                                    />
                                                </View>
                                            </View>

                                            <Text style={[styles.inputLabel, { marginTop: 12 }]}>ALLOWED OFFICE RADIUS (METERS)</Text>
                                            <View className="flex-row flex-wrap gap-[6px] mb-2">
                                                {RADIUS_PRESETS.map((r) => (
                                                    <TouchableOpacity
                                                        key={r}
                                                        style={[styles.chip, allowedRadiusMeters === r && styles.chipActive]}
                                                        onPress={() => setAllowedRadiusMeters(r)}
                                                    >
                                                        <Text style={[styles.chipText, allowedRadiusMeters === r && styles.chipTextActive]}>
                                                            {r}m
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                            <TextInput
                                                className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                                value={String(allowedRadiusMeters)}
                                                onChangeText={(v) => setAllowedRadiusMeters(parseInt(v, 10) || 0)}
                                                keyboardType="numeric"
                                                placeholder="Radius in meters"
                                                placeholderTextColor="#94a3b8"
                                            />
                                        </View>
                                    )}
                                </View>

                                {/* SECTION 3: WORKING DAYS */}
                                <View className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] p-4 mb-[14px]">
                                    <Text className="text-[14px] font-bold text-[#09090b] mb-3">🗓️ Active Working Days</Text>
                                    <Text className="text-[11px] text-[#64748b] mt-[2px] leading-[15px]">Select standard days when attendance check-in is expected.</Text>

                                    <View className="flex-row justify-between mt-[6px] mb-[10px]">
                                        {DAYS_MAP.map((day) => {
                                            const isSelected = workingDays.includes(day.id);
                                            return (
                                                <TouchableOpacity
                                                    key={day.id}
                                                    style={[styles.dayBtn, isSelected && styles.dayBtnActive]}
                                                    onPress={() => toggleWorkingDay(day.id)}
                                                >
                                                    <Text style={[styles.dayBtnText, isSelected && styles.dayBtnTextActive]}>
                                                        {day.label}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>

                                {/* SECTION 4: EVENING REMINDERS & AUTO-CHECKOUT */}
                                <View className="bg-[#ffffff] rounded-xl border border-[#e2e8f0] p-4 mb-[14px]">
                                    <Text className="text-[14px] font-bold text-[#09090b] mb-3">🔔 Evening Reminders & Auto-Checkout</Text>

                                    <View className="flex-row items-center">
                                        <View style={{ flex: 1, marginRight: 8 }}>
                                            <Text className="text-[11px] font-bold text-[#475569] uppercase tracking-[0.3px] mb-[6px]">1ST REMINDER</Text>
                                            <TextInput
                                                className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                                value={checkoutReminder1}
                                                onChangeText={setCheckoutReminder1}
                                                placeholder="e.g. 17:00"
                                                placeholderTextColor="#94a3b8"
                                            />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text className="text-[11px] font-bold text-[#475569] uppercase tracking-[0.3px] mb-[6px]">2ND REMINDER</Text>
                                            <TextInput
                                                className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                                value={checkoutReminder2}
                                                onChangeText={setCheckoutReminder2}
                                                placeholder="e.g. 18:30"
                                                placeholderTextColor="#94a3b8"
                                            />
                                        </View>
                                    </View>

                                    <Text style={[styles.inputLabel, { marginTop: 10 }]}>AUTO-CHECKOUT CUTOFF TIME (24H)</Text>
                                    <TextInput
                                        className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-[9px] text-[13px] text-[#09090b] mb-[10px]"
                                        value={autoCheckoutTime}
                                        onChangeText={setAutoCheckoutTime}
                                        placeholder="e.g. 19:00"
                                        placeholderTextColor="#94a3b8"
                                    />
                                    <Text className="text-[11px] text-[#64748b] mb-[14px]" style={{ marginTop: -4 }}>
                                        Unclosed shifts past this time will be automatically closed by the background scheduler.
                                    </Text>
                                </View>

                                {/* SAVE BUTTON */}
                                <TouchableOpacity
                                    className="bg-[#0284c7] rounded-lg py-[14px] items-center justify-center mt-[6px]"
                                    onPress={handleSaveAttendanceConfig}
                                    disabled={saving}
                                    activeOpacity={0.8}
                                >
                                    {saving ? (
                                        <ActivityIndicator size="small" color="#ffffff" />
                                    ) : (
                                        <Text className="text-[14px] font-bold text-[#ffffff]">
                                            {isAllEmployees
                                                ? 'Save Attendance Settings (All Employees)'
                                                : `Save Shift Timings for ${selectedEmployeeIds.length} Selected Staff`}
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
                                                        Applies standard timings & rules to all {employees.length} members
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={[styles.radioCircle, isAllEmployees && styles.radioCircleActive]}>
                                                {isAllEmployees && <View className="w-[10px] h-[10px] rounded-[5px] bg-[#0284c7]" />}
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
                                                <Text className="text-[11px] font-bold text-[#0284c7]">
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
                                                const hasCustom = item.hasCustomShift || (item.shiftStartTime && item.shiftStartTime !== defaultShiftStartTime);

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
                                                                    <View className="bg-[#e0f2fe] px-[5px] py-[1px] rounded">
                                                                        <Text className="text-[9px] font-extrabold text-[#0284c7]">⚡ Custom Shift</Text>
                                                                    </View>
                                                                )}
                                                            </View>
                                                            <Text className="text-[10px] text-[#64748b] mt-[1px]" numberOfLines={1}>
                                                                {item.department || 'General'} • {item.designation || 'Staff'}
                                                                {item.employeeCode ? ` (${item.employeeCode})` : ''}
                                                            </Text>
                                                        </View>
                                                        <View style={[styles.empShiftBadge, hasCustom && styles.empShiftBadgeCustom]}>
                                                            <Text style={[styles.empShiftText, hasCustom && styles.empShiftTextCustom]}>
                                                                {hasCustom ? `⚡ ${item.shiftStartTime || '09:00'} (Custom)` : `⏰ ${item.shiftStartTime || '09:00'}`}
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
                                                className="bg-[#0284c7] rounded-lg py-3 items-center"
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
                marginBottom: 12,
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
                backgroundColor: '#e0f2fe',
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
                    backgroundColor: '#e0f2fe',
                    borderColor: '#bae6fd',
                    borderWidth: 1,
                    borderRadius: 14,
                    paddingLeft: 10,
                    paddingRight: 6,
                    paddingVertical: 4,
                    maxWidth: '100%',
                },
                employeeBadgeText: {
                    fontSize: 11,
                fontWeight: '600',
                color: '#0369a1',
                flexShrink: 1,
                marginRight: 4,
    },
                removeBadgeBtn: {
                    width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: '#bae6fd',
                alignItems: 'center',
                justifyContent: 'center',
    },
                removeBadgeText: {
                    fontSize: 9,
                fontWeight: '800',
                color: '#0284c7',
    },

                // Form inputs & toggles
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
                    backgroundColor: '#e0f2fe',
                borderColor: '#0284c7',
    },
                chipText: {
                    fontSize: 12,
                fontWeight: '600',
                color: '#475569',
    },
                chipTextActive: {
                    color: '#0284c7',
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
                geofenceConfigBox: {
                    backgroundColor: '#f0f9ff',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#bae6fd',
                padding: 12,
                marginBottom: 10,
    },
                gpsAutoRow: {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginBottom: 8,
                },
                detectGpsBtn: {
                    paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 8,
                backgroundColor: '#ffffff',
                borderWidth: 1,
                borderColor: '#0284c7',
    },
                detectGpsBtnText: {
                    fontSize: 11,
                fontWeight: '700',
                color: '#0284c7',
    },
                coordsInputRow: {
                    flexDirection: 'row',
                alignItems: 'center',
    },
                coordLabel: {
                    fontSize: 10,
                fontWeight: '700',
                color: '#0369a1',
                marginBottom: 4,
    },
                daysRow: {
                    flexDirection: 'row',
                justifyContent: 'space-between',
                marginTop: 6,
                marginBottom: 10,
    },
                dayBtn: {
                    flex: 1,
                marginHorizontal: 2,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderColor: '#e2e8f0',
                alignItems: 'center',
    },
                dayBtnActive: {
                    backgroundColor: '#0284c7',
                borderColor: '#0284c7',
    },
                dayBtnText: {
                    fontSize: 11,
                fontWeight: '600',
                color: '#64748b',
    },
                dayBtnTextActive: {
                    color: '#ffffff',
                fontWeight: '700',
    },
                helperText: {
                    fontSize: 11,
                color: '#64748b',
                marginTop: -4,
                marginBottom: 14,
    },
                saveBtn: {
                    backgroundColor: '#0284c7',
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
                    backgroundColor: '#f0f9ff',
                borderColor: '#0284c7',
    },
                allOptionTitle: {
                    fontSize: 13,
                fontWeight: '700',
                color: '#0f172a',
    },
                allOptionTitleActive: {
                    color: '#0284c7',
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
                    borderColor: '#0284c7',
    },
                radioInner: {
                    width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: '#0284c7',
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
                color: '#0284c7',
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
                    backgroundColor: '#f0f9ff',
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
                    backgroundColor: '#0284c7',
                borderColor: '#0284c7',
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
                empShiftBadge: {
                    backgroundColor: '#f1f5f9',
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 6,
    },
                empShiftText: {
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
                    backgroundColor: '#0284c7',
                borderRadius: 10,
                paddingVertical: 12,
                alignItems: 'center',
    },
                modalDoneBtnText: {
                    fontSize: 13,
                fontWeight: '700',
                color: '#ffffff',
    },

                // Custom Shift Timing Highlights
                sectionCardModified: {
                    borderColor: '#0284c7',
                borderWidth: 1.5,
                backgroundColor: '#f0f9ff',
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
                    backgroundColor: '#0284c7',
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 6,
                    flexShrink: 0,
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
                    backgroundColor: '#e0f2fe',
                borderColor: '#bae6fd',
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
                color: '#0369a1',
                flex: 1,
    },
                revertActionBtn: {
                    backgroundColor: '#0284c7',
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
                    borderColor: '#0284c7',
    },
                chipDefaultRefText: {
                    color: '#0284c7',
                fontWeight: '700',
    },
                textInputModified: {
                    borderColor: '#0284c7',
                borderWidth: 1.5,
                backgroundColor: '#ffffff',
    },
                employeeBadgeCustom: {
                    backgroundColor: '#e0f2fe',
                borderColor: '#0284c7',
    },
                employeeBadgeTextCustom: {
                    color: '#0369a1',
                fontWeight: '700',
    },
                removeBadgeBtnCustom: {
                    backgroundColor: '#bae6fd',
    },
                removeBadgeTextCustom: {
                    color: '#0369a1',
    },
                empCustomPill: {
                    backgroundColor: '#e0f2fe',
                paddingHorizontal: 5,
                paddingVertical: 1,
                borderRadius: 4,
    },
                empCustomPillText: {
                    fontSize: 9,
                fontWeight: '800',
                color: '#0284c7',
    },
                empShiftBadgeCustom: {
                    backgroundColor: '#e0f2fe',
    },
                empShiftTextCustom: {
                    color: '#0369a1',
                fontWeight: '700',
    },
});
