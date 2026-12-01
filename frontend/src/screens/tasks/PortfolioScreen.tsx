// frontend/src/screens/PortfolioScreen.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Modal,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import CreateProjectModal from '../../components/CreateProjectModal';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';

interface MilestoneItem {
    id: string;
    projectId: string;
    projectName: string;
    fullLabel: string;
    dateLabel: string;
    isMissed: boolean;
    status: string;
}

interface ProjectCardItem {
    id: string;
    name: string;
    code: string;
    department: string;
    pmName: string;
    status: string;
    health: string; // 'Green', 'Amber', 'Red'
    actualProgress: number;
    plannedProgress: number;
    nextMilestoneText: string;
    priority?: string;
    type?: string;
    clientName?: string | null;
    startDate?: string;
    targetEndDate?: string;
    budgetHours?: number;
    totalTasks?: number;
    completedTasks?: number;
    inProgressTasks?: number;
    totalLoggedHours?: number;
}

export default function PortfolioScreen({ navigation }: { navigation?: any }) {
    const [counts, setCounts] = useState({ green: 6, amber: 2, red: 1, total: 9 });
    const [milestones, setMilestones] = useState<MilestoneItem[]>([]);
    const [projects, setProjects] = useState<ProjectCardItem[]>([]);

    // Active filters
    const [selectedHealthFilter, setSelectedHealthFilter] = useState<string | null>(null);
    const [departmentFilter, setDepartmentFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('active');
    const [searchQuery, setSearchQuery] = useState('');

    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Modal
    const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);
    const [isDeptModalVisible, setIsDeptModalVisible] = useState(false);
    const [user, setUser] = useState<any>(null);

    useEffect(() => {
        AsyncStorage.getItem('user').then((raw) => {
            if (raw) {
                try {
                    setUser(JSON.parse(raw));
                } catch {
                    // ignore
                }
            }
        });
    }, []);

    const canCreateProject = useMemo(() => {
        return (
            isSuperAdmin(user) ||
            ['Project Manager', 'Super Admin', 'Management'].includes(user?.role) ||
            hasPermission(user, 'project.create')
        );
    }, [user]);

    const fetchPortfolio = useCallback(async () => {
        try {
            setLoading(true);
            const params: any = {
                department: departmentFilter !== 'all' ? departmentFilter : undefined,
                status: statusFilter !== 'all' ? statusFilter : undefined,
                // health: selectedHealthFilter || undefined,
            };

            const res = await apiClient.get('/projects/portfolio', { params });
            console.log('========== ALL PROJECTS FROM API ==========');
            console.log('Total Projects:', res.data.projects?.length);
            console.log('Projects:', JSON.stringify(res.data.projects, null, 2));
            console.log('============================================');
            if (res.data) {
                if (Array.isArray(res.data.milestones)) {
                    setMilestones(res.data.milestones);
                }

                if (Array.isArray(res.data.projects)) {
                    // const projectList = res.data.projects;



                    const projectList: ProjectCardItem[] = res.data.projects;
                    setProjects(projectList);
                    const calculatedCounts = projectList.reduce<{
                        green: number;
                        amber: number;
                        red: number;
                        total: number;
                    }>(
                        (acc, project) => {
                            const health = (project.health || '').toLowerCase();

                            if (health === 'green') acc.green++;
                            else if (health === 'amber') acc.amber++;
                            else if (health === 'red') acc.red++;

                            acc.total++;

                            return acc;
                        },
                        { green: 0, amber: 0, red: 0, total: 0 }
                    );


                    setCounts(calculatedCounts);

                    console.log('Calculated project health counts:', calculatedCounts);
                }
            }
        } catch {
            // Keep existing state
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [departmentFilter, statusFilter]);

    useEffect(() => {
        fetchPortfolio();
    }, [fetchPortfolio]);

    const handleHealthCardPress = (healthName: 'Green' | 'Amber' | 'Red') => {
        if (selectedHealthFilter === healthName) {
            setSelectedHealthFilter(null);
        } else {
            setSelectedHealthFilter(healthName);
        }
    };

    const filteredProjects = useMemo(() => {
        let list = projects;
        if (selectedHealthFilter) {
            list = list.filter((p) => p.health.toLowerCase() === selectedHealthFilter.toLowerCase());
        }
        if (searchQuery.trim().length > 0) {
            const q = searchQuery.trim().toLowerCase();
            list = list.filter((p) =>
                p.name.toLowerCase().includes(q) ||
                p.code.toLowerCase().includes(q) ||
                p.pmName.toLowerCase().includes(q) ||
                p.department.toLowerCase().includes(q) ||
                (p.clientName && p.clientName.toLowerCase().includes(q))
            );
        }
        return list;
    }, [projects, selectedHealthFilter, searchQuery]);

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
                            fetchPortfolio();
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* 1. TOP HEADER: Back + Title + New Project Button */}
                <View className="flex-row items-center justify-between mb-2.5">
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
                            <Text className="text-xl font-extrabold text-zinc-950 tracking-tight">Portfolio & Projects</Text>
                            <Text className="text-[11px] text-slate-500 font-medium mt-0.5">Ongoing Initiatives, Progress & Health</Text>
                        </View>
                    </View>

                    {canCreateProject && (
                        <TouchableOpacity
                            className="flex-row items-center gap-1.5 bg-zinc-950 py-1.5 px-3 rounded-full"
                            onPress={() => setIsCreateModalVisible(true)}
                            activeOpacity={0.8}
                        >
                            <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M12 5v14M5 12h14" />
                            </Svg>
                            <Text className="text-xs font-bold text-white">New Project</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* 2. REAL-TIME SEARCH BAR */}
                <View className="flex-row items-center bg-white border border-slate-200 rounded-xl px-3 py-2 mb-3 shadow-sm">
                    <Text className="text-sm mr-2">🔍</Text>
                    <TextInput
                        className="flex-1 text-xs text-zinc-950 p-0"
                        placeholder="Search ongoing projects by name, code, PM..."
                        placeholderTextColor="#94a3b8"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        clearButtonMode="while-editing"
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity
                            onPress={() => setSearchQuery('')}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <Text className="text-sm text-slate-400 px-1 font-bold">✕</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* 3. FILTER PILLS ROW: [All departments ▼] [Active / All status] [PM / Health Reset] */}
                {/* <ScrollView>
                    <View className="flex-row gap-2 mb-3.5">
                        <TouchableOpacity
                            className="flex-row items-center gap-1 bg-slate-900 py-1.5 px-3.5 rounded-full"
                            onPress={() => setIsDeptModalVisible(true)}
                            activeOpacity={0.8}
                        >
                            <Text className="text-xs font-semibold text-white">
                                {departmentFilter === 'all' ? 'All departments' : departmentFilter}
                            </Text>
                            <Text className="text-[9px] text-white">▼</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            className={`flex-row items-center gap-1 py-1.5 px-3 rounded-full border ${statusFilter === 'active' ? 'border-blue-600 bg-blue-50' : 'bg-white border-slate-200'}`}
                            onPress={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
                            activeOpacity={0.8}
                        >
                            <Text className={`text-xs ${statusFilter === 'active' ? 'text-blue-700 font-bold' : 'font-semibold text-slate-600'}`}>
                                {statusFilter === 'active' ? '● Ongoing (Active)' : 'All Statuses'}
                            </Text>
                        </TouchableOpacity>

                        {selectedHealthFilter && (
                            <TouchableOpacity
                                className="flex-row items-center gap-1 py-1.5 px-3 rounded-full border border-red-300 bg-red-50"
                                onPress={() => setSelectedHealthFilter(null)}
                                activeOpacity={0.8}
                            >
                                <Text className="text-xs font-bold text-red-600">✕ Clear {selectedHealthFilter}</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </ScrollView> */}

                {/* 4. HEALTH KPI SUMMARY CARDS */}
                <View className="flex-row gap-2 mb-3.5">
                    <TouchableOpacity
                        className={`flex-1 rounded-[14px] py-2.5 px-2.5 border border-t-4 border-t-green-600 shadow-sm ${selectedHealthFilter === 'Green' ? 'bg-[#09090b] border-[#09090b]' : 'bg-white border-slate-200'}`}
                        onPress={() => handleHealthCardPress('Green')}
                        activeOpacity={0.7}
                    >
                        <View className="flex-row items-center gap-1 mb-0.5">
                            <View className="w-1.5 h-1.5 rounded-full bg-green-600" />
                            <Text className={`text-[11px] font-semibold ${selectedHealthFilter === 'Green' ? 'text-zinc-200' : 'text-slate-500'}`}>Green</Text>
                        </View>
                        <Text className={`text-xl font-extrabold ${selectedHealthFilter === 'Green' ? 'text-white' : 'text-zinc-950'}`}>{counts.green}</Text>
                        <Text className={`text-[10px] font-medium mt-0.5 ${selectedHealthFilter === 'Green' ? 'text-zinc-400' : 'text-slate-400'}`}>On Track</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className={`flex-1 rounded-[14px] py-2.5 px-2.5 border border-t-4 border-t-amber-500 shadow-sm ${selectedHealthFilter === 'Amber' ? 'bg-[#09090b] border-[#09090b]' : 'bg-white border-slate-200'}`}
                        onPress={() => handleHealthCardPress('Amber')}
                        activeOpacity={0.7}
                    >
                        <View className="flex-row items-center gap-1 mb-0.5">
                            <View className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            <Text className={`text-[11px] font-semibold ${selectedHealthFilter === 'Amber' ? 'text-zinc-200' : 'text-slate-500'}`}>Amber</Text>
                        </View>
                        <Text className={`text-xl font-extrabold ${selectedHealthFilter === 'Amber' ? 'text-white' : 'text-zinc-950'}`}>{counts.amber}</Text>
                        <Text className={`text-[10px] font-medium mt-0.5 ${selectedHealthFilter === 'Amber' ? 'text-zinc-400' : 'text-slate-400'}`}>At Risk</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className={`flex-1 rounded-[14px] py-2.5 px-2.5 border border-t-4 border-t-red-600 shadow-sm ${selectedHealthFilter === 'Red' ? 'bg-[#09090b] border-[#09090b]' : 'bg-white border-slate-200'}`}
                        onPress={() => handleHealthCardPress('Red')}
                        activeOpacity={0.7}
                    >
                        <View className="flex-row items-center gap-1 mb-0.5">
                            <View className="w-1.5 h-1.5 rounded-full bg-red-600" />
                            <Text className={`text-[11px] font-semibold ${selectedHealthFilter === 'Red' ? 'text-zinc-200' : 'text-slate-500'}`}>Red</Text>
                        </View>
                        <Text className={`text-xl font-extrabold ${selectedHealthFilter === 'Red' ? 'text-white' : 'text-zinc-950'}`}>{counts.red}</Text>
                        <Text className={`text-[10px] font-medium mt-0.5 ${selectedHealthFilter === 'Red' ? 'text-zinc-400' : 'text-slate-400'}`}>Critical</Text>
                    </TouchableOpacity>
                </View>

                {/* 5. ONGOING PROJECTS LIST (HERO SECTION) */}
                <View className="bg-white rounded-2xl border border-slate-200 p-3.5 mb-3.5 shadow-sm">
                    <View className="flex-row items-center justify-between mb-3.5">
                        <View style={{ flex: 1, marginRight: 8, flexShrink: 1 }}>
                            <Text className="text-[15px] font-extrabold text-zinc-950" numberOfLines={1}>
                                Ongoing Projects ({filteredProjects.length})
                            </Text>
                            <Text className="text-[11px] text-slate-500 font-medium mt-0.5" numberOfLines={2}>
                                Tap any project to open detailed status & progress report
                            </Text>
                        </View>
                        <View className="flex-row items-center gap-1 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-[10px]">
                            <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <Text className="text-[10px] font-extrabold text-emerald-700 tracking-wider">LIVE</Text>
                        </View>
                    </View>

                    <View className="gap-3">
                        {filteredProjects.length === 0 ? (
                            <View className="bg-white rounded-xl p-6 items-center border border-slate-200 mt-2">
                                <Text className="text-[32px] mb-2">📋</Text>
                                <Text className="text-[15px] font-bold text-slate-900 mb-1.5">No Ongoing Projects Found</Text>
                                <Text className="text-xs text-slate-500 text-center leading-[18px]">
                                    No projects matched the selected filters. Pull down to refresh or clear filters.
                                </Text>
                            </View>
                        ) : (
                            filteredProjects.map((proj, pIdx) => {
                                const isRed = (proj.health || '').toLowerCase() === 'red';
                                const isAmber = (proj.health || '').toLowerCase() === 'amber';
                                const barColor = isRed ? '#dc2626' : isAmber ? '#d97706' : '#16a34a';
                                const healthBadgeBg = isRed ? '#fee2e2' : isAmber ? '#fef3c7' : '#dcfce7';
                                const healthBadgeText = isRed ? '#991b1b' : isAmber ? '#92400e' : '#166534';

                                return (
                                    <TouchableOpacity
                                        key={proj.id || pIdx}
                                        className="bg-white rounded-[14px] border border-slate-200 p-3 shadow-sm"
                                        onPress={() => {
                                            if (navigation) {
                                                navigation.navigate('ProjectDetail', {
                                                    projectId: proj.id,
                                                    projectName: proj.name,
                                                    projectCode: proj.code,
                                                    pmName: proj.pmName,
                                                });
                                            }
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        {/* Row 1: Code + Type + Health badge + Status badge */}
                                        <View className="flex-row items-center justify-between mb-2 flex-wrap gap-1.5">
                                            <View className="flex-row items-center gap-1.5">
                                                <View className="bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                                                    <Text className="text-[11px] font-extrabold text-slate-800 tracking-wider">{proj.code}</Text>
                                                </View>
                                                {proj.clientName ? (
                                                    <View className="bg-zinc-50 border border-zinc-200 px-2 py-0.5 rounded-md max-w-[140px]">
                                                        <Text className="text-[10px] font-semibold text-zinc-600" numberOfLines={1}>
                                                            {proj.clientName}
                                                        </Text>
                                                    </View>
                                                ) : (
                                                    <View className="bg-zinc-50 border border-zinc-200 px-2 py-0.5 rounded-md max-w-[140px]">
                                                        <Text className="text-[10px] font-semibold text-zinc-600">{proj.type || 'Internal'}</Text>
                                                    </View>
                                                )}
                                            </View>

                                            <View className="flex-row items-center gap-1.5">
                                                <View className="flex-row items-center gap-1 px-2 py-0.5 rounded-md" style={{ backgroundColor: healthBadgeBg }}>
                                                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: barColor }} />
                                                    <Text className="text-[10px] font-extrabold tracking-wider" style={{ color: healthBadgeText }}>
                                                        {proj.health.toUpperCase()}
                                                    </Text>
                                                </View>
                                                <View className="bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                                                    <Text className="text-[10px] font-bold text-blue-700">{proj.status}</Text>
                                                </View>
                                            </View>
                                        </View>

                                        {/* Row 2: Project Title */}
                                        <Text className="text-[15px] font-extrabold text-slate-900 mb-1">{proj.name}</Text>

                                        {/* Row 3: Department & PM metadata */}
                                        <View className="flex-col items-start mb-2.5 gap-1">
                                            <Text className="text-xs font-medium text-slate-500 w-full shrink">
                                                {proj.department}   ·    PM: {proj.pmName}
                                            </Text>
                                            {proj.targetEndDate && (
                                                <Text className="text-[11px] font-semibold text-slate-600 shrink">Due: {proj.targetEndDate}</Text>
                                            )}
                                        </View>

                                        {/* Row 4: Progress Report Box */}
                                        <View className="bg-slate-50 rounded-[10px] p-2.5 mb-2.5">
                                            <View className="flex-row items-center justify-between mb-1.5">
                                                <Text className="text-[10px] font-extrabold text-slate-600 tracking-wider">PROGRESS REPORT</Text>
                                                <Text className="text-[11px]">
                                                    <Text style={{ fontWeight: '800', color: barColor }}>
                                                        {proj.actualProgress}%
                                                    </Text>
                                                    <Text style={{ color: '#64748b' }}> actual  /  {proj.plannedProgress}% plan</Text>
                                                </Text>
                                            </View>

                                            {/* Progress Bar Track */}
                                            <View className="h-1.5 rounded-full bg-slate-200 overflow-hidden relative mb-2">
                                                <View
                                                    className="absolute left-0 top-0 bottom-0 bg-slate-300 rounded-full"
                                                    style={{ width: `${Math.min(100, Math.max(0, proj.plannedProgress))}%` }}
                                                />
                                                <View
                                                    className="h-full rounded-full"
                                                    style={{
                                                        width: `${Math.min(100, Math.max(0, proj.actualProgress))}%`,
                                                        backgroundColor: barColor,
                                                    }}
                                                />
                                            </View>

                                            {/* Pills below progress bar */}
                                            <View className="flex-row flex-wrap gap-1.5">
                                                {proj.totalTasks !== undefined && proj.totalTasks > 0 && (
                                                    <View className="bg-white border border-slate-200 px-1.5 py-0.5 rounded-md">
                                                        <Text className="text-[10px] font-semibold text-slate-700">
                                                            ✓ {proj.completedTasks || 0}/{proj.totalTasks} tasks
                                                        </Text>
                                                    </View>
                                                )}
                                                {proj.totalLoggedHours !== undefined && proj.totalLoggedHours > 0 && (
                                                    <View className="bg-white border border-slate-200 px-1.5 py-0.5 rounded-md">
                                                        <Text className="text-[10px] font-semibold text-slate-700">
                                                            ⏱ {proj.totalLoggedHours}h logged
                                                        </Text>
                                                    </View>
                                                )}
                                                <View className="border border-slate-200 px-1.5 py-0.5 rounded-md bg-slate-100">
                                                    <Text className="text-[10px] font-semibold text-slate-700" numberOfLines={1}>
                                                        {proj.targetEndDate ? ` Target: ${proj.targetEndDate}` : 'Ongoing'}
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>

                                        {/* Row 5: Action Link Footer */}
                                        <View className="flex-row items-center justify-between pt-2 border-t border-slate-100">
                                            <Text className="text-xs font-bold text-blue-600">
                                                View details, status & progress report
                                            </Text>
                                            <Text className="text-base font-extrabold text-blue-600">›</Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </View>
                </View>

                <View style={{ height: 40 }} />
            </ScrollView>

            {/* CREATE PROJECT MODAL (Table 11) */}
            <CreateProjectModal
                visible={isCreateModalVisible}
                onClose={() => setIsCreateModalVisible(false)}
                onProjectCreated={() => fetchPortfolio()}
                currentUser={user}
            />

            {/* DEPARTMENT FILTER MODAL */}
            <Modal
                visible={isDeptModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsDeptModalVisible(false)}
            >
                <TouchableOpacity
                    className="flex-1 bg-black/40 justify-center items-center p-6"
                    activeOpacity={1}
                    onPress={() => setIsDeptModalVisible(false)}
                >
                    <View className="w-full bg-white rounded-2xl p-4 shadow-lg">
                        <Text className="text-[15px] font-extrabold text-zinc-950 mb-3">Filter by Department</Text>
                        {['all', 'Engineering', 'Delivery', 'Operations', 'Finance'].map((d) => (
                            <TouchableOpacity
                                key={d}
                                className={`py-2.5 px-3 rounded-lg ${departmentFilter === d ? 'bg-slate-100' : ''}`}
                                onPress={() => {
                                    setDepartmentFilter(d);
                                    setIsDeptModalVisible(false);
                                }}
                            >
                                <Text
                                    className={`text-[13px] ${departmentFilter === d ? 'text-sky-600 font-bold' : 'font-semibold text-slate-700'}`}
                                >
                                    {d === 'all' ? 'All departments' : d}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>
        </SafeAreaView>
    );
}
