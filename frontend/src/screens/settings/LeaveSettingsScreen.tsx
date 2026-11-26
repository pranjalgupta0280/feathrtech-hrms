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
import apiClient from '../../api/client';

interface EmployeeItem {
    id: string;
    name: string;
    employeeCode: string;
    department: string;
    designation: string;
    quotas: Record<string, number>;
}

interface LeaveTypeItem {
    id: string;
    code: string;
    name: string;
    defaultQuota: number;
    isPaid: boolean;
    halfDayAllowed: boolean;
    carryForward: boolean;
    carryForwardCap: number;
    sandwichRule: boolean;
    requiresAttachment: boolean;
    noticeDays: number;
    backdateDays: number;
}

export default function LeaveSettingsScreen({ navigation }: { navigation: any }) {
    // Loading & Saving states
    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);

    // Target Scope State: All Employees vs Specific Employees
    const [employees, setEmployees] = useState<EmployeeItem[]>([]);
    const [leaveTypes, setLeaveTypes] = useState<LeaveTypeItem[]>([]);
    const [isAllEmployees, setIsAllEmployees] = useState<boolean>(true);
    const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
    const [modalVisible, setModalVisible] = useState<boolean>(false);
    const [searchQuery, setSearchQuery] = useState<string>('');

    // Leave Allocation Quotas (CL, SL, EL, COMP)
    const [quotaCL, setQuotaCL] = useState<number>(12);
    const [quotaSL, setQuotaSL] = useState<number>(10);
    const [quotaEL, setQuotaEL] = useState<number>(15);
    const [quotaCOMP, setQuotaCOMP] = useState<number>(0);

    // Policy Rule Flags
    const [carryForward, setCarryForward] = useState<boolean>(true);
    const [carryForwardCap, setCarryForwardCap] = useState<number>(30);
    const [halfDayAllowed, setHalfDayAllowed] = useState<boolean>(true);
    const [sandwichRule, setSandwichRule] = useState<boolean>(false);
    const [requiresAttachment, setRequiresAttachment] = useState<boolean>(false);
    const [noticeDays, setNoticeDays] = useState<number>(7);
    const [backdateDays, setBackdateDays] = useState<number>(0);

    // Fetch Overview (Leave Types, Policies & Employees)
    const fetchSettings = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get('/leaves/settings/overview');
            if (res.data) {
                const fetchedEmployees: EmployeeItem[] = res.data.employees || [];
                const fetchedTypes: LeaveTypeItem[] = res.data.leaveTypes || [];
                setEmployees(fetchedEmployees);
                setLeaveTypes(fetchedTypes);

                // Populate form with existing leave type quotas & policies
                const cl = fetchedTypes.find((t) => t.code === 'CL');
                const sl = fetchedTypes.find((t) => t.code === 'SL');
                const el = fetchedTypes.find((t) => t.code === 'EL');
                const comp = fetchedTypes.find((t) => t.code === 'COMP');

                if (cl && cl.defaultQuota != null) setQuotaCL(Number(cl.defaultQuota));
                if (sl && sl.defaultQuota != null) setQuotaSL(Number(sl.defaultQuota));
                if (el && el.defaultQuota != null) setQuotaEL(Number(el.defaultQuota));
                if (comp && comp.defaultQuota != null) setQuotaCOMP(Number(comp.defaultQuota));

                const sampleType = el || cl || fetchedTypes[0];
                if (sampleType) {
                    if (sampleType.carryForward !== undefined) setCarryForward(sampleType.carryForward);
                    if (sampleType.carryForwardCap != null) setCarryForwardCap(sampleType.carryForwardCap);
                    if (sampleType.halfDayAllowed !== undefined) setHalfDayAllowed(sampleType.halfDayAllowed);
                    if (sampleType.sandwichRule !== undefined) setSandwichRule(sampleType.sandwichRule);
                    if (sampleType.requiresAttachment !== undefined) setRequiresAttachment(sampleType.requiresAttachment);
                    if (sampleType.noticeDays != null) setNoticeDays(sampleType.noticeDays);
                    if (sampleType.backdateDays != null) setBackdateDays(sampleType.backdateDays);
                }
            }
        } catch (err: any) {
            console.error('Failed to load leave settings overview:', err?.message || err);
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
        setModalVisible(false);
    };

    // Toggle single employee selection
    const handleToggleEmployee = (empId: string) => {
        setIsAllEmployees(false);
        setSelectedEmployeeIds((prev) => {
            const next = prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId];
            if (next.length === 1) {
                const emp = employees.find((e) => e.id === next[0]);
                if (emp && emp.quotas) {
                    if (emp.quotas.CL != null) setQuotaCL(emp.quotas.CL);
                    if (emp.quotas.SL != null) setQuotaSL(emp.quotas.SL);
                    if (emp.quotas.EL != null) setQuotaEL(emp.quotas.EL);
                    if (emp.quotas.COMP != null) setQuotaCOMP(emp.quotas.COMP);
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

    // Remove single employee from badges on main screen
    const handleRemoveSelectedEmployee = (empId: string) => {
        setSelectedEmployeeIds((prev) => {
            const next = prev.filter((id) => id !== empId);
            if (next.length === 0) {
                setIsAllEmployees(true);
            }
            return next;
        });
    };

    // Save Leave Configuration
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
                quotas: {
                    CL: quotaCL,
                    SL: quotaSL,
                    EL: quotaEL,
                    COMP: quotaCOMP,
                },
                policies: {
                    carryForward,
                    carryForwardCap,
                    halfDayAllowed,
                    sandwichRule,
                    requiresAttachment,
                    noticeDays,
                    backdateDays,
                },
            };

            await apiClient.patch('/leaves/settings', payload);
            Alert.alert(
                'Settings Saved',
                isAllEmployees
                    ? 'Company-wide leave quotas and policy rules saved successfully.'
                    : `Custom leave quotas updated for ${selectedEmployeeIds.length} selected employee(s).`
            );
            fetchSettings();
        } catch (err: any) {
            Alert.alert('Save Failed', err.response?.data?.message || 'Failed to save leave settings.');
        } finally {
            setSaving(false);
        }
    };

    // Presets
    const CL_PRESETS = [6, 10, 12, 14, 15];
    const SL_PRESETS = [6, 8, 10, 12, 15];
    const EL_PRESETS = [10, 15, 18, 20, 24];
    const CAP_PRESETS = [15, 20, 30, 45, 60];
    const NOTICE_PRESETS = [0, 1, 3, 7, 14];
    const BACKDATE_PRESETS = [0, 1, 2, 3, 5];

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
                    <Text style={styles.headerTitle}>Leave & Quota Settings</Text>
                    <Text style={styles.headerSub}>Annual allocations, carry-forward & leave rules</Text>
                </View>
            </View>

            {loading ? (
                <View style={styles.loaderCenter}>
                    <ActivityIndicator size="large" color="#0284c7" />
                    <Text style={styles.loaderText}>Loading leave policies and allocations...</Text>
                </View>
            ) : (
                <ScrollView
                    style={styles.container}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    {/* TARGET SCOPE SELECTION DROPDOWN */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.inputLabel}>CONFIGURATION TARGET SCOPE</Text>
                        <TouchableOpacity
                            style={styles.dropdownTrigger}
                            onPress={() => setModalVisible(true)}
                            activeOpacity={0.7}
                        >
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
                                        ? `Standard leave quotas & rules apply to all ${employees.length} members`
                                        : 'Individual leave balance override for selected team members'}
                                </Text>
                            </View>
                            <View style={styles.chevronBox}>
                                <Text style={styles.chevronText}>▼</Text>
                            </View>
                        </TouchableOpacity>

                        {/* Selected employee badges when custom selection is active */}
                        {!isAllEmployees && (
                            <View style={styles.selectedPillsContainer}>
                                <View style={styles.selectedPillsHeader}>
                                    <Text style={styles.selectedCountText}>
                                        Selected Staff ({selectedEmployeeIds.length}):
                                    </Text>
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

                    {/* SECTION 1: ANNUAL LEAVE ALLOCATIONS */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.subSectionTitle}>🏖️ Annual Leave Quota Allocations</Text>
                        <Text style={styles.toggleSub}>
                            {isAllEmployees
                                ? 'Sets standard annual days credited company-wide per calendar year.'
                                : 'Overrides yearly quota balances for selected staff members.'}
                        </Text>

                        {/* Casual Leave (CL) */}
                        <Text style={[styles.inputLabel, { marginTop: 12 }]}>CASUAL LEAVE (CL) - DAYS / YEAR</Text>
                        <View style={styles.quickChipsRow}>
                            {CL_PRESETS.map((days) => (
                                <TouchableOpacity
                                    key={days}
                                    style={[styles.chip, quotaCL === days && styles.chipActive]}
                                    onPress={() => setQuotaCL(days)}
                                >
                                    <Text style={[styles.chipText, quotaCL === days && styles.chipTextActive]}>
                                        {days} Days
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TextInput
                            style={styles.textInput}
                            value={String(quotaCL)}
                            onChangeText={(v) => setQuotaCL(parseFloat(v) || 0)}
                            keyboardType="numeric"
                            placeholder="Casual leave days"
                            placeholderTextColor="#94a3b8"
                        />

                        {/* Sick Leave (SL) */}
                        <Text style={[styles.inputLabel, { marginTop: 6 }]}>SICK LEAVE (SL) - DAYS / YEAR</Text>
                        <View style={styles.quickChipsRow}>
                            {SL_PRESETS.map((days) => (
                                <TouchableOpacity
                                    key={days}
                                    style={[styles.chip, quotaSL === days && styles.chipActive]}
                                    onPress={() => setQuotaSL(days)}
                                >
                                    <Text style={[styles.chipText, quotaSL === days && styles.chipTextActive]}>
                                        {days} Days
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TextInput
                            style={styles.textInput}
                            value={String(quotaSL)}
                            onChangeText={(v) => setQuotaSL(parseFloat(v) || 0)}
                            keyboardType="numeric"
                            placeholder="Sick leave days"
                            placeholderTextColor="#94a3b8"
                        />

                        {/* Earned / Privilege Leave (EL) */}
                        <Text style={[styles.inputLabel, { marginTop: 6 }]}>EARNED LEAVE (EL) - DAYS / YEAR</Text>
                        <View style={styles.quickChipsRow}>
                            {EL_PRESETS.map((days) => (
                                <TouchableOpacity
                                    key={days}
                                    style={[styles.chip, quotaEL === days && styles.chipActive]}
                                    onPress={() => setQuotaEL(days)}
                                >
                                    <Text style={[styles.chipText, quotaEL === days && styles.chipTextActive]}>
                                        {days} Days
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TextInput
                            style={styles.textInput}
                            value={String(quotaEL)}
                            onChangeText={(v) => setQuotaEL(parseFloat(v) || 0)}
                            keyboardType="numeric"
                            placeholder="Earned leave days"
                            placeholderTextColor="#94a3b8"
                        />

                        {/* Comp-Off (COMP) */}
                        <Text style={[styles.inputLabel, { marginTop: 6 }]}>INITIAL COMP-OFF CREDITS</Text>
                        <TextInput
                            style={styles.textInput}
                            value={String(quotaCOMP)}
                            onChangeText={(v) => setQuotaCOMP(parseFloat(v) || 0)}
                            keyboardType="numeric"
                            placeholder="0 days"
                            placeholderTextColor="#94a3b8"
                        />
                    </View>

                    {/* SECTION 2: CARRY-FORWARD & ROLLOVER RULES */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.subSectionTitle}>🔄 Carry-Forward & Rollover Rules</Text>

                        {/* Carry Forward Toggle */}
                        <View style={styles.toggleRow}>
                            <View style={{ flex: 1, marginRight: 10 }}>
                                <Text style={styles.toggleTitle}>Allow Carry-Forward to Next Year</Text>
                                <Text style={styles.toggleSub}>
                                    Unconsumed leaves roll over into subsequent calendar year instead of lapsing.
                                </Text>
                            </View>
                            <Switch
                                value={carryForward}
                                onValueChange={setCarryForward}
                                trackColor={{ false: '#e2e8f0', true: '#fef08a' }}
                                thumbColor={carryForward ? '#d97706' : '#f8fafc'}
                            />
                        </View>

                        {carryForward && (
                            <View style={{ marginTop: 6 }}>
                                <Text style={styles.inputLabel}>MAX CARRY-FORWARD CAP (DAYS)</Text>
                                <View style={styles.quickChipsRow}>
                                    {CAP_PRESETS.map((cap) => (
                                        <TouchableOpacity
                                            key={cap}
                                            style={[styles.chip, carryForwardCap === cap && styles.chipActive]}
                                            onPress={() => setCarryForwardCap(cap)}
                                        >
                                            <Text style={[styles.chipText, carryForwardCap === cap && styles.chipTextActive]}>
                                                {cap} Days
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <TextInput
                                    style={styles.textInput}
                                    value={String(carryForwardCap)}
                                    onChangeText={(v) => setCarryForwardCap(parseInt(v, 10) || 0)}
                                    keyboardType="numeric"
                                    placeholder="Cap in days"
                                    placeholderTextColor="#94a3b8"
                                />
                            </View>
                        )}
                    </View>

                    {/* SECTION 3: BOOKING RULES & SANDWICH POLICIES */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.subSectionTitle}>📋 Booking Constraints & Policies</Text>

                        {/* Half Day Allowed */}
                        <View style={styles.toggleRow}>
                            <View style={{ flex: 1, marginRight: 10 }}>
                                <Text style={styles.toggleTitle}>Allow Half-Day Applications</Text>
                                <Text style={styles.toggleSub}>
                                    Permits employees to apply for 0.5-day leave (First Half or Second Half).
                                </Text>
                            </View>
                            <Switch
                                value={halfDayAllowed}
                                onValueChange={setHalfDayAllowed}
                                trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                thumbColor={halfDayAllowed ? '#0284c7' : '#f8fafc'}
                            />
                        </View>

                        {/* Sandwich Rule */}
                        <View style={styles.toggleRow}>
                            <View style={{ flex: 1, marginRight: 10 }}>
                                <Text style={styles.toggleTitle}>Enforce Sandwich Rule</Text>
                                <Text style={styles.toggleSub}>
                                    Count weekends and public holidays falling between applied leave dates as leaves.
                                </Text>
                            </View>
                            <Switch
                                value={sandwichRule}
                                onValueChange={setSandwichRule}
                                trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                thumbColor={sandwichRule ? '#0284c7' : '#f8fafc'}
                            />
                        </View>

                        {/* Document Requirement */}
                        <View style={styles.toggleRow}>
                            <View style={{ flex: 1, marginRight: 10 }}>
                                <Text style={styles.toggleTitle}>Require Medical Certificate / Attachment</Text>
                                <Text style={styles.toggleSub}>
                                    Mandate file attachment proof for medical and extended sick leave requests.
                                </Text>
                            </View>
                            <Switch
                                value={requiresAttachment}
                                onValueChange={setRequiresAttachment}
                                trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                                thumbColor={requiresAttachment ? '#0284c7' : '#f8fafc'}
                            />
                        </View>
                    </View>

                    {/* SECTION 4: NOTICE & RETROACTIVE WINDOWS */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.subSectionTitle}>⏱️ Advance Notice & Retroactive Windows</Text>

                        <Text style={styles.inputLabel}>MINIMUM ADVANCE NOTICE (DAYS)</Text>
                        <View style={styles.quickChipsRow}>
                            {NOTICE_PRESETS.map((days) => (
                                <TouchableOpacity
                                    key={days}
                                    style={[styles.chip, noticeDays === days && styles.chipActive]}
                                    onPress={() => setNoticeDays(days)}
                                >
                                    <Text style={[styles.chipText, noticeDays === days && styles.chipTextActive]}>
                                        {days === 0 ? '0d (Instant)' : `${days} Days`}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TextInput
                            style={styles.textInput}
                            value={String(noticeDays)}
                            onChangeText={(v) => setNoticeDays(parseInt(v, 10) || 0)}
                            keyboardType="numeric"
                            placeholder="Notice in days"
                            placeholderTextColor="#94a3b8"
                        />

                        <Text style={[styles.inputLabel, { marginTop: 8 }]}>ALLOWED BACKDATE / RETROACTIVE DAYS</Text>
                        <View style={styles.quickChipsRow}>
                            {BACKDATE_PRESETS.map((days) => (
                                <TouchableOpacity
                                    key={days}
                                    style={[styles.chip, backdateDays === days && styles.chipActive]}
                                    onPress={() => setBackdateDays(days)}
                                >
                                    <Text style={[styles.chipText, backdateDays === days && styles.chipTextActive]}>
                                        {days === 0 ? '0d (None)' : `${days} Days`}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TextInput
                            style={styles.textInput}
                            value={String(backdateDays)}
                            onChangeText={(v) => setBackdateDays(parseInt(v, 10) || 0)}
                            keyboardType="numeric"
                            placeholder="Backdate in days"
                            placeholderTextColor="#94a3b8"
                        />
                    </View>

                    {/* SAVE BUTTON */}
                    <TouchableOpacity
                        style={styles.saveBtn}
                        onPress={handleSaveSettings}
                        disabled={saving}
                        activeOpacity={0.8}
                    >
                        {saving ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                            <Text style={styles.saveBtnText}>
                                {isAllEmployees
                                    ? 'Save Leave Policies (All Employees)'
                                    : `Save Leave Quotas for ${selectedEmployeeIds.length} Selected Staff`}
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
                                        Applies standard yearly quotas & rules to all {employees.length} members
                                    </Text>
                                </View>
                            </View>
                            <View style={[styles.radioCircle, isAllEmployees && styles.radioCircleActive]}>
                                {isAllEmployees && <View style={styles.radioInner} />}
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
                                <TouchableOpacity
                                    style={styles.clearSearchBtn}
                                    onPress={() => setSearchQuery('')}
                                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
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
                                const qCL = item.quotas?.CL ?? 12;
                                const qSL = item.quotas?.SL ?? 10;
                                const qEL = item.quotas?.EL ?? 15;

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
                                        <View style={styles.empLimitBadge}>
                                            <Text style={styles.empLimitText}>
                                                CL:{qCL} SL:{qSL} EL:{qEL}
                                            </Text>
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
        backgroundColor: '#fef3c7',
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
        color: '#d97706',
    },
    pillsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    employeeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fef3c7',
        borderColor: '#fde68a',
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
        color: '#b45309',
        flexShrink: 1,
        marginRight: 4,
    },
    removeBadgeBtn: {
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: '#fde68a',
        alignItems: 'center',
        justifyContent: 'center',
    },
    removeBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#b45309',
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
        backgroundColor: '#fef3c7',
        borderColor: '#d97706',
    },
    chipText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
    },
    chipTextActive: {
        color: '#d97706',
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
    saveBtn: {
        backgroundColor: '#d97706',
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
        backgroundColor: '#fffbeb',
        borderColor: '#d97706',
    },
    allOptionTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
    },
    allOptionTitleActive: {
        color: '#d97706',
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
        borderColor: '#d97706',
    },
    radioInner: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#d97706',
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
        color: '#d97706',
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
        backgroundColor: '#fffbeb',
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
        backgroundColor: '#d97706',
        borderColor: '#d97706',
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
        backgroundColor: '#fef3c7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    empLimitText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#92400e',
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
        backgroundColor: '#d97706',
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
