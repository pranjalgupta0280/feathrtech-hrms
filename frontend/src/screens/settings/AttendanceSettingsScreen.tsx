import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    ScrollView,
    SafeAreaView,
    TextInput,
    Switch,
    Alert,
    Modal,
    FlatList,
} from 'react-native';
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

    setLoading(true);
    try {
        const res = await apiClient.get(`/attendance/config/${roleId}`);
        if (res.data) {
            const cfg = res.data;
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
            // Choose "All Employees"
            const handleSelectAllScope = () => {
                setIsAllEmployees(true);
                setSelectedEmployeeIds([]);
                setModalVisible(false);
            };
            // Choose "All Employees"
            const handleSelectAllScope = () => {
                setIsAllEmployees(true);
                setSelectedEmployeeIds([]);
                setModalVisible(false);
            };

            // Toggle single employee selection
            const handleToggleEmployee = (empId: string) => {
                setIsAllEmployees(false);
                setSelectedEmployeeIds((prev) => {
                    const next = prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId];
                    if (next.length === 1) {
                        const emp = employees.find((e) => e.id === next[0]);
                        if (emp?.shiftStartTime) {
                            setShiftStartTime(emp.shiftStartTime);
                        }
                    }
                } catch {
                    // Keep resilient
                } finally {
                    setLoading(false);
                    return next;
                });
            };
            // Toggle single employee selection
            const handleToggleEmployee = (empId: string) => {
                setIsAllEmployees(false);
                setSelectedEmployeeIds((prev) => {
                    const next = prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId];
                    if (next.length === 1) {
                        const emp = employees.find((e) => e.id === next[0]);
                        if (emp?.shiftStartTime) {
                            setShiftStartTime(emp.shiftStartTime);
                        }
                    }
                    return next;
                });
            };

            // Toggle select all filtered employees
            const handleToggleSelectAllInCustom = () => {
                setIsAllEmployees(false);
                if (selectedEmployeeIds.length === filteredEmployees.length && filteredEmployees.length > 0) {
                    setSelectedEmployeeIds([]);
                } else {
                    setSelectedEmployeeIds(filteredEmployees.map((e) => e.id));
                }
            };
            // Toggle select all filtered employees
            const handleToggleSelectAllInCustom = () => {
                setIsAllEmployees(false);
                if (selectedEmployeeIds.length === filteredEmployees.length && filteredEmployees.length > 0) {
                    setSelectedEmployeeIds([]);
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
                    }
                    return next;
                });
            };
            // Remove single employee from chips on main screen
            const handleRemoveSelectedEmployee = (empId: string) => {
                setSelectedEmployeeIds((prev) => {
                    const next = prev.filter((id) => id !== empId);
                    if (next.length === 0) {
                        setIsAllEmployees(true);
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
                // Save Attendance Configuration
                const handleSaveAttendanceConfig = async () => {
                    const parsedLat = parseFloat(officeLat);
                    const parsedLng = parseFloat(officeLng);

                    if (enforceGeofence && (isNaN(parsedLat) || isNaN(parsedLng))) {
                        Alert.alert('Invalid Location', 'Please provide valid latitude and longitude for office geofencing.');
                        return;
                    }
                    if (enforceGeofence && (isNaN(parsedLat) || isNaN(parsedLng))) {
                        Alert.alert('Invalid Location', 'Please provide valid latitude and longitude for office geofencing.');
                        return;
                    }

                    if (!isAllEmployees && selectedEmployeeIds.length === 0) {
                        Alert.alert('No Employees Selected', 'Please select at least one employee or switch to All Employees.');
                        return;
                    }
                    if (!isAllEmployees && selectedEmployeeIds.length === 0) {
                        Alert.alert('No Employees Selected', 'Please select at least one employee or switch to All Employees.');
                        return;
                    }

                    setSaving(true);
                    try {
                        const payload = {
                            roleId: selectedRole,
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
                                selectedRole === 'all'
            await apiClient.post('/attendance/config', payload);
                            Alert.alert(
                                'Settings Saved',
                                isAllEmployees
                                    ? 'Attendance configurations saved successfully for all employees.'
                                    : 'Attendance configurations saved successfully for the selected role.'
                                        ? 'Attendance configurations saved successfully for all employees.'
                                        : `Shift start timing updated to ${shiftStartTime} for ${selectedEmployeeIds.length} selected employee(s).`
                            );
                            fetchConfigs();
                        } catch (err: any) {
                            Alert.alert('Save Failed', err.response?.data?.message || 'Failed to save attendance settings.');
                        } finally {
                            setSaving(false);
                        }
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
                const RADIUS_PRESETS = [50, 100, 200, 300, 500, 1000];
                const LATE_PRESETS = [5, 10, 15, 20, 30, 45];
                const SHIFT_START_PRESETS = ['08:30', '09:00', '09:30', '10:00'];

                return (
                    <SafeAreaView style={styles.safeContainer}>
                        {/* Header */}
                        <View style={styles.header}>
                            <TouchableOpacity
                                style={styles.headerBtn}
                                onPress={() => navigation.goBack()}
                                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                            >
                                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                                    <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                                </Svg>
                            </TouchableOpacity>
                            <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={styles.headerTitle}>Attendance Settings</Text>
                                <Text style={styles.headerSub}>Office timings, geofencing & reminders</Text>
                                return (
                                <SafeAreaView style={styles.safeContainer}>
                                    {/* Header */}
                                    <View style={styles.header}>
                                        <TouchableOpacity
                                            style={styles.headerBtn}
                                            onPress={() => navigation.goBack()}
                                            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                                        >
                                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                                                <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                                            </Svg>
                                        </TouchableOpacity>
                                        <View style={{ flex: 1, marginLeft: 12 }}>
                                            <Text style={styles.headerTitle}>Attendance Settings</Text>
                                            <Text style={styles.headerSub}>Office timings, geofencing & reminders</Text>
                                        </View>
                                    </View>
                            </View>

                            {loading ? (
                                <View style={styles.loaderCenter}>
                                    <ActivityIndicator size="large" color="#0284c7" />
                                    <Text style={styles.loaderText}>Loading attendance configurations...</Text>
                                </View>
                            ) : (
                                <ScrollView
                                    style={styles.container}
                                    contentContainerStyle={styles.scrollContent}
                                    showsVerticalScrollIndicator={false}
                                >
                                    {/* SCOPE SELECTION */}
                                    {/* SCOPE SELECTION DROPDOWN */}
                                    <View style={styles.sectionCard}>
                                        <Text style={styles.inputLabel}>CONFIGURATION TARGET SCOPE</Text>
                                        <ScrollView
                                            horizontal
                                            showsHorizontalScrollIndicator={false}
                                            contentContainerStyle={styles.rolesScroll}
                                            {loading ? (
                                                <View style={styles.loaderCenter}>
                                                    <ActivityIndicator size="large" color="#0284c7" />
                                                    <Text style={styles.loaderText}>Loading attendance configurations...</Text>
                                                </View>
                                            ) : (
                                                <ScrollView
                                                    style={styles.container}
                                                    contentContainerStyle={styles.scrollContent}
                                                    showsVerticalScrollIndicator={false}
                                                >
                                                    {/* SCOPE SELECTION DROPDOWN */}
                                                    <View style={styles.sectionCard}>
                                                        <Text style={styles.inputLabel}>CONFIGURATION TARGET SCOPE</Text>
                                                        <TouchableOpacity
                                                            style={styles.dropdownTrigger}
                                                            onPress={() => setModalVisible(true)}
                                                            activeOpacity={0.7}
                                                        >
                                                            <TouchableOpacity
                                                                style={[styles.rolePill, selectedRole === 'all' && styles.rolePillActive]}
                                                                onPress={() => handleSelectRole('all')}
                                                                style={styles.dropdownTrigger}
                                                                onPress={() => setModalVisible(true)}
                                                                activeOpacity={0.7}
                                                            >
                                                                <Text style={[styles.rolePillText, selectedRole === 'all' && styles.rolePillTextActive]}>
                                                                    🏢 All Employees (Company Default)
                                                                    <View style={styles.scopeIconBox}>
                                                                        <Text style={styles.scopeIcon}>{isAllEmployees ? '🏢' : '👥'}</Text>
                                                                    </View>
                                                                    <View style={{ flex: 1, marginHorizontal: 10 }}>
                                                                        <Text style={styles.scopeTitle}>
                                                                            {isAllEmployees
                                                                                ? 'All Employees (Company Default)'
                                                                                : `${selectedEmployeeIds.length} Employee${selectedEmployeeIds.length === 1 ? '' : 's'} Selected`}
                                                                        </Text>
                                                                    </TouchableOpacity>
                                                                    <View style={styles.scopeIconBox}>
                                                                        <Text style={styles.scopeIcon}>{isAllEmployees ? '🏢' : '👥'}</Text>
                                                                    </View>
                                                                    <View style={{ flex: 1, marginHorizontal: 10 }}>
                                                                        <Text style={styles.scopeTitle}>
                                                                            {isAllEmployees
                                                                                ? 'All Employees (Company Default)'
                                                                                : `${selectedEmployeeIds.length} Employee${selectedEmployeeIds.length === 1 ? '' : 's'} Selected`}
                                                                        </Text>
                                                                        <Text style={styles.scopeSub}>
                                                                            {isAllEmployees
                                                                                ? `Default shift & geofence rules apply to all ${employees.length} members`
                                                                                : 'Custom shift timing override for selected team members'}
                                                                        </Text>
                                                                    </View>
                                                                    <View style={styles.chevronBox}>
                                                                        <Text style={styles.chevronText}>▼</Text>
                                                                    </View>
                                                            </TouchableOpacity>

                                                            {roles.map((r) => (
                                                                <TouchableOpacity
                                                                    key={r.id}
                                                                    style={[styles.rolePill, selectedRole === r.id && styles.rolePillActive]}
                                                                    onPress={() => handleSelectRole(r.id)}
                                                                >
                                                                    <Text style={[styles.rolePillText, selectedRole === r.id && styles.rolePillTextActive]}>
                                                                        👤 {r.name}
                                                                        {/* Selected employee badges when custom selection is active */}
                                                                        {!isAllEmployees && (
                                                                            {/* Selected employee badges when custom selection is active */ }
                        {!isAllEmployees && (
                            <View style={styles.selectedPillsContainer}>
                                <View style={styles.selectedPillsHeader}>
                                    <Text style={styles.selectedCountText}>
                                        Selected Staff ({selectedEmployeeIds.length}):
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                                    <View style={{ flexDirection: 'row', gap: 10 }}>
                                        <TouchableOpacity
                                            onPress={() => setModalVisible(true)}
                                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                        >
                                            <Text style={styles.manageLinkText}>+ Add / Edit</Text>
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

                                                                    <View style={styles.pillsWrap}>
                                                                        {selectedEmployeeIds.map((id) => {
                                                                            const emp = employees.find((e) => e.id === id);
                                                                            if (!emp) return null;
                                                                            return (
                                                                                <View key={id} style={styles.employeeBadge}>
                                                                                    <Text style={styles.employeeBadgeText} numberOfLines={1}>
                                                                                        👤 {emp.name}
                                                                                    </Text>
                                                                                    <TouchableOpacity
                                                                                        onPress={() => handleRemoveSelectedEmployee(id)}
                                                                                        style={styles.removeBadgeBtn}
                                                                                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                                                                    >
                                                                                        <Text style={styles.removeBadgeText}>✕</Text>
                                                                                    </TouchableOpacity>
                                                                                </View>
                                                                            );
                                                                        })}
                                                                    </View>
                                                                </View>
                                                            )}
                                                    </View>

                                                    {/* SECTION 1: SHIFT TIMINGS & GRACE */}
                                                    <View style={styles.sectionCard}>
                                                        <Text style={styles.subSectionTitle}>⏰ Shift Timings & Grace Period</Text>

                                                        <Text style={styles.inputLabel}>DEFAULT SHIFT START TIME</Text>
                                                        <Text style={styles.inputLabel}>
                                                            {isAllEmployees ? 'DEFAULT SHIFT START TIME' : 'TARGET SHIFT START TIME (SELECTED STAFF)'}
                                                        </Text>
                                                        <View style={styles.quickChipsRow}>
                                                            {SHIFT_START_PRESETS.map((t) => (
                                                                <TouchableOpacity
                                                                    key={t}
                                                                    style={[styles.chip, shiftStartTime === t && styles.chipActive]}
                                                                    onPress={() => setShiftStartTime(t)}
                                                                >
                                                                    <Text style={[styles.chipText, shiftStartTime === t && styles.chipTextActive]}>
                                                                        {t} AM
                                                                    </Text>
                                                                </TouchableOpacity>
                                                            ))}
                                                        </View>
                                                        <TextInput
                                                            style={styles.textInput}
                                                            value={shiftStartTime}
                                                            onChangeText={setShiftStartTime}
                                                            placeholder="e.g. 09:00"
                                                            placeholderTextColor="#94a3b8"
                                                        />

                                                        <Text style={styles.inputLabel}>LATE ARRIVAL GRACE WINDOW (MINUTES)</Text>
                                                        <View style={styles.quickChipsRow}>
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
                                                            style={styles.textInput}
                                                            value={String(lateThreshold)}
                                                            onChangeText={(v) => setLateThreshold(parseInt(v, 10) || 0)}
                                                            keyboardType="numeric"
                                                            placeholder="Grace period in minutes"
                                                            placeholderTextColor="#94a3b8"
                                                        />
                                                        {/* SECTION 1: SHIFT TIMINGS & GRACE */}
                                                        <View style={styles.sectionCard}>
                                                            <Text style={styles.subSectionTitle}>⏰ Shift Timings & Grace Period</Text>

                                                            {/* Allow Late Check-In */}
                                                            <View style={styles.toggleRow}>
                                                                <View style={{ flex: 1, marginRight: 10 }}>
                                                                    <Text style={styles.toggleTitle}>Allow Late Check-In</Text>
                                                                    <Text style={styles.toggleSub}>
                                                                        If enabled, employees can check in after grace period with a Late badge. If disabled, check-in button locks after cutoff.
                                                                    </Text>
                                                                    <Text style={styles.inputLabel}>
                                                                        {isAllEmployees ? 'DEFAULT SHIFT START TIME' : 'TARGET SHIFT START TIME (SELECTED STAFF)'}
                                                                    </Text>
                                                                    <View style={styles.quickChipsRow}>
                                                                        {SHIFT_START_PRESETS.map((t) => (
                                                                            <TouchableOpacity
                                                                                key={t}
                                                                                style={[styles.chip, shiftStartTime === t && styles.chipActive]}
                                                                                onPress={() => setShiftStartTime(t)}
                                                                            >
                                                                                <Text style={[styles.chipText, shiftStartTime === t && styles.chipTextActive]}>
                                                                                    {t} AM
                                                                                </Text>
                                                                            </TouchableOpacity>
                                                                        ))}
                                                                    </View>
                                                                    <Switch
                                                                        value={allowLateCheckIn}
                                                                        onValueChange={setAllowLateCheckIn}
                                                                        trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                                                        thumbColor={allowLateCheckIn ? '#0284c7' : '#f8fafc'}
                        <TextInput
                                                                        style={styles.textInput}
                                                                        value={shiftStartTime}
                                                                        onChangeText={setShiftStartTime}
                                                                        placeholder="e.g. 09:00"
                                                                        placeholderTextColor="#94a3b8"
                                                                    />
                                                                </View>
                                                            </View>

                                                            {/* SECTION 2: GEOFENCING & GPS */}
                                                            <View style={styles.sectionCard}>
                                                                <Text style={styles.subSectionTitle}>📍 Office Geofencing & Location</Text>
                                                                <Text style={styles.inputLabel}>LATE ARRIVAL GRACE WINDOW (MINUTES)</Text>
                                                                <View style={styles.quickChipsRow}>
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
                                                                    style={styles.textInput}
                                                                    value={String(lateThreshold)}
                                                                    onChangeText={(v) => setLateThreshold(parseInt(v, 10) || 0)}
                                                                    keyboardType="numeric"
                                                                    placeholder="Grace period in minutes"
                                                                    placeholderTextColor="#94a3b8"
                                                                />

                                                                {/* Enforce Geofence Toggle */}
                                                                <View style={styles.toggleRow}>
                                                                    <View style={{ flex: 1, marginRight: 10 }}>
                                                                        <Text style={styles.toggleTitle}>Enforce Office Geofence</Text>
                                                                        <Text style={styles.toggleSub}>
                                                                            Strictly require employees to be within office radius to check in. (Turn off for remote/field staff).
                                                                        </Text>
                                                                        {/* Allow Late Check-In */}
                                                                        <View style={styles.toggleRow}>
                                                                            <View style={{ flex: 1, marginRight: 10 }}>
                                                                                <Text style={styles.toggleTitle}>Allow Late Check-In</Text>
                                                                                <Text style={styles.toggleSub}>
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
                                                                        <Switch
                                                                            value={enforceGeofence}
                                                                            onValueChange={setEnforceGeofence}
                                                                            trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                                                            thumbColor={enforceGeofence ? '#0284c7' : '#f8fafc'}
                                                                        />
                                                                    </View>

                                                                    {enforceGeofence && (
                                                                        <View style={styles.geofenceConfigBox}>
                                                                            <View style={styles.gpsAutoRow}>
                                                                                <Text style={styles.inputLabel}>OFFICE GPS COORDINATES</Text>
                                                                                <TouchableOpacity
                                                                                    style={styles.detectGpsBtn}
                                                                                    onPress={handleAutoDetectGps}
                                                                                    disabled={detectingGps}
                                                                                >
                                                                                    {detectingGps ? (
                                                                                        <ActivityIndicator size="small" color="#0284c7" />
                                                                                    ) : (
                                                                                        <Text style={styles.detectGpsBtnText}>📍 Auto-Detect Current GPS</Text>
                                                                                    )}
                                                                                </TouchableOpacity>
                                                                                {/* SECTION 2: GEOFENCING & GPS */}
                                                                                <View style={styles.sectionCard}>
                                                                                    <Text style={styles.subSectionTitle}>📍 Office Geofencing & Location</Text>

                                                                                    {/* Enforce Geofence Toggle */}
                                                                                    <View style={styles.toggleRow}>
                                                                                        <View style={{ flex: 1, marginRight: 10 }}>
                                                                                            <Text style={styles.toggleTitle}>Enforce Office Geofence</Text>
                                                                                            <Text style={styles.toggleSub}>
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

                                                                                    <View style={styles.coordsInputRow}>
                                                                                        <View style={{ flex: 1, marginRight: 8 }}>
                                                                                            <Text style={styles.coordLabel}>Latitude</Text>
                                                                                            <TextInput
                                                                                                style={styles.textInput}
                                                                                                value={officeLat}
                                                                                                onChangeText={setOfficeLat}
                                                                                                keyboardType="numeric"
                                                                                                placeholder="e.g. 28.5355"
                                                                                                placeholderTextColor="#94a3b8"
                                                                                            />
                                                                                            {enforceGeofence && (
                            <View style={styles.geofenceConfigBox}>
                                <View style={styles.gpsAutoRow}>
                                    <Text style={styles.inputLabel}>OFFICE GPS COORDINATES</Text>
                                    <TouchableOpacity
                                        style={styles.detectGpsBtn}
                                        onPress={handleAutoDetectGps}
                                        disabled={detectingGps}
                                    >
                                        {detectingGps ? (
                                            <ActivityIndicator size="small" color="#0284c7" />
                                        ) : (
                                            <Text style={styles.detectGpsBtnText}>📍 Auto-Detect Current GPS</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.coordLabel}>Longitude</Text>
                                    <TextInput
                                        style={styles.textInput}
                                        value={officeLng}
                                        onChangeText={setOfficeLng}
                                        keyboardType="numeric"
                                        placeholder="e.g. 77.3910"
                                        placeholderTextColor="#94a3b8"
                                    />

                                <View style={styles.coordsInputRow}>
                                    <View style={{ flex: 1, marginRight: 8 }}>
                                        <Text style={styles.coordLabel}>Latitude</Text>
                                        <TextInput
                                            style={styles.textInput}
                                            value={officeLat}
                                            onChangeText={setOfficeLat}
                                            keyboardType="numeric"
                                            placeholder="e.g. 28.5355"
                                            placeholderTextColor="#94a3b8"
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.coordLabel}>Longitude</Text>
                                        <TextInput
                                            style={styles.textInput}
                                            value={officeLng}
                                            onChangeText={setOfficeLng}
                                            keyboardType="numeric"
                                            placeholder="e.g. 77.3910"
                                            placeholderTextColor="#94a3b8"
                                        />
                                    </View>
                                </View>

                                <Text style={[styles.inputLabel, { marginTop: 12 }]}>ALLOWED OFFICE RADIUS (METERS)</Text>
                                <View style={styles.quickChipsRow}>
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
                                    style={styles.textInput}
                                    value={String(allowedRadiusMeters)}
                                    onChangeText={(v) => setAllowedRadiusMeters(parseInt(v, 10) || 0)}
                                    keyboardType="numeric"
                                    placeholder="Radius in meters"
                                    placeholderTextColor="#94a3b8"
                                />
                            </View>
                        )}
                    </View>

                            <Text style={[styles.inputLabel, { marginTop: 12 }]}>ALLOWED OFFICE RADIUS (METERS)</Text>
                            <View style={styles.quickChipsRow}>
                                {RADIUS_PRESETS.map((r) => (
                    {/* SECTION 3: WORKING DAYS */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.subSectionTitle}>🗓️ Active Working Days</Text>
                        <Text style={styles.toggleSub}>Select standard days when attendance check-in is expected.</Text>

                        <View style={styles.daysRow}>
                            {DAYS_MAP.map((day) => {
                                const isSelected = workingDays.includes(day.id);
                                return (
                                    <TouchableOpacity
                                        key={r}
                                        style={[styles.chip, allowedRadiusMeters === r && styles.chipActive]}
                                        onPress={() => setAllowedRadiusMeters(r)}
                                        key={day.id}
                                        style={[styles.dayBtn, isSelected && styles.dayBtnActive]}
                                        onPress={() => toggleWorkingDay(day.id)}
                                    >
                                        <Text style={[styles.chipText, allowedRadiusMeters === r && styles.chipTextActive]}>
                                            {r}m
                                        <Text style={[styles.dayBtnText, isSelected && styles.dayBtnTextActive]}>
                                            {day.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                            <TextInput
                                style={styles.textInput}
                                value={String(allowedRadiusMeters)}
                                onChangeText={(v) => setAllowedRadiusMeters(parseInt(v, 10) || 0)}
                                keyboardType="numeric"
                                placeholder="Radius in meters"
                                placeholderTextColor="#94a3b8"
                            />
                                );
                            })}
                        </View>
                                                                                            )}
                                                                                        </View>

                                                                                        {/* SECTION 3: WORKING DAYS */}
                                                                                        <View style={styles.sectionCard}>
                                                                                            <Text style={styles.subSectionTitle}>🗓️ Active Working Days</Text>
                                                                                            <Text style={styles.toggleSub}>Select standard days when attendance check-in is expected.</Text>

                                                                                            <View style={styles.daysRow}>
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
                                                                                        <View style={styles.sectionCard}>
                                                                                            <Text style={styles.subSectionTitle}>🔔 Evening Reminders & Auto-Checkout</Text>
                                                                                            {/* SECTION 4: EVENING REMINDERS & AUTO-CHECKOUT */}
                                                                                            <View style={styles.sectionCard}>
                                                                                                <Text style={styles.subSectionTitle}>🔔 Evening Reminders & Auto-Checkout</Text>

                                                                                                <View style={styles.coordsInputRow}>
                                                                                                    <View style={{ flex: 1, marginRight: 8 }}>
                                                                                                        <Text style={styles.inputLabel}>1ST REMINDER</Text>
                                                                                                        <TextInput
                                                                                                            style={styles.textInput}
                                                                                                            value={checkoutReminder1}
                                                                                                            onChangeText={setCheckoutReminder1}
                                                                                                            placeholder="e.g. 17:00"
                                                                                                            placeholderTextColor="#94a3b8"
                                                                                                        />
                                                                                                        <View style={styles.coordsInputRow}>
                                                                                                            <View style={{ flex: 1, marginRight: 8 }}>
                                                                                                                <Text style={styles.inputLabel}>1ST REMINDER</Text>
                                                                                                                <TextInput
                                                                                                                    style={styles.textInput}
                                                                                                                    value={checkoutReminder1}
                                                                                                                    onChangeText={setCheckoutReminder1}
                                                                                                                    placeholder="e.g. 17:00"
                                                                                                                    placeholderTextColor="#94a3b8"
                                                                                                                />
                                                                                                            </View>
                                                                                                            <View style={{ flex: 1 }}>
                                                                                                                <Text style={styles.inputLabel}>2ND REMINDER</Text>
                                                                                                                <TextInput
                                                                                                                    style={styles.textInput}
                                                                                                                    value={checkoutReminder2}
                                                                                                                    onChangeText={setCheckoutReminder2}
                                                                                                                    placeholder="e.g. 18:30"
                                                                                                                    placeholderTextColor="#94a3b8"
                                                                                                                />
                                                                                                            </View>
                                                                                                        </View>
                                                                                                        <View style={{ flex: 1 }}>
                                                                                                            <Text style={styles.inputLabel}>2ND REMINDER</Text>
                                                                                                            <TextInput
                                                                                                                style={styles.textInput}
                                                                                                                value={checkoutReminder2}
                                                                                                                onChangeText={setCheckoutReminder2}
                                                                                                                placeholder="e.g. 18:30"
                                                                                                                placeholderTextColor="#94a3b8"
                                                                                                            />
                                                                                                        </View>

                                                                                                        <Text style={[styles.inputLabel, { marginTop: 10 }]}>AUTO-CHECKOUT CUTOFF TIME (24H)</Text>
                                                                                                        <TextInput
                                                                                                            style={styles.textInput}
                                                                                                            value={autoCheckoutTime}
                                                                                                            onChangeText={setAutoCheckoutTime}
                                                                                                            placeholder="e.g. 19:00"
                                                                                                            placeholderTextColor="#94a3b8"
                                                                                                        />
                                                                                                        <Text style={styles.helperText}>
                                                                                                            Unclosed shifts past this time will be automatically closed by the background scheduler.
                                                                                                        </Text>
                                                                                                    </View>

                                                                                                    <Text style={[styles.inputLabel, { marginTop: 10 }]}>AUTO-CHECKOUT CUTOFF TIME (24H)</Text>
                                                                                                    <TextInput
                                                                                                        style={styles.textInput}
                                                                                                        value={autoCheckoutTime}
                                                                                                        onChangeText={setAutoCheckoutTime}
                                                                                                        placeholder="e.g. 19:00"
                                                                                                        placeholderTextColor="#94a3b8"
                                                                                                    />
                                                                                                    <Text style={styles.helperText}>
                                                                                                        Unclosed shifts past this time will be automatically closed by the background scheduler.
                                                                                                    </Text>
                                                                                                </View>

                                                                                                {/* SAVE BUTTON */}
                                                                                                <TouchableOpacity
                                                                                                    style={styles.saveBtn}
                                                                                                    onPress={handleSaveAttendanceConfig}
                                                                                                    disabled={saving}
                                                                                                    activeOpacity={0.8}
                                                                                                >
                                                                                                    {saving ? (
                                                                                                        <ActivityIndicator size="small" color="#ffffff" />
                                                                                                    ) : (
                                                                                                        <Text style={styles.saveBtnText}>Save Attendance Settings</Text>
                    {/* SAVE BUTTON */}
                                                                                                    <TouchableOpacity
                                                                                                        style={styles.saveBtn}
                                                                                                        onPress={handleSaveAttendanceConfig}
                                                                                                        disabled={saving}
                                                                                                        activeOpacity={0.8}
                                                                                                    >
                                                                                                        {saving ? (
                                                                                                            <ActivityIndicator size="small" color="#ffffff" />
                                                                                                        ) : (
                                                                                                            <Text style={styles.saveBtnText}>
                                                                                                                {isAllEmployees
                                                                                                                    ? 'Save Attendance Settings (All Employees)'
                                                                                                                    : `Save Shift Timings for ${selectedEmployeeIds.length} Selected Staff`}
                                                                                                            </Text>
                                                                                                        )}
                                                                                                    </TouchableOpacity>
                                                                                                </ScrollView>
        )}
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
                                                                                            <View style={styles.modalOverlay}>
                                                                                                <View style={styles.modalContent}>
                                                                                                    {/* Modal Header */}
                                                                                                    <View style={styles.modalHeader}>
                                                                                                        <View>
                                                                                                            <Text style={styles.modalTitle}>Select Target Scope</Text>
                                                                                                            <Text style={styles.modalSub}>Configure company-wide or specific employees</Text>
                                                                                                            {/* EMPLOYEE MULTI-SELECT & SCOPE MODAL */}
                                                                                                            <Modal
                                                                                                                visible={modalVisible}
                                                                                                                animationType="slide"
                                                                                                                transparent={true}
                                                                                                                onRequestClose={() => setModalVisible(false)}
                                                                                                            >
                                                                                                                <View style={styles.modalOverlay}>
                                                                                                                    <View style={styles.modalContent}>
                                                                                                                        {/* Modal Header */}
                                                                                                                        <View style={styles.modalHeader}>
                                                                                                                            <View>
                                                                                                                                <Text style={styles.modalTitle}>Select Target Scope</Text>
                                                                                                                                <Text style={styles.modalSub}>Configure company-wide or specific employees</Text>
                                                                                                                            </View>
                                                                                                                            <TouchableOpacity
                                                                                                                                style={styles.modalCloseBtn}
                                                                                                                                onPress={() => setModalVisible(false)}
                                                                                                                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                                                                                            >
                                                                                                                                <Text style={styles.modalCloseText}>✕</Text>
                                                                                                                            </TouchableOpacity>
                                                                                                                        </View>

                                                                                                                        {/* Option 1: All Employees */}
                                                                                                                        <TouchableOpacity
                                                                                                                            style={styles.modalCloseBtn}
                                                                                                                            onPress={() => setModalVisible(false)}
                                                                                                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                                                                                            style={[styles.allEmployeesOption, isAllEmployees && styles.allEmployeesOptionActive]}
                                                                                                                            onPress={handleSelectAllScope}
                                                                                                                            activeOpacity={0.7}
                                                                                                                        >
                                                                                                                            <Text style={styles.modalCloseText}>✕</Text>
                                                                                                                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                                                                                                                <Text style={{ fontSize: 22, marginRight: 12 }}>🏢</Text>
                                                                                                                                <View style={{ flex: 1 }}>
                                                                                                                                    <Text style={[styles.allOptionTitle, isAllEmployees && styles.allOptionTitleActive]}>
                                                                                                                                        All Employees (Company Default)
                                                                                                                                    </Text>
                                                                                                                                    <Text style={styles.allOptionSub}>
                                                                                                                                        Applies standard timings & rules to all {employees.length} members
                                                                                                                                    </Text>
                                                                                                                                </View>
                                                                                                                            </View>
                                                                                                                            <View style={[styles.radioCircle, isAllEmployees && styles.radioCircleActive]}>
                                                                                                                                {isAllEmployees && <View style={styles.radioInner} />}
                                                                                                                            </View>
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
                                                                                                                                <Text style={styles.allOptionSub}>
                                                                                                                                    Applies standard timings & rules to all {employees.length} members
                                                                                                                                </Text>
                                                                                                                            </View>
                                                                                                                            <View style={styles.dividerRow}>
                                                                                                                                <View style={styles.dividerLine} />
                                                                                                                                <Text style={styles.dividerText}>OR SELECT MULTIPLE EMPLOYEES</Text>
                                                                                                                                <View style={styles.dividerLine} />
                                                                                                                            </View>
                                                                                                                            <View style={[styles.radioCircle, isAllEmployees && styles.radioCircleActive]}>
                                                                                                                                {isAllEmployees && <View style={styles.radioInner} />}

                                                                                                                                {/* Search and Action Bar */}
                                                                                                                                <View style={styles.searchBarContainer}>
                                                                                                                                    <TextInput
                                                                                                                                        style={styles.searchBarInput}
                                                                                                                                        placeholder="🔍 Search name, dept, or code..."
                                                                                                                                        placeholderTextColor="#94a3b8"
                                                                                                                                        value={searchQuery}
                                                                                                                                        onChangeText={setSearchQuery}
                                                                                                                                        autoCapitalize="none"
                                                                                                                                    />
                                                                                                                                    {searchQuery.length > 0 && (
                                                                                                                                        <TouchableOpacity
                                                                                                                                            style={styles.clearSearchBtn}
                                                                                                                                            onPress={() => setSearchQuery('')}
                                                                                                                                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                                                                                                                        >
                                                                                                                                            <Text style={{ color: '#94a3b8', fontSize: 13, fontWeight: '700' }}>✕</Text>
                                                                                                                                        </TouchableOpacity>
                                                                                                                                    )}
                                                                                                                                </View>
                                                                                                                            </TouchableOpacity>

                                                                                                                            <View style={styles.dividerRow}>
                                                                                                                                <View style={styles.dividerLine} />
                                                                                                                                <Text style={styles.dividerText}>OR SELECT MULTIPLE EMPLOYEES</Text>
                                                                                                                                <View style={styles.dividerLine} />
                                                                                                                            </View>

                                                                                                                            {/* Search and Action Bar */}
                                                                                                                            <View style={styles.searchBarContainer}>
                                                                                                                                <TextInput
                                                                                                                                    style={styles.searchBarInput}
                                                                                                                                    placeholder="🔍 Search name, dept, or code..."
                                                                                                                                    placeholderTextColor="#94a3b8"
                                                                                                                                    value={searchQuery}
                                                                                                                                    onChangeText={setSearchQuery}
                                                                                                                                    autoCapitalize="none"
                                                                                                                                />
                                                                                                                                {searchQuery.length > 0 && (
                        <View style={styles.multiActionRow}>
                            <Text style={styles.multiActionCount}>
                                {!isAllEmployees ? selectedEmployeeIds.length : 0} of {employees.length} selected
                            </Text>
                            <TouchableOpacity
                                style={styles.clearSearchBtn}
                                onPress={() => setSearchQuery('')}
                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                style={styles.toggleSelectAllBtn}
                                onPress={handleToggleSelectAllInCustom}
                            >
                                <Text style={{ color: '#94a3b8', fontSize: 13, fontWeight: '700' }}>✕</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    <View style={styles.multiActionRow}>
                        <Text style={styles.multiActionCount}>
                            {!isAllEmployees ? selectedEmployeeIds.length : 0} of {employees.length} selected
                        </Text>
                        <TouchableOpacity
                            style={styles.toggleSelectAllBtn}
                            onPress={handleToggleSelectAllInCustom}
                        >
                            <Text style={styles.toggleSelectAllText}>
                                {!isAllEmployees &&
                                <Text style={styles.toggleSelectAllText}>
                                    {!isAllEmployees &&
                                    selectedEmployeeIds.length === filteredEmployees.length &&
                                    filteredEmployees.length > 0
                                    ? 'Deselect All'
                                    : 'Select All Filtered'}
                            </Text>
                        </TouchableOpacity>
                    </View>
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
                                                                                                                        return (
                                                                                                                            <TouchableOpacity
                                                                                                                                style={[styles.empListItem, isSelected && styles.empListItemSelected]}
                                                                                                                                onPress={() => handleToggleEmployee(item.id)}
                                                                                                                                activeOpacity={0.7}
                                                                                                                            >
                                                                                                                                <View style={[styles.empCheckbox, isSelected && styles.empCheckboxSelected]}>
                                                                                                                                    {isSelected && <Text style={styles.empCheckmark}>✓</Text>}
                                                                                                                                </View>
                                                                                                                                <View style={styles.empAvatar}>
                                                                                                                                    <Text style={styles.empAvatarText}>
                                                                                                                                        {item.name ? item.name.charAt(0).toUpperCase() : 'U'}
                                                                                                                                    </Text>
                                                                                                                                </View>
                                                                                                                                <View style={{ flex: 1, marginHorizontal: 8 }}>
                                                                                                                                    <Text style={styles.empListName} numberOfLines={1}>
                                                                                                                                        {item.name}
                                                                                                                                    </Text>
                                                                                                                                    <Text style={styles.empListSub} numberOfLines={1}>
                                                                                                                                        {item.department || 'General'} • {item.designation || 'Staff'}
                                                                                                                                        {item.employeeCode ? ` (${item.employeeCode})` : ''}
                                                                                                                                    </Text>
                                                                                                                                </View>
                                                                                                                                <View style={styles.empShiftBadge}>
                                                                                                                                    <Text style={styles.empShiftText}>⏰ {item.shiftStartTime || '09:00'}</Text>
                                                                                                                                </View>
                                                                                                                            </TouchableOpacity>
                                                                                                                        );
                                                                                                                    }}
                                                                                                                    ListEmptyComponent={
                                                                                                                        <View style={styles.emptyList}>
                                                                                                                            <Text style={styles.emptyListText}>No employees found matching "{searchQuery}"</Text>
                                                                                                                        </View>
                                                                                                                    }
                                                                                                                />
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
                                                                                                                        return (
                                                                                                                            <TouchableOpacity
                                                                                                                                style={[styles.empListItem, isSelected && styles.empListItemSelected]}
                                                                                                                                onPress={() => handleToggleEmployee(item.id)}
                                                                                                                                activeOpacity={0.7}
                                                                                                                            >
                                                                                                                                <View style={[styles.empCheckbox, isSelected && styles.empCheckboxSelected]}>
                                                                                                                                    {isSelected && <Text style={styles.empCheckmark}>✓</Text>}
                                                                                                                                </View>
                                                                                                                                <View style={styles.empAvatar}>
                                                                                                                                    <Text style={styles.empAvatarText}>
                                                                                                                                        {item.name ? item.name.charAt(0).toUpperCase() : 'U'}
                                                                                                                                    </Text>
                                                                                                                                </View>
                                                                                                                                <View style={{ flex: 1, marginHorizontal: 8 }}>
                                                                                                                                    <Text style={styles.empListName} numberOfLines={1}>
                                                                                                                                        {item.name}
                                                                                                                                    </Text>
                                                                                                                                    <Text style={styles.empListSub} numberOfLines={1}>
                                                                                                                                        {item.department || 'General'} • {item.designation || 'Staff'}
                                                                                                                                        {item.employeeCode ? ` (${item.employeeCode})` : ''}
                                                                                                                                    </Text>
                                                                                                                                </View>
                                                                                                                                <View style={styles.empShiftBadge}>
                                                                                                                                    <Text style={styles.empShiftText}>⏰ {item.shiftStartTime || '09:00'}</Text>
                                                                                                                                </View>
                                                                                                                            </TouchableOpacity>
                                                                                                                        );
                                                                                                                    }}
                                                                                                                    ListEmptyComponent={
                                                                                                                        <View style={styles.emptyList}>
                                                                                                                            <Text style={styles.emptyListText}>No employees found matching "{searchQuery}"</Text>
                                                                                                                        </View>
                                                                                                                    }
                                                                                                                />

                                                                                                                {/* Modal Bottom Done Bar */}
                                                                                                                <View style={styles.modalBottomBar}>
                                                                                                                    <TouchableOpacity
                                                                                                                        style={styles.modalDoneBtn}
                                                                                                                        onPress={() => setModalVisible(false)}
                                                                                                                    >
                                                                                                                        <Text style={styles.modalDoneBtnText}>
                                                                                                                            {isAllEmployees
                                                                                                                                ? 'Apply Company-Wide (All Employees)'
                                                                                                                                : `Apply Selection (${selectedEmployeeIds.length} Staff)`}
                                                                                                                        </Text>
                                                                                                                    </TouchableOpacity>
                                                                                                                    {/* Modal Bottom Done Bar */}
                                                                                                                    <View style={styles.modalBottomBar}>
                                                                                                                        <TouchableOpacity
                                                                                                                            style={styles.modalDoneBtn}
                                                                                                                            onPress={() => setModalVisible(false)}
                                                                                                                        >
                                                                                                                            <Text style={styles.modalDoneBtnText}>
                                                                                                                                {isAllEmployees
                                                                                                                                    ? 'Apply Company-Wide (All Employees)'
                                                                                                                                    : `Apply Selection (${selectedEmployeeIds.length} Staff)`}
                                                                                                                            </Text>
                                                                                                                        </TouchableOpacity>
                                                                                                                    </View>
                                                                                                                </View>
                                                                                                        </View>
                                                                                                    </View>
                                                                                                </Modal>
                                                                                            </SafeAreaView>
                                                                                            );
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
                                                                                    rolesScroll: {
                                                                                        gap: 8,
                                                                                    paddingBottom: 4,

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
                                                                                    rolePill: {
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
                                                                                    maxWidth: 160,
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
                                                                                    paddingVertical: 7,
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
                                                                                    rolePillActive: {
                                                                                        backgroundColor: '#0284c7',
                                                                                    borderColor: '#0284c7',
                                                                                    scopeIconBox: {
                                                                                        width: 38,
                                                                                    height: 38,
                                                                                    borderRadius: 10,
                                                                                    backgroundColor: '#e0f2fe',
                                                                                    alignItems: 'center',
                                                                                    justifyContent: 'center',
            },
                                                                                    rolePillText: {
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
                                                                                    fontWeight: '600',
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
                                                                                    rolePillTextActive: {
                                                                                        color: '#ffffff',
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
                                                                                    maxWidth: 160,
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
                });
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
});
