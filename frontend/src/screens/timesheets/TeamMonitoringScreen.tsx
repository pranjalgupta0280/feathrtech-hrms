// frontend/src/screens/TeamMonitoringScreen.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    Modal,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Platform,
    Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';

interface EmployeeItem {
    id: string;
    fullName: string;
    initials: string;
    department: string;
    designation: string;
    openTasksCount: number;
    overdueTasksCount: number;
    onTimeRate: number;
    overdueRate: number;
    availableHours: number;
    loggedHours: number;
    workloadHours: number;
    remainingCapacityHours: number;
    utilisationPercentage: number;
    workloadPercentage: number;
    loadNext7DaysPercentage: number;
    noEstimateCount: number;
    upcomingLeaveBadge: string | null;
    isUtilRed: boolean;
    isLoadRed: boolean;
}

interface ProjectOption {
    id: string;
    name: string;
    code: string;
}

export default function TeamMonitoringScreen({ navigation }: { navigation?: any }) {
    const [managerName, setManagerName] = useState<string>();
    const [reportsCount, setReportsCount] = useState<number>();
    const [totalOpen, setTotalOpen] = useState<number>();
    const [totalOverdue, setTotalOverdue] = useState<number>();
    const [onTimeRate, setOnTimeRate] = useState<number>();

    // Filter states
    const [period, setPeriod] = useState<'this_week' | 'next_7_days' | 'this_month'>('this_week');
    const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
    const [scope, setScope] = useState<'direct_reports' | 'all_reports'>('direct_reports');
    const [sortBy, setSortBy] = useState<'overdue' | 'utilisation' | 'load' | 'name'>('overdue');

    // Data lists
    const [employees, setEmployees] = useState<EmployeeItem[]>([]);

    const [projects, setProjects] = useState<ProjectOption[]>([
        { id: 'all', name: 'All projects', code: 'ALL' },
    ]);

    const [loading, setLoading] = useState<boolean>(false);
    const [refreshing, setRefreshing] = useState<boolean>(false);

    // Modals
    const [isProjectModalVisible, setIsProjectModalVisible] = useState(false);
    const [isScopeModalVisible, setIsScopeModalVisible] = useState(false);
    const [isSortModalVisible, setIsSortModalVisible] = useState(false);

    // Employee Detail Inspection Modal
    const [selectedEmployee, setSelectedEmployee] = useState<EmployeeItem | null>(null);
    const [employeeTasks, setEmployeeTasks] = useState<any[]>([]);
    const [employeeTimeLogs, setEmployeeTimeLogs] = useState<any[]>([]);
    const [loadingEmployeeDetail, setLoadingEmployeeDetail] = useState(false);

    // Fetch team monitoring data
    const fetchTeamMonitoring = useCallback(async () => {
        try {
            setLoading(true);
            const params: any = {
                period,
                scope,
                sortBy,
            };
            if (selectedProjectId !== 'all') {
                params.projectId = selectedProjectId;
            }

            const res = await apiClient.get('/team-monitoring', { params });
            if (res.data) {
                const d = res.data;
                setManagerName(d.managerName || 'Manager');
                setReportsCount(d.reportsCount);
                setTotalOpen(d.totalOpen);
                setTotalOverdue(d.totalOverdue);
                setOnTimeRate(d.onTimeRate);
                if (Array.isArray(d.employees)) {
                    setEmployees(d.employees);
                }
                if (Array.isArray(d.projects)) {
                    setProjects([{ id: 'all', name: 'All projects', code: 'ALL' }, ...d.projects]);
                }
            }
        } catch {
            // Keep default high-fidelity mock data matching SCR-TK-07
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [period, selectedProjectId, scope, sortBy]);

    useEffect(() => {
        fetchTeamMonitoring();
    }, [fetchTeamMonitoring]);

    // Handle tapping an employee
    const handleEmployeePress = async (emp: EmployeeItem) => {
        setSelectedEmployee(emp);
        try {
            setLoadingEmployeeDetail(true);
            const res = await apiClient.get(`/team-monitoring/employee/${emp.id}`);
            if (res.data) {
                setEmployeeTasks(res.data.tasks || []);
                setEmployeeTimeLogs(res.data.timeLogs || []);
            }
        } catch {
            // Sample tasks fallback
            setEmployeeTasks([
                // {
                //     taskCode: 'PRJ014-29',
                //     title: 'API contract definition',
                //     status: 'In Progress',
                //     priority: 'High',
                //     dueDate: '2026-10-15',
                //     estimatedHours: 20,
                //     loggedHours: 14.5,
                // },
                // {
                //     taskCode: 'PRJ014-27',
                //     title: 'Payment retry implementation',
                //     status: 'In Progress',
                //     priority: 'Critical',
                //     dueDate: '2026-10-07',
                //     estimatedHours: 15,
                //     loggedHours: 9,
                // },
                // {
                //     taskCode: 'HR-12',
                //     title: 'Onboarding checklist provisioning',
                //     status: 'To Do',
                //     priority: 'Medium',
                //     dueDate: '2026-10-22',
                //     estimatedHours: 8,
                //     loggedHours: 3.5,
                // },
            ]);
            setEmployeeTimeLogs([
                // { category: 'Task', date: '2026-10-08', hours: 3, notes: 'API endpoint schemas' },
                // { category: 'Meetings', date: '2026-10-08', hours: 1, notes: 'Sprint sync' },
                // { category: 'Training', date: '2026-10-07', hours: 1, notes: 'Security workshop' },
            ]);
        } finally {
            setLoadingEmployeeDetail(false);
        }
    };

    // Export task report
    const handleExport = async () => {
        try {
            const summaryText = `FEATHR PMS TEAM WORKLOAD REPORT (${managerName})
Period: ${period.replace('_', ' ').toUpperCase()} | Reports: ${reportsCount}
Totals: ${totalOpen} Open | ${totalOverdue} Overdue | ${onTimeRate}% On-time

EMPLOYEE BREAKDOWN:
${employees
                    .map(
                        (e) =>
                            `- ${e.fullName} (${e.initials}): ${e.openTasksCount} open, ${e.overdueTasksCount} overdue | Util: ${e.utilisationPercentage}% | Load: ${e.workloadPercentage}% | Capacity: ${e.remainingCapacityHours}h ${e.upcomingLeaveBadge ? `[${e.upcomingLeaveBadge}]` : ''}`
                    )
                    .join('\n')}
`;

            await Share.share({
                title: 'Team Workload & Monitoring Report',
                message: summaryText,
            });
        } catch {
            Alert.alert('Export Report', 'Report copied to clipboard.');
        }
    };

    const sortLabel =
        sortBy === 'overdue'
            ? 'Overdue'
            : sortBy === 'utilisation'
                ? 'Utilisation'
                : sortBy === 'load'
                    ? 'Load'
                    : 'Name';

    const selectedProjectName =
        projects.find((p) => p.id === selectedProjectId)?.name || 'All projects';

    const scopeLabel = scope === 'direct_reports' ? 'Direct reports' : 'All reports';

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchTeamMonitoring();
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* 1. TOP HEADER: Screen Title + Manager Info + Export Button */}
                <View style={styles.headerRow}>
                    <View style={styles.headerLeft}>
                        {navigation?.canGoBack() && (
                            <TouchableOpacity
                                style={styles.backButton}
                                onPress={() => navigation.goBack()}
                                activeOpacity={0.7}
                            >
                                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                    <Path d="M19 12H5M12 19l-7-7 7-7" />
                                </Svg>
                            </TouchableOpacity>
                        )}
                        <View>
                            <Text style={styles.headerTitle}>Team monitoring</Text>
                            <Text style={styles.headerSub}>
                                {managerName} · {reportsCount} reports
                            </Text>
                        </View>
                    </View>

                    {/* Export Action Button */}
                    <TouchableOpacity
                        style={styles.exportButton}
                        onPress={handleExport}
                        activeOpacity={0.8}
                    >
                        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <Path d="M7 10l5 5 5-5" />
                            <Path d="M12 15V3" />
                        </Svg>
                    </TouchableOpacity>
                </View>

                {/* 2. FILTER PILLS ROW: [Period ▼] [All projects ▼] [Scope ▼] */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPillsRow}>
                    {/* Period Pills */}
                    {(['this_week', 'next_7_days', 'this_month'] as const).map((p) => {
                        const label = p === 'this_week' ? 'This week' : p === 'next_7_days' ? 'Next 7 days' : 'This month';
                        const isActive = period === p;
                        return (
                            <TouchableOpacity
                                key={p}
                                style={[styles.filterPill, isActive && styles.filterPillActive]}
                                onPress={() => setPeriod(p)}
                                activeOpacity={0.7}
                            >
                                <Text style={[styles.filterPillText, isActive && styles.filterPillTextActive]}>{label}</Text>
                            </TouchableOpacity>
                        );
                    })}

                    {/* Scope Filter Pill */}
                    <TouchableOpacity
                        style={styles.filterDropdownPill}
                        onPress={() => setIsScopeModalVisible(true)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.filterDropdownText} numberOfLines={1}>{scopeLabel}</Text>
                        <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>

                    {/* Project Filter Pill */}
                    <TouchableOpacity
                        style={styles.filterDropdownPill}
                        onPress={() => setIsProjectModalVisible(true)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.filterDropdownText} numberOfLines={1}>{selectedProjectName}</Text>
                        <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>
                </ScrollView>

                {/* MODAL: PROJECT FILTER */}
                <Modal
                    visible={isProjectModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setIsProjectModalVisible(false)}
                >
                    <TouchableOpacity
                        style={styles.modalOverlay}
                        activeOpacity={1}
                        onPress={() => setIsProjectModalVisible(false)}
                    >
                        <View style={styles.pickerModalContent}>
                            <Text style={styles.modalHeading}>Select Project Filter</Text>
                            {projects.map((proj) => (
                                <TouchableOpacity
                                    key={proj.id}
                                    style={[styles.modalOptionRow, selectedProjectId === proj.id && styles.modalOptionActive]}
                                    onPress={() => {
                                        setSelectedProjectId(proj.id);
                                        setIsProjectModalVisible(false);
                                    }}
                                >
                                    <Text
                                        style={[
                                            styles.modalOptionText,
                                            selectedProjectId === proj.id && styles.modalOptionTextActive,
                                        ]}
                                    >
                                        {proj.name}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </TouchableOpacity>
                </Modal>


                {/* 3. 3-CARD ROW: Open, Overdue, On-time */}
                <View style={styles.metricsRow}>
                    {/* Card 1: Open */}
                    <View style={styles.metricCard}>
                        <Text style={styles.metricLabel}>Open</Text>
                        <Text style={styles.metricValue}>{totalOpen}</Text>
                    </View>

                    {/* Card 2: Overdue (Red) */}
                    <View style={styles.metricCard}>
                        <Text style={styles.metricLabel}>Overdue</Text>
                        <Text style={[styles.metricValue, { color: '#dc2626' }]}>{totalOverdue}</Text>
                    </View>

                    {/* Card 3: On-time */}
                    <View style={styles.metricCard}>
                        <Text style={styles.metricLabel}>On-time</Text>
                        <Text style={styles.metricValue}>{onTimeRate}%</Text>
                    </View>
                </View>

                {/* 4. SECTION HEADING: By employee + Sort dropdown */}
                <View style={styles.byEmployeeHeaderRow}>
                    <Text style={styles.byEmployeeHeading}>By employee</Text>
                    <TouchableOpacity
                        style={styles.sortButton}
                        onPress={() => setIsSortModalVisible(true)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.sortButtonText}>Sort: {sortLabel}</Text>
                        <Text style={styles.sortButtonArrow}>▼</Text>
                    </TouchableOpacity>
                </View>

                {/* 5. EMPLOYEE LIST CARDS */}
                <View style={styles.employeeCardList}>
                        {
                            employees.length === 0 ? (
                                <View style={styles.emptyCard}>
                                    <Text style={styles.emptyCardEmoji}>👥</Text>
                                    <Text style={styles.emptyCardTitle}>No team members found</Text>
                                    <Text style={styles.emptyCardSub}>
                                        No direct reports or assigned employee tasks match the selected filters.
                                    </Text>
                                </View>
                            ) : (
                            employees.map((emp) => {
                                const utilWidth = Math.min(100, Math.max(5, emp.utilisationPercentage));
                                const loadWidth = Math.min(100, Math.max(5, emp.workloadPercentage));

                                return (
                                    <TouchableOpacity
                                        key={emp.id}
                                        style={styles.employeeCard}
                                        onPress={() => handleEmployeePress(emp)}
                                        activeOpacity={0.75}
                                    >
                                        <View style={styles.employeeTopRow}>
                                            {/* Avatar initials */}
                                            <View style={styles.avatar}>
                                                <Text style={styles.avatarText}>{emp.initials}</Text>
                                            </View>

                                            {/* Name and open/overdue subtitle */}
                                            <View style={styles.employeeInfoCol}>
                                                <Text style={styles.employeeName}>{emp.fullName}</Text>
                                                <Text style={styles.taskStatusSub}>
                                                    {emp.openTasksCount} open ·{' '}
                                                    <Text
                                                        style={[
                                                            styles.overdueHighlight,
                                                            emp.overdueTasksCount > 0 && styles.overdueHighlightRed,
                                                        ]}
                                                    >
                                                        {emp.overdueTasksCount} overdue
                                                    </Text>
                                                </Text>
                                            </View>

                                            {/* Upcoming Leave Tag if present */}
                                            {emp.upcomingLeaveBadge ? (
                                                <View style={styles.leaveBadge}>
                                                    <Text style={styles.leaveBadgeText}>
                                                        {emp.upcomingLeaveBadge}
                                                    </Text>
                                                </View>
                                            ) : null}
                                        </View>

                                        {/* Progress Bars */}
                                        <View style={styles.barsContainer}>
                                            {/* Bar 1: Utilisation */}
                                            <View style={styles.barRow}>
                                                <Text style={styles.barLabel}>Util</Text>
                                                <View style={styles.barTrack}>
                                                    <View
                                                        style={[
                                                            styles.barFill,
                                                            {
                                                                width: `${utilWidth}%`,
                                                                backgroundColor: emp.isUtilRed ? '#b91c1c' : '#1d4ed8',
                                                            },
                                                        ]}
                                                    />
                                                </View>
                                                <Text
                                                    style={[
                                                        styles.barValueText,
                                                        emp.isUtilRed && styles.barValueTextRed,
                                                    ]}
                                                >
                                                    {emp.utilisationPercentage}%
                                                </Text>
                                            </View>

                                            {/* Bar 2: Load (Workload) */}
                                            <View style={styles.barRow}>
                                                <Text style={styles.barLabel}>Load</Text>
                                                <View style={styles.barTrack}>
                                                    <View
                                                        style={[
                                                            styles.barFill,
                                                            {
                                                                width: `${loadWidth}%`,
                                                                backgroundColor: emp.isLoadRed ? '#b91c1c' : '#1d4ed8',
                                                            },
                                                        ]}
                                                    />
                                                </View>
                                                <Text
                                                    style={[
                                                        styles.barValueText,
                                                        emp.isLoadRed && styles.barValueTextRed,
                                                    ]}
                                                >
                                                    {emp.workloadPercentage}%
                                                </Text>
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                );
                    }))}
                </View>

                <View style={{ height: 40 }} />
            </ScrollView>

            {/* MODAL: SORT OPTIONS */}
            <Modal
                visible={isSortModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsSortModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setIsSortModalVisible(false)}
                >
                    <View style={styles.pickerModalContent}>
                        <Text style={styles.modalHeading}>Sort Employees By</Text>
                        {[
                            { key: 'overdue', label: 'Overdue Tasks (Highest first)' },
                            { key: 'utilisation', label: 'Utilisation % (Highest first)' },
                            { key: 'load', label: 'Workload % (Highest first)' },
                            { key: 'name', label: 'Name (A to Z)' },
                        ].map((opt) => (
                            <TouchableOpacity
                                key={opt.key}
                                style={[styles.modalOptionRow, sortBy === opt.key && styles.modalOptionActive]}
                                onPress={() => {
                                    setSortBy(opt.key as any);
                                    setIsSortModalVisible(false);
                                }}
                            >
                                <Text
                                    style={[
                                        styles.modalOptionText,
                                        sortBy === opt.key && styles.modalOptionTextActive,
                                    ]}
                                >
                                    {opt.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* MODAL: PROJECT FILTER */}
            <Modal
                visible={isProjectModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsProjectModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setIsProjectModalVisible(!isProjectModalVisible)}
                >
                    <View style={styles.pickerModalContent}>
                        <Text style={styles.modalHeading}>Select Project Filter</Text>
                        {projects.map((proj) => (
                            <TouchableOpacity
                                key={proj.id}
                                style={[styles.modalOptionRow, selectedProjectId === proj.id && styles.modalOptionActive]}
                                onPress={() => {
                                    setSelectedProjectId(proj.id);
                                    // setIsProjectModalVisible(false);
                                }}
                            >
                                <Text
                                    style={[
                                        styles.modalOptionText,
                                        selectedProjectId === proj.id && styles.modalOptionTextActive,
                                    ]}
                                >
                                    {proj.name}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* MODAL: SCOPE FILTER */}
            <Modal
                visible={isScopeModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsScopeModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setIsScopeModalVisible(false)}
                >
                    <View style={styles.pickerModalContent}>
                        <Text style={styles.modalHeading}>Select Scope</Text>
                        {[
                            { key: 'direct_reports', label: 'Direct reports' },
                            { key: 'all_reports', label: 'All reports across organization' },
                        ].map((sc) => (
                            <TouchableOpacity
                                key={sc.key}
                                style={[styles.modalOptionRow, scope === sc.key && styles.modalOptionActive]}
                                onPress={() => {
                                    setScope(sc.key as any);
                                    setIsScopeModalVisible(false);
                                }}
                            >
                                <Text
                                    style={[
                                        styles.modalOptionText,
                                        scope === sc.key && styles.modalOptionTextActive,
                                    ]}
                                >
                                    {sc.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* MODAL: EMPLOYEE DRILL-DOWN INSPECTION (TASKS & TIME LOGS) */}
            <Modal
                visible={!!selectedEmployee}
                animationType="slide"
                transparent
                onRequestClose={() => setSelectedEmployee(null)}
            >
                <View style={styles.bottomSheetBackdrop}>
                    <View style={styles.bottomSheetCard}>
                        <View style={styles.sheetHeader}>
                            <View>
                                <Text style={styles.sheetTitle}>{selectedEmployee?.fullName}</Text>
                                <Text style={styles.sheetSub}>
                                    {selectedEmployee?.designation} · {selectedEmployee?.department}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.sheetCloseBtn}
                                onPress={() => setSelectedEmployee(null)}
                            >
                                <Text style={styles.sheetCloseText}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} style={{ marginTop: 10 }}>
                            {/* Stats Summary Tiles */}
                            <View style={styles.sheetMetricsRow}>
                                <View style={styles.sheetMetricTile}>
                                    <Text style={styles.sheetMetricLabel}>Available</Text>
                                    <Text style={styles.sheetMetricVal}>{selectedEmployee?.availableHours}h</Text>
                                </View>
                                <View style={styles.sheetMetricTile}>
                                    <Text style={styles.sheetMetricLabel}>Logged</Text>
                                    <Text style={styles.sheetMetricVal}>{selectedEmployee?.loggedHours}h</Text>
                                </View>
                                <View style={styles.sheetMetricTile}>
                                    <Text style={styles.sheetMetricLabel}>Capacity</Text>
                                    <Text
                                        style={[
                                            styles.sheetMetricVal,
                                            (selectedEmployee?.remainingCapacityHours || 0) < 0 && { color: '#dc2626' },
                                        ]}
                                    >
                                        {selectedEmployee?.remainingCapacityHours}h
                                    </Text>
                                </View>
                                {selectedEmployee?.noEstimateCount ? (
                                    <View style={styles.sheetMetricTile}>
                                        <Text style={styles.sheetMetricLabel}>No Est.</Text>
                                        <Text style={[styles.sheetMetricVal, { color: '#d97706' }]}>
                                            {selectedEmployee?.noEstimateCount}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>

                            {/* Section: Assigned Tasks */}
                            <Text style={styles.sheetSectionTitle}>ASSIGNED TASKS ({employeeTasks.length})</Text>
                            {loadingEmployeeDetail ? (
                                <ActivityIndicator color="#09090b" style={{ marginVertical: 20 }} />
                            ) : employeeTasks.length === 0 ? (
                                <Text style={styles.emptyNote}>No tasks assigned for this period.</Text>
                            ) : (
                                employeeTasks.map((t, idx) => (
                                    <View key={t.id || idx} style={styles.taskDetailRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.taskDetailTitle}>
                                                {t.taskCode ? `[${t.taskCode}] ` : ''}{t.title}
                                            </Text>
                                            <Text style={styles.taskDetailSub}>
                                                Due: {t.dueDate || 'Flexible'} · Est: {t.estimatedHours ? `${t.estimatedHours}h` : 'No estimate'} · Logged: {t.loggedHours || 0}h
                                            </Text>
                                        </View>
                                        <View
                                            style={[
                                                styles.taskStatusTag,
                                                t.status === 'In Progress' && { backgroundColor: '#dbeafe' },
                                                t.status === 'To Do' && { backgroundColor: '#f1f5f9' },
                                            ]}
                                        >
                                            <Text style={styles.taskStatusTagText}>{t.status}</Text>
                                        </View>
                                    </View>
                                ))
                            )}

                            {/* Section: Time Logs in Period */}
                            <Text style={[styles.sheetSectionTitle, { marginTop: 16 }]}>TIME LOGS IN PERIOD</Text>
                            {loadingEmployeeDetail ? null : employeeTimeLogs.length === 0 ? (
                                <Text style={styles.emptyNote}>No time logged in this period.</Text>
                            ) : (
                                employeeTimeLogs.map((log, idx) => (
                                    <View key={log.id || idx} style={styles.logDetailRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.logCategoryText}>
                                                {log.category === 'Task' && log.task ? log.task.title : log.category}
                                            </Text>
                                            <Text style={styles.logSubText}>
                                                {log.date} {log.notes ? `· ${log.notes}` : ''}
                                            </Text>
                                        </View>
                                        <Text style={styles.logHoursVal}>{log.hours}h</Text>
                                    </View>
                                ))
                            )}
                            <View style={{ height: 30 }} />
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 24,
    },

    // 1. Header
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    backButton: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 22,
        fontWeight: '800',
        color: '#09090b',
        letterSpacing: -0.5,
    },
    headerSub: {
        fontSize: 12,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 1,
    },
    exportButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // 2. Filter Pills
    filterPillsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 14,
    },
    filterPill: {
        paddingVertical: 7,
        paddingHorizontal: 14,
        borderRadius: 20,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    filterPillActive: {
        backgroundColor: '#0f172a',
        borderColor: '#0f172a',
    },
    filterPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
    },
    filterPillTextActive: {
        color: '#ffffff',
    },
    filterDropdownPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 20,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    filterDropdownText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
        maxWidth: 110,
    },
    dropdownArrow: {
        fontSize: 9,
        color: '#64748b',
    },

    // 3. 3-Card Metrics Row
    metricsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16,
    },
    metricCard: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    metricLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
        marginBottom: 4,
    },
    metricValue: {
        fontSize: 20,
        fontWeight: '800',
        color: '#09090b',
    },

    // 4. By Employee Header
    byEmployeeHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    byEmployeeHeading: {
        fontSize: 15,
        fontWeight: '700',
        color: '#09090b',
    },
    sortButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    sortButtonText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#2563eb',
    },
    sortButtonArrow: {
        fontSize: 9,
        color: '#2563eb',
    },

    // 5. Employee Cards
    employeeCardList: {
        gap: 10,
    },
    employeeCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 14,
    },
    employeeTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    avatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#e0f2fe',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    avatarText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#0284c7',
    },
    employeeInfoCol: {
        flex: 1,
    },
    employeeName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0f172a',
    },
    taskStatusSub: {
        fontSize: 11.5,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 1,
    },
    overdueHighlight: {
        fontWeight: '700',
    },
    overdueHighlightRed: {
        color: '#dc2626',
    },
    leaveBadge: {
        backgroundColor: '#fef3c7',
        paddingVertical: 3,
        paddingHorizontal: 8,
        borderRadius: 8,
    },
    leaveBadgeText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#b45309',
    },

    // Bars
    barsContainer: {
        gap: 6,
        paddingLeft: 46,
    },
    barRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    barLabel: {
        width: 34,
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
    },
    barTrack: {
        flex: 1,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#e2e8f0',
        overflow: 'hidden',
        marginRight: 10,
    },
    barFill: {
        height: '100%',
        borderRadius: 3,
    },
    barValueText: {
        width: 38,
        fontSize: 11,
        fontWeight: '700',
        color: '#0f172a',
        textAlign: 'right',
    },
    barValueTextRed: {
        color: '#dc2626',
    },

    // Modal styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    pickerModalContent: {
        width: '100%',
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        elevation: 5,
    },
    modalHeading: {
        fontSize: 15,
        fontWeight: '800',
        color: '#09090b',
        marginBottom: 12,
    },
    modalOptionRow: {
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    modalOptionActive: {
        backgroundColor: '#f1f5f9',
    },
    modalOptionText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#334155',
    },
    modalOptionTextActive: {
        color: '#0284c7',
        fontWeight: '700',
    },

    // Bottom sheet
    bottomSheetBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    bottomSheetCard: {
        backgroundColor: '#ffffff',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 20,
        paddingTop: 18,
        paddingBottom: Platform.OS === 'ios' ? 40 : 20,
        maxHeight: '85%',
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    sheetTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: '#09090b',
    },
    sheetSub: {
        fontSize: 12,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 2,
    },
    sheetCloseBtn: {
        padding: 6,
    },
    sheetCloseText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#64748b',
    },
    sheetMetricsRow: {
        flexDirection: 'row',
        gap: 8,
        marginVertical: 12,
    },
    sheetMetricTile: {
        flex: 1,
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        padding: 10,
        alignItems: 'center',
    },
    sheetMetricLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#64748b',
    },
    sheetMetricVal: {
        fontSize: 14,
        fontWeight: '800',
        color: '#09090b',
        marginTop: 2,
    },
    sheetSectionTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: '#64748b',
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    taskDetailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#f1f5f9',
    },
    taskDetailTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0f172a',
    },
    taskDetailSub: {
        fontSize: 10.5,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 2,
    },
    taskStatusTag: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
        marginLeft: 8,
    },
    taskStatusTagText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#334155',
    },
    logDetailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 7,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#f1f5f9',
    },
    logCategoryText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#1e293b',
    },
    logSubText: {
        fontSize: 10.5,
        color: '#64748b',
        marginTop: 1,
    },
    logHoursVal: {
        fontSize: 12,
        fontWeight: '800',
        color: '#0284c7',
        marginLeft: 8,
    },
    emptyNote: {
        fontSize: 12,
        fontStyle: 'italic',
        color: '#94a3b8',
        marginVertical: 6,
    },
    emptyCard: {
        backgroundColor: '#ffffff',
        borderRadius: 12,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginTop: 8,
    },
    emptyCardEmoji: {
        fontSize: 32,
        marginBottom: 8,
    },
    emptyCardTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0f172a',
        marginBottom: 6,
    },
    emptyCardSub: {
        fontSize: 12,
        color: '#64748b',
        textAlign: 'center',
        lineHeight: 18,
    },
});
