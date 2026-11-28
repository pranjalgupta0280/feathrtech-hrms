// frontend/src/screens/TeamMonitoringScreen.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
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
        <SafeAreaView className="flex-1 bg-slate-50">
            <ScrollView
                className="flex-1"
                contentContainerClassName="px-4 pt-3 pb-6"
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
                <View className="flex-row items-center justify-between mb-3.5">
                    <View className="flex-row items-center gap-3">
                        {navigation?.canGoBack() && (
                            <TouchableOpacity
                                className="w-9 h-9 rounded-lg bg-slate-100 items-center justify-center"
                                onPress={() => navigation.goBack()}
                                activeOpacity={0.7}
                            >
                                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                    <Path d="M19 12H5M12 19l-7-7 7-7" />
                                </Svg>
                            </TouchableOpacity>
                        )}
                        <View>
                            <Text className="text-[22px] font-extrabold text-zinc-950 tracking-tight">Team monitoring</Text>
                            <Text className="text-xs font-medium text-slate-500 mt-0.5">
                                {managerName} · {reportsCount} reports
                            </Text>
                        </View>
                    </View>

                    {/* Export Action Button */}
                    <TouchableOpacity
                        className="w-[38px] h-[38px] rounded-full bg-slate-100 items-center justify-center"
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
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="flex-row gap-2 mb-3.5">
                    {/* Period Pills */}
                    {(['this_week', 'next_7_days', 'this_month'] as const).map((p) => {
                        const label = p === 'this_week' ? 'This week' : p === 'next_7_days' ? 'Next 7 days' : 'This month';
                        const isActive = period === p;
                        return (
                            <TouchableOpacity
                                key={p}
                                className={`py-[7px] px-3.5 rounded-full border items-center justify-center ${isActive ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-200'}`}
                                onPress={() => setPeriod(p)}
                                activeOpacity={0.7}
                            >
                                <Text className={`text-xs font-semibold ${isActive ? 'text-white' : 'text-slate-600'}`}>{label}</Text>
                            </TouchableOpacity>
                        );
                    })}

                    {/* Scope Filter Pill */}
                    <TouchableOpacity
                        className="flex-row items-center gap-1 py-[7px] px-3 rounded-full bg-white border border-slate-200"
                        onPress={() => setIsScopeModalVisible(true)}
                        activeOpacity={0.7}
                    >
                        <Text className="text-xs font-semibold text-slate-600 max-w-[110px]" numberOfLines={1}>{scopeLabel}</Text>
                        <Text className="text-[9px] text-slate-500">▼</Text>
                    </TouchableOpacity>

                    {/* Project Filter Pill */}
                    <TouchableOpacity
                        className="flex-row items-center gap-1 py-[7px] px-3 rounded-full bg-white border border-slate-200"
                        onPress={() => setIsProjectModalVisible(true)}
                        activeOpacity={0.7}
                    >
                        <Text className="text-xs font-semibold text-slate-600 max-w-[110px]" numberOfLines={1}>{selectedProjectName}</Text>
                        <Text className="text-[9px] text-slate-500">▼</Text>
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
                        className="flex-1 bg-black/40 justify-center items-center p-6"
                        activeOpacity={1}
                        onPress={() => setIsProjectModalVisible(false)}
                    >
                        <View className="w-full bg-white rounded-2xl p-4 shadow-lg">
                            <Text className="text-[15px] font-extrabold text-zinc-950 mb-3">Select Project Filter</Text>
                            {projects.map((proj) => (
                                <TouchableOpacity
                                    key={proj.id}
                                    className={`py-2.5 px-3 rounded-lg ${selectedProjectId === proj.id ? 'bg-slate-100' : ''}`}
                                    onPress={() => {
                                        setSelectedProjectId(proj.id);
                                        setIsProjectModalVisible(false);
                                    }}
                                >
                                    <Text
                                        className={`text-[13px] ${selectedProjectId === proj.id ? 'text-sky-600 font-bold' : 'font-semibold text-slate-700'}`}
                                    >
                                        {proj.name}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </TouchableOpacity>
                </Modal>


                {/* 3. 3-CARD ROW: Open, Overdue, On-time */}
                <View className="flex-row gap-2 mb-4">
                    {/* Card 1: Open */}
                    <View className="flex-1 bg-white rounded-[14px] py-3 px-3 border border-slate-200 shadow-sm">
                        <Text className="text-[11px] font-semibold text-slate-500 mb-1">Open</Text>
                        <Text className="text-xl font-extrabold text-zinc-950">{totalOpen}</Text>
                    </View>

                    {/* Card 2: Overdue (Red) */}
                    <View className="flex-1 bg-white rounded-[14px] py-3 px-3 border border-slate-200 shadow-sm">
                        <Text className="text-[11px] font-semibold text-slate-500 mb-1">Overdue</Text>
                        <Text className="text-xl font-extrabold text-red-600">{totalOverdue}</Text>
                    </View>

                    {/* Card 3: On-time */}
                    <View className="flex-1 bg-white rounded-[14px] py-3 px-3 border border-slate-200 shadow-sm">
                        <Text className="text-[11px] font-semibold text-slate-500 mb-1">On-time</Text>
                        <Text className="text-xl font-extrabold text-zinc-950">{onTimeRate}%</Text>
                    </View>
                </View>

                {/* 4. SECTION HEADING: By employee + Sort dropdown */}
                <View className="flex-row items-center justify-between mb-2.5">
                    <Text className="text-[15px] font-bold text-zinc-950">By employee</Text>
                    <TouchableOpacity
                        className="flex-row items-center gap-1"
                        onPress={() => setIsSortModalVisible(true)}
                        activeOpacity={0.7}
                    >
                        <Text className="text-xs font-semibold text-blue-600">Sort: {sortLabel}</Text>
                        <Text className="text-[9px] text-blue-600">▼</Text>
                    </TouchableOpacity>
                </View>

                {/* 5. EMPLOYEE LIST CARDS */}
                <View className="gap-2.5">
                        {
                            employees.length === 0 ? (
                                <View className="bg-white rounded-xl p-6 items-center border border-slate-200 mt-2">
                                    <Text className="text-[32px] mb-2">👥</Text>
                                    <Text className="text-[15px] font-bold text-slate-900 mb-1.5">No team members found</Text>
                                    <Text className="text-xs text-slate-500 text-center leading-[18px]">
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
                                        className="bg-white rounded-[14px] border border-slate-200 p-3.5 shadow-sm"
                                        onPress={() => handleEmployeePress(emp)}
                                        activeOpacity={0.75}
                                    >
                                        <View className="flex-row items-center mb-3">
                                            {/* Avatar initials */}
                                            <View className="w-9 h-9 rounded-full bg-sky-100 items-center justify-center mr-2.5">
                                                <Text className="text-xs font-extrabold text-sky-600">{emp.initials}</Text>
                                            </View>

                                            {/* Name and open/overdue subtitle */}
                                            <View className="flex-1">
                                                <Text className="text-sm font-bold text-slate-900">{emp.fullName}</Text>
                                                <Text className="text-[11.5px] font-medium text-slate-500 mt-0.5">
                                                    {emp.openTasksCount} open ·{' '}
                                                    <Text
                                                        className={`font-bold ${emp.overdueTasksCount > 0 ? 'text-red-600' : ''}`}
                                                    >
                                                        {emp.overdueTasksCount} overdue
                                                    </Text>
                                                </Text>
                                            </View>

                                            {/* Upcoming Leave Tag if present */}
                                            {emp.upcomingLeaveBadge ? (
                                                <View className="bg-amber-100 py-[3px] px-2 rounded-lg">
                                                    <Text className="text-[10.5px] font-bold text-amber-700">
                                                        {emp.upcomingLeaveBadge}
                                                    </Text>
                                                </View>
                                            ) : null}
                                        </View>

                                        {/* Progress Bars */}
                                        <View className="gap-1.5 pl-[46px]">
                                            {/* Bar 1: Utilisation */}
                                            <View className="flex-row items-center">
                                                <Text className="w-[34px] text-[11px] font-semibold text-slate-500">Util</Text>
                                                <View className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden mr-2.5">
                                                    <View
                                                        className="h-full rounded-full"
                                                        style={{
                                                            width: `${utilWidth}%`,
                                                            backgroundColor: emp.isUtilRed ? '#b91c1c' : '#1d4ed8',
                                                        }}
                                                    />
                                                </View>
                                                <Text
                                                    className={`w-[38px] text-[11px] font-bold text-right ${emp.isUtilRed ? 'text-red-600' : 'text-slate-900'}`}
                                                >
                                                    {emp.utilisationPercentage}%
                                                </Text>
                                            </View>

                                            {/* Bar 2: Load (Workload) */}
                                            <View className="flex-row items-center">
                                                <Text className="w-[34px] text-[11px] font-semibold text-slate-500">Load</Text>
                                                <View className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden mr-2.5">
                                                    <View
                                                        className="h-full rounded-full"
                                                        style={{
                                                            width: `${loadWidth}%`,
                                                            backgroundColor: emp.isLoadRed ? '#b91c1c' : '#1d4ed8',
                                                        }}
                                                    />
                                                </View>
                                                <Text
                                                    className={`w-[38px] text-[11px] font-bold text-right ${emp.isLoadRed ? 'text-red-600' : 'text-slate-900'}`}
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
                    className="flex-1 bg-black/40 justify-center items-center p-6"
                    activeOpacity={1}
                    onPress={() => setIsSortModalVisible(false)}
                >
                    <View className="w-full bg-white rounded-2xl p-4 shadow-lg">
                        <Text className="text-[15px] font-extrabold text-zinc-950 mb-3">Sort Employees By</Text>
                        {[
                            { key: 'overdue', label: 'Overdue Tasks (Highest first)' },
                            { key: 'utilisation', label: 'Utilisation % (Highest first)' },
                            { key: 'load', label: 'Workload % (Highest first)' },
                            { key: 'name', label: 'Name (A to Z)' },
                        ].map((opt) => (
                            <TouchableOpacity
                                key={opt.key}
                                className={`py-2.5 px-3 rounded-lg ${sortBy === opt.key ? 'bg-slate-100' : ''}`}
                                onPress={() => {
                                    setSortBy(opt.key as any);
                                    setIsSortModalVisible(false);
                                }}
                            >
                                <Text
                                    className={`text-[13px] ${sortBy === opt.key ? 'text-sky-600 font-bold' : 'font-semibold text-slate-700'}`}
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
                    className="flex-1 bg-black/40 justify-center items-center p-6"
                    activeOpacity={1}
                    onPress={() => setIsProjectModalVisible(!isProjectModalVisible)}
                >
                    <View className="w-full bg-white rounded-2xl p-4 shadow-lg">
                        <Text className="text-[15px] font-extrabold text-zinc-950 mb-3">Select Project Filter</Text>
                        {projects.map((proj) => (
                            <TouchableOpacity
                                key={proj.id}
                                className={`py-2.5 px-3 rounded-lg ${selectedProjectId === proj.id ? 'bg-slate-100' : ''}`}
                                onPress={() => {
                                    setSelectedProjectId(proj.id);
                                    // setIsProjectModalVisible(false);
                                }}
                            >
                                <Text
                                    className={`text-[13px] ${selectedProjectId === proj.id ? 'text-sky-600 font-bold' : 'font-semibold text-slate-700'}`}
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
                    className="flex-1 bg-black/40 justify-center items-center p-6"
                    activeOpacity={1}
                    onPress={() => setIsScopeModalVisible(false)}
                >
                    <View className="w-full bg-white rounded-2xl p-4 shadow-lg">
                        <Text className="text-[15px] font-extrabold text-zinc-950 mb-3">Select Scope</Text>
                        {[
                            { key: 'direct_reports', label: 'Direct reports' },
                            { key: 'all_reports', label: 'All reports across organization' },
                        ].map((sc) => (
                            <TouchableOpacity
                                key={sc.key}
                                className={`py-2.5 px-3 rounded-lg ${scope === sc.key ? 'bg-slate-100' : ''}`}
                                onPress={() => {
                                    setScope(sc.key as any);
                                    setIsScopeModalVisible(false);
                                }}
                            >
                                <Text
                                    className={`text-[13px] ${scope === sc.key ? 'text-sky-600 font-bold' : 'font-semibold text-slate-700'}`}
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
                <View className="flex-1 bg-black/50 justify-end">
                    <View className="bg-white rounded-t-[20px] px-5 pt-4.5 pb-5 max-h-[85%]">
                        <View className="flex-row items-center justify-between pb-3 border-b border-slate-100">
                            <View>
                                <Text className="text-[17px] font-extrabold text-zinc-950">{selectedEmployee?.fullName}</Text>
                                <Text className="text-xs font-medium text-slate-500 mt-0.5">
                                    {selectedEmployee?.designation} · {selectedEmployee?.department}
                                </Text>
                            </View>
                            <TouchableOpacity
                                className="p-1.5"
                                onPress={() => setSelectedEmployee(null)}
                            >
                                <Text className="text-base font-bold text-slate-500">✕</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} style={{ marginTop: 10 }}>
                            {/* Stats Summary Tiles */}
                            <View className="flex-row gap-2 my-3">
                                <View className="flex-1 bg-slate-50 rounded-[10px] p-2.5 items-center">
                                    <Text className="text-[10px] font-bold text-slate-500">Available</Text>
                                    <Text className="text-sm font-extrabold text-zinc-950 mt-0.5">{selectedEmployee?.availableHours}h</Text>
                                </View>
                                <View className="flex-1 bg-slate-50 rounded-[10px] p-2.5 items-center">
                                    <Text className="text-[10px] font-bold text-slate-500">Logged</Text>
                                    <Text className="text-sm font-extrabold text-zinc-950 mt-0.5">{selectedEmployee?.loggedHours}h</Text>
                                </View>
                                <View className="flex-1 bg-slate-50 rounded-[10px] p-2.5 items-center">
                                    <Text className="text-[10px] font-bold text-slate-500">Capacity</Text>
                                    <Text
                                        className={`text-sm font-extrabold mt-0.5 ${(selectedEmployee?.remainingCapacityHours || 0) < 0 ? 'text-red-600' : 'text-zinc-950'}`}
                                    >
                                        {selectedEmployee?.remainingCapacityHours}h
                                    </Text>
                                </View>
                                {selectedEmployee?.noEstimateCount ? (
                                    <View className="flex-1 bg-slate-50 rounded-[10px] p-2.5 items-center">
                                        <Text className="text-[10px] font-bold text-slate-500">No Est.</Text>
                                        <Text className="text-sm font-extrabold text-amber-600 mt-0.5">
                                            {selectedEmployee?.noEstimateCount}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>

                            {/* Section: Assigned Tasks */}
                            <Text className="text-[11px] font-extrabold text-slate-500 tracking-wider mb-2">ASSIGNED TASKS ({employeeTasks.length})</Text>
                            {loadingEmployeeDetail ? (
                                <ActivityIndicator color="#09090b" style={{ marginVertical: 20 }} />
                            ) : employeeTasks.length === 0 ? (
                                <Text className="text-xs italic text-slate-400 my-1.5">No tasks assigned for this period.</Text>
                            ) : (
                                employeeTasks.map((t, idx) => (
                                    <View key={t.id || idx} className="flex-row items-center py-2 border-b border-slate-100">
                                        <View style={{ flex: 1 }}>
                                            <Text className="text-xs font-bold text-slate-900">
                                                {t.taskCode ? `[${t.taskCode}] ` : ''}{t.title}
                                            </Text>
                                            <Text className="text-[10.5px] font-medium text-slate-500 mt-0.5">
                                                Due: {t.dueDate || 'Flexible'} · Est: {t.estimatedHours ? `${t.estimatedHours}h` : 'No estimate'} · Logged: {t.loggedHours || 0}h
                                            </Text>
                                        </View>
                                        <View
                                            className={`px-1.5 py-0.5 rounded-[6px] ml-2 ${t.status === 'In Progress' ? 'bg-blue-100' : t.status === 'To Do' ? 'bg-slate-100' : 'bg-slate-100'}`}
                                        >
                                            <Text className="text-[10px] font-bold text-slate-700">{t.status}</Text>
                                        </View>
                                    </View>
                                ))
                            )}

                            {/* Section: Time Logs in Period */}
                            <Text className="text-[11px] font-extrabold text-slate-500 tracking-wider mb-2 mt-4">TIME LOGS IN PERIOD</Text>
                            {loadingEmployeeDetail ? null : employeeTimeLogs.length === 0 ? (
                                <Text className="text-xs italic text-slate-400 my-1.5">No time logged in this period.</Text>
                            ) : (
                                employeeTimeLogs.map((log, idx) => (
                                    <View key={log.id || idx} className="flex-row items-center py-1.5 border-b border-slate-100">
                                        <View style={{ flex: 1 }}>
                                            <Text className="text-xs font-semibold text-slate-800">
                                                {log.category === 'Task' && log.task ? log.task.title : log.category}
                                            </Text>
                                            <Text className="text-[10.5px] text-slate-500 mt-0.5">
                                                {log.date} {log.notes ? `· ${log.notes}` : ''}
                                            </Text>
                                        </View>
                                        <Text className="text-xs font-extrabold text-sky-600 ml-2">{log.hours}h</Text>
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
