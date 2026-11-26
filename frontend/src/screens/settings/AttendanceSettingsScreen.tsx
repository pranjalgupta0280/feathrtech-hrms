import React, { useState, useEffect, useCallback } from 'react';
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
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as Location from 'expo-location';
import apiClient from '../../api/client';

export default function AttendanceSettingsScreen({ navigation }: { navigation: any }) {
    // Loading & Saving states
    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);
    const [detectingGps, setDetectingGps] = useState<boolean>(false);

    // Available roles list
    const [roles, setRoles] = useState<Array<{ id: string; name: string }>>([]);
    const [selectedRole, setSelectedRole] = useState<string>('all'); // 'all' or roleId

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

    // Fetch Overview (Roles and existing configs)
    const fetchConfigs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get('/attendance/config/overview');
            if (res.data) {
                const fetchedRoles = res.data.roles || [];
                setRoles(fetchedRoles);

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

    // Role selection change
    const handleSelectRole = async (roleId: string) => {
        setSelectedRole(roleId);
        if (roleId === 'all') {
            fetchConfigs();
            return;
        }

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
            }
        } catch {
            // Keep resilient
        } finally {
            setLoading(false);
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

    // Save Attendance Configuration
    const handleSaveAttendanceConfig = async () => {
        const parsedLat = parseFloat(officeLat);
        const parsedLng = parseFloat(officeLng);

        if (enforceGeofence && (isNaN(parsedLat) || isNaN(parsedLng))) {
            Alert.alert('Invalid Location', 'Please provide valid latitude and longitude for office geofencing.');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                roleId: selectedRole,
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
                    ? 'Attendance configurations saved successfully for all employees.'
                    : 'Attendance configurations saved successfully for the selected role.'
            );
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
                    <View style={styles.sectionCard}>
                        <Text style={styles.inputLabel}>CONFIGURATION TARGET SCOPE</Text>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.rolesScroll}
                        >
                            <TouchableOpacity
                                style={[styles.rolePill, selectedRole === 'all' && styles.rolePillActive]}
                                onPress={() => handleSelectRole('all')}
                            >
                                <Text style={[styles.rolePillText, selectedRole === 'all' && styles.rolePillTextActive]}>
                                    🏢 All Employees (Company Default)
                                </Text>
                            </TouchableOpacity>

                            {roles.map((r) => (
                                <TouchableOpacity
                                    key={r.id}
                                    style={[styles.rolePill, selectedRole === r.id && styles.rolePillActive]}
                                    onPress={() => handleSelectRole(r.id)}
                                >
                                    <Text style={[styles.rolePillText, selectedRole === r.id && styles.rolePillTextActive]}>
                                        👤 {r.name}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>

                    {/* SECTION 1: SHIFT TIMINGS & GRACE */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.subSectionTitle}>⏰ Shift Timings & Grace Period</Text>

                        <Text style={styles.inputLabel}>DEFAULT SHIFT START TIME</Text>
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
                    </View>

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
                        )}
                    </TouchableOpacity>
                </ScrollView>
            )}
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
    },
    rolePill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 16,
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    rolePillActive: {
        backgroundColor: '#0284c7',
        borderColor: '#0284c7',
    },
    rolePillText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
    },
    rolePillTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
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
});
