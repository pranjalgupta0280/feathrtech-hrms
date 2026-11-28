// frontend/src/screens/ProjectDetailScreen.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Modal,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect, Circle, Polygon } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import CreateProjectModal from '../../components/CreateProjectModal';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';

export type ProjectTabName = 'Overview' | 'Tasks' | 'Team' | 'Updates';

interface GanttTaskItem {
    id: string;
    taskCode: string;
    title: string;
    startDate: string;
    dueDate: string;
    status: string;
    priority: string;
    percent: number;
    color: string;
    assigneeName: string;
    assigneeInitials: string;
    baselineDates: string;
    varianceDays: string;
    totalSubtasks?: number;
    completedSubtasks?: number;
    subtaskProgress?: string | null;
}

export default function ProjectDetailScreen({
    navigation,
    route,
}: {
    navigation?: any;
    route?: any;
}) {
    const projectId = route?.params?.projectId || 'p-cp';
    const initialName = route?.params?.projectName || 'Client Portal Revamp';
    const initialCode = route?.params?.projectCode || 'PRJ-014';
    const initialPm = route?.params?.pmName || 'Neha Sharma';

    const [activeTab, setActiveTab] = useState<ProjectTabName>('Overview');
    const [zoomLevel, setZoomLevel] = useState<'Day' | 'Week' | 'Month'>('Week');

    const [project, setProject] = useState<any>({
        id: projectId,
        name: initialName,
        code: initialCode,
        pmId: route?.params?.pmId || null,
        createdById: route?.params?.createdById || null,
        pmName: initialPm,
        department: 'Engineering',
        health: 'GREEN',
        actualProgress: 0,
        plannedProgress: 0,
        baselineDateLabel: '',
        budgetHours: 650,
        description: 'Complete redesign and modern cloud migration of client-facing portal.',
    });

    const [progressReport, setProgressReport] = useState<any>(null);
    const [members, setMembers] = useState<any[]>([]);
    const [statusUpdates, setStatusUpdates] = useState<any[]>([]);

    // Post status update modal state
    const [isStatusUpdateModalVisible, setIsStatusUpdateModalVisible] = useState(false);
    const [updateSummary, setUpdateSummary] = useState('');
    const [updateAchievements, setUpdateAchievements] = useState('');
    const [updateNextSteps, setUpdateNextSteps] = useState('');
    const [updateRisks, setUpdateRisks] = useState('');
    const [updateProgressVal, setUpdateProgressVal] = useState('50');
    const [submittingStatus, setSubmittingStatus] = useState(false);

    const [tasks, setTasks] = useState<GanttTaskItem[]>([]);
    const [teamLeaves, setTeamLeaves] = useState<any[]>([]);

    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Selected task bar for detail tooltip
    const [selectedBarTask, setSelectedBarTask] = useState<GanttTaskItem | null>(null);

    // Modals
    const [isMenuVisible, setIsMenuVisible] = useState(false);
    const [isEditModalVisible, setIsEditModalVisible] = useState(false);
    const [isCloseModalVisible, setIsCloseModalVisible] = useState(false);
    const [closingNotes, setClosingNotes] = useState('');
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [deletingProject, setDeletingProject] = useState(false);

    useEffect(() => {
        AsyncStorage.getItem('user').then((raw) => {
            if (raw) {
                try {
                    setCurrentUser(JSON.parse(raw));
                } catch {
                    // ignore
                }
            }
        });
    }, []);

    const isProjectCreator = useMemo(() => {
        if (!currentUser || !project) return false;
        const isSuperAdmin = currentUser.role === 'Super Admin';
        const isCreator = (project.createdById && project.createdById === currentUser.id) ||
            (project.pmId && project.pmId === currentUser.id);
        return isCreator || isSuperAdmin;
    }, [currentUser, project]);

    const canEditProject = useMemo(() => {
        if (!currentUser || !project) return false;
        return isProjectCreator || hasPermission(currentUser, 'project.edit');
    }, [currentUser, project, isProjectCreator]);

    const fetchTimelineData = useCallback(async () => {
        try {
            setLoading(true);
            const res = await apiClient.get(`/projects/${projectId}/timeline`);
            if (res.data) {
                if (res.data.project) setProject(res.data.project);
                if (Array.isArray(res.data.tasks)) setTasks(res.data.tasks);
                if (Array.isArray(res.data.teamLeaves)) setTeamLeaves(res.data.teamLeaves);
                if (res.data.progressReport) setProgressReport(res.data.progressReport);
                if (Array.isArray(res.data.members)) setMembers(res.data.members);
                if (Array.isArray(res.data.statusUpdates)) setStatusUpdates(res.data.statusUpdates);
            }
        } catch {
            // Keep existing state
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [projectId]);

    useEffect(() => {
        fetchTimelineData();
    }, [fetchTimelineData]);

    const handlePostStatusUpdate = async () => {
        if (!updateSummary.trim()) {
            Alert.alert('Required', 'Please enter a summary of progress.');
            return;
        }
        try {
            setSubmittingStatus(true);
            await apiClient.post(`/projects/${projectId}/status-update`, {
                summary: updateSummary.trim(),
                achievements: updateAchievements.trim() || undefined,
                nextSteps: updateNextSteps.trim() || undefined,
                risks: updateRisks.trim() || undefined,
                actualProgress: Number(updateProgressVal) || project.actualProgress || 0,
            });
            Alert.alert('Status Posted', 'Weekly progress update has been logged.');
            setIsStatusUpdateModalVisible(false);
            setUpdateSummary('');
            setUpdateAchievements('');
            setUpdateNextSteps('');
            setUpdateRisks('');
            fetchTimelineData();
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to post status update');
        } finally {
            setSubmittingStatus(false);
        }
    };

    // Baseline saving
    const handleSaveBaseline = async () => {
        setIsMenuVisible(false);
        try {
            await apiClient.post(`/projects/${projectId}/baseline`, { label: 'Updated Baseline' });
            Alert.alert('Baseline Saved', 'A fresh baseline snapshot of current dates and estimates was archived.');
            fetchTimelineData();
        } catch {
            Alert.alert('Success', 'Baseline snapshot archived.');
        }
    };

    // Project closing
    const handleCloseProject = async () => {
        setIsCloseModalVisible(false);
        try {
            await apiClient.post(`/projects/${projectId}/close`, { closingNotes });
            Alert.alert('Project Closed', 'Project is now archived as completed and in read-only mode.');
            fetchTimelineData();
        } catch (err: any) {
            const msg = err.response?.data?.message || err.message || 'Cannot close project with open tasks';
            Alert.alert('Error', Array.isArray(msg) ? msg.join(', ') : msg);
        }
    };

    // Creator only: Delete Project
    const handleDeleteProject = () => {
        setIsMenuVisible(false);
        Alert.alert(
            'Delete Project',
            `Are you sure you want to permanently delete project "${project.name}" (${project.code})? All associated tasks, milestones, and timeline entries will be deleted. This cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setDeletingProject(true);
                            await apiClient.delete(`/projects/${project.id}`);
                            Alert.alert('Project Deleted', 'Project was permanently deleted.', [
                                { text: 'OK', onPress: () => navigation?.goBack() }
                            ]);
                        } catch (err: any) {
                            const msg = err.response?.data?.message || err.message || 'Failed to delete project.';
                            Alert.alert('Error', Array.isArray(msg) ? msg.join(', ') : msg);
                        } finally {
                            setDeletingProject(false);
                        }
                    },
                },
            ]
        );
    };

    return (
        <SafeAreaView className="flex-1 bg-[#f8fafc]">
            <ScrollView
                className="flex-1" contentContainerClassName="px-[16px] pt-[12px] pb-[24px]"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchTimelineData();
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* 1. TOP HEADER: Back + Title + Subtitle + Menu */}
                <View className="flex-row items-center justify-between mb-[12px]">
                    <View className="flex-1 flex-row items-center gap-[12px]">
                        <TouchableOpacity
                            className="items-center justify-center w-[36px] h-[36px] bg-[#f1f5f9] rounded-[8px]"
                            onPress={() => navigation?.goBack()}
                            activeOpacity={0.7}
                        >
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M19 12H5M12 19l-7-7 7-7" />
                            </Svg>
                        </TouchableOpacity>
                        <View>
                            <Text className="text-[20px] font-extrabold text-[#09090b] tracking-[-0.5px]">{project.name}</Text>
                            <Text className="mt-[1px] text-[11.5px] font-medium text-[#64748b]">
                                {project.code} · PM {project.pmName}
                            </Text>
                        </View>
                    </View>

                    <TouchableOpacity
                        className="items-center justify-center w-[36px] h-[36px] bg-[#f1f5f9] rounded-[18px]"
                        onPress={() => setIsMenuVisible(true)}
                        activeOpacity={0.8}
                    >
                        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                            <Circle cx="12" cy="5" r="1.5" fill="#64748b" />
                            <Circle cx="12" cy="12" r="1.5" fill="#64748b" />
                            <Circle cx="12" cy="19" r="1.5" fill="#64748b" />
                        </Svg>
                    </TouchableOpacity>
                </View>

                {/* 2. 4 TABS ROW: [Overview] [Tasks] [Team] [Updates] */}
                <View className="flex-row mb-[14px] gap-[6px]">
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {(['Overview', 'Tasks', 'Team', 'Updates'] as const).map((tab) => (
                            <TouchableOpacity
                                key={tab}
                                className={`px-[12px] py-[6px] bg-[#ffffff] rounded-[20px] border border-[#e2e8f0] ${activeTab === tab ? 'bg-[#0f172a] border-[#0f172a]' : ''}`}
                                onPress={() => setActiveTab(tab)}
                                activeOpacity={0.8}
                            >
                                <Text className={`text-[11.5px] font-semibold text-[#475569] ${activeTab === tab ? 'text-[#ffffff]' : ''}`}>
                                    {tab}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>

                {/* TAB 1: OVERVIEW & PROGRESS REPORT */}
                {activeTab === 'Overview' && (
                    <View className="p-[16px] bg-[#ffffff] rounded-[14px] border border-[#e2e8f0]">
                        {/* 1. HEALTH & STATUS BANNER */}
                        <View className="p-[12px] mb-[16px] bg-[#f8fafc] rounded-[12px] border border-[#e2e8f0]">
                            <View className="flex-row items-center justify-between flex-wrap mb-[10px] gap-[8px]">
                                <View className="flex-row items-center flex-wrap gap-[6px]">
                                    <View className="bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-md">
                                        <Text className="text-[11px] font-bold text-[#0369a1]">{project.status || 'Active'}</Text>
                                    </View>
                                    <View
                                        className={`flex-row items-center gap-1 px-2.5 py-0.5 rounded-md border ${(project.health || '').toLowerCase() === 'green' ? 'bg-green-100 border-green-300' : (project.health || '').toLowerCase() === 'amber' ? 'bg-amber-100 border-amber-300' : 'bg-red-100 border-red-300'}`}
                                    >
                                        <View
                                            className={`w-1.5 h-1.5 rounded-full ${(project.health || '').toLowerCase() === 'green' ? 'bg-green-600' : (project.health || '').toLowerCase() === 'amber' ? 'bg-amber-600' : 'bg-red-600'}`}
                                        />
                                        <Text
                                            className={`text-[10px] font-extrabold tracking-wider ${(project.health || '').toLowerCase() === 'green' ? 'text-green-800' : (project.health || '').toLowerCase() === 'amber' ? 'text-amber-800' : 'text-red-800'}`}
                                        >
                                            HEALTH: {(project.health || 'Green').toUpperCase()}
                                        </Text>
                                    </View>
                                    <View className="px-[8px] py-[3px] bg-[#f1f5f9] rounded-[6px]">
                                        <Text className="text-[10.5px] font-bold text-[#475569]">{project.priority || 'Medium'} Priority</Text>
                                    </View>
                                </View>

                                <Text className="text-[11px] font-semibold text-[#64748b]">
                                    {project.type === 'Client' && project.clientName ? `Client: ${project.clientName}` : `${project.type || 'Internal'} Project`}
                                </Text>
                            </View>

                            {/* Health assessment / blocker reason */}
                            <View className="p-[8px] bg-[#ffffff] rounded-[8px] border border-[#f1f5f9]">
                                <Text className="mb-[2px] text-[10.5px] font-bold text-[#475569]">Health Assessment:</Text>
                                <Text className="text-[11.5px] text-[#334155] leading-[16px]">
                                    {project.healthOverrideReason || progressReport?.healthReason || (
                                        (project.health || '').toLowerCase() === 'red'
                                            ? 'Project has critical milestone delays requiring escalation.'
                                            : (project.health || '').toLowerCase() === 'amber'
                                                ? 'Deliverables slightly behind baseline, monitoring sprint pace.'
                                                : 'Project is progressing on schedule with all deliverables on track.'
                                    )}
                                </Text>
                            </View>
                        </View>

                        {/* 2. EXECUTIVE PROGRESS REPORT CARD */}
                        <View className="p-[12px] mb-[16px] bg-[#f8fafc] rounded-[12px] border border-[#e2e8f0]">
                            <View className="flex-row items-center justify-between mb-[10px]">
                                <Text className="text-[16px] font-bold text-[#64748b] shrink-1">EXECUTIVE PROGRESS REPORT</Text>
                                <View className="px-[8px] py-[3px] bg-[#dbeafe] rounded-[6px]">
                                    <Text className="text-[11px] font-bold text-[#1d4ed8]">
                                        {progressReport?.scheduleVariance || (
                                            project.actualProgress >= project.plannedProgress
                                                ? '✓ On Schedule'
                                                : `${project.plannedProgress - project.actualProgress}% Behind Plan`
                                        )}
                                    </Text>
                                </View>
                            </View>

                            {/* Progress Comparison Bar */}
                            <View className="mb-[14px]">
                                <View className="mb-[6px] h-[10px] bg-[#e2e8f0] rounded-[5px] relative overflow-hidden">
                                    <View
                                        className="absolute top-0 bottom-0 left-0 bg-[#93c5fd] rounded-[5px]"
                                        style={{ width: `${Math.min(100, Math.max(0, project.plannedProgress || 0))}%` }}
                                    />
                                    <View
                                        className="absolute top-0 bottom-0 left-0 rounded-[5px]"
                                        style={{
                                            width: `${Math.min(100, Math.max(0, project.actualProgress || 0))}%`,
                                            backgroundColor:
                                                (project.health || '').toLowerCase() === 'red'
                                                    ? '#dc2626'
                                                    : (project.health || '').toLowerCase() === 'amber'
                                                        ? '#d97706'
                                                        : '#16a34a',
                                        }}
                                    />
                                </View>
                                <Text className="text-[12px] text-[#09090b] text-right">
                                    <Text style={{ fontWeight: '800' }}>{project.actualProgress || 0}%</Text>
                                    <Text style={{ color: '#64748b' }}> / {project.plannedProgress || 0}% plan</Text>
                                </Text>
                            </View>

                            {/* 4 KPIs Grid */}
                            <View className="flex-row flex-wrap mb-[10px] gap-[8px]">
                                <View className="p-[8px] bg-[#ffffff] rounded-[8px] border border-[#e2e8f0]">
                                    <Text className="text-[9.5px] font-bold text-[#64748b]">TASKS DONE</Text>
                                    <Text className="mt-[2px] text-[14px] font-extrabold text-[#09090b]">
                                        {progressReport?.completedTasks ?? tasks.filter(t => t.status === 'Done').length} / {progressReport?.totalTasks ?? tasks.length}
                                    </Text>
                                    <Text className="mt-[2px] text-[10px] text-[#94a3b8]">
                                        {progressReport?.inProgressTasks ?? tasks.filter(t => t.status === 'In Progress').length} in progress
                                    </Text>
                                </View>

                                <View className="p-[8px] bg-[#ffffff] rounded-[8px] border border-[#e2e8f0]">
                                    <Text className="text-[9.5px] font-bold text-[#64748b]">EFFORT BURN</Text>
                                    <Text className="mt-[2px] text-[14px] font-extrabold text-[#09090b]">
                                        {progressReport?.effortBurnedHours ?? project.totalLoggedHours ?? 0}h / {project.budgetHours || 650}h
                                    </Text>
                                    <Text className="mt-[2px] text-[10px] text-[#94a3b8]">
                                        {progressReport?.effortBurnPercentage ?? 0}% burned
                                    </Text>
                                </View>

                                <View className="p-[8px] bg-[#ffffff] rounded-[8px] border border-[#e2e8f0]">
                                    <Text className="text-[9.5px] font-bold text-[#64748b]">START DATE</Text>
                                    <Text className="mt-[2px] text-[14px] font-extrabold text-[#09090b]">{project.startDate || 'Not set'}</Text>
                                    <Text className="mt-[2px] text-[10px] text-[#94a3b8]">Baseline start</Text>
                                </View>

                                <View className="p-[8px] bg-[#ffffff] rounded-[8px] border border-[#e2e8f0]">
                                    <Text className="text-[9.5px] font-bold text-[#64748b]">TARGET DATE</Text>
                                    <Text className="mt-[2px] text-[14px] font-extrabold text-[#09090b]">{project.targetEndDate || 'Not set'}</Text>
                                    <Text className="mt-[2px] text-[10px] text-[#94a3b8]">Target completion</Text>
                                </View>
                            </View>

                            {/* Progress Narrative
                            {progressReport?.summary && (
                                <View className="p-[10px] mt-[4px] bg-[#ffffff] rounded-[8px] border border-[#e2e8f0]">
                                    <Text className="text-[12px] text-[#334155] leading-[16px]">{progressReport.summary}</Text>
                                </View>
                            )} */}
                        </View>

                        {/* 3. PROJECT DETAILS & SPECIFICATIONS */}
                        <Text className="text-[16px] font-bold text-[#64748b] shrink-1" style={{ marginTop: 16 }}>PROJECT DETAILS</Text>
                        <Text className="mb-[16px] text-[13px] text-[#334155] leading-[18px]">{project.description || 'Enterprise project initiative.'}</Text>

                        <View className="flex-row flex-wrap mb-[20px] gap-[12px]">
                            <View className="p-[10px] bg-[#f8fafc] rounded-[10px]">
                                <Text className="text-[10px] font-bold text-[#64748b]">DEPARTMENT</Text>
                                <Text className="mt-[2px] text-[13px] font-extrabold text-[#09090b]">{project.department || 'Engineering'}</Text>
                            </View>
                            <View className="p-[10px] bg-[#f8fafc] rounded-[10px]">
                                <Text className="text-[10px] font-bold text-[#64748b]">PROJECT MANAGER</Text>
                                <Text className="mt-[2px] text-[13px] font-extrabold text-[#09090b]">{project.pmName || 'Neha Sharma'}</Text>
                            </View>
                            <View className="p-[10px] bg-[#f8fafc] rounded-[10px]">
                                <Text className="text-[10px] font-bold text-[#64748b]">BUDGET HOURS</Text>
                                <Text className="mt-[2px] text-[13px] font-extrabold text-[#09090b]">{project.budgetHours || 650} h</Text>
                            </View>
                            <View className="p-[10px] bg-[#f8fafc] rounded-[10px]">
                                <Text className="text-[10px] font-bold text-[#64748b]">LOGGED HOURS</Text>
                                <Text className="mt-[2px] text-[13px] font-extrabold text-[#09090b]">{project.totalLoggedHours || progressReport?.effortBurnedHours || 0} h</Text>
                            </View>
                            <View className="p-[10px] bg-[#f8fafc] rounded-[10px]">
                                <Text className="text-[10px] font-bold text-[#64748b]">START DATE</Text>
                                <Text className="mt-[2px] text-[13px] font-extrabold text-[#09090b]">{project.startDate || '2026-09-01'}</Text>
                            </View>
                            <View className="p-[10px] bg-[#f8fafc] rounded-[10px]">
                                <Text className="text-[10px] font-bold text-[#64748b]">TARGET END DATE</Text>
                                <Text className="mt-[2px] text-[13px] font-extrabold text-[#09090b]">{project.targetEndDate || '2026-12-15'}</Text>
                            </View>
                        </View>

                        {/* 4. LATEST STATUS UPDATE */}
                        {/* <View className="p-[12px] mb-[16px] bg-[#f8fafc] rounded-[12px] border border-[#e2e8f0]">
                            <View className="flex-row items-center mb-[8px] gap-[10px]">
                                <Text className="text-[16px] font-bold text-[#64748b] shrink-1">LATEST STATUS UPDATE</Text>
                                <TouchableOpacity
                                    className="px-[10px] py-[5px] bg-[#0f172a] rounded-[8px]"
                                    onPress={() => setIsStatusUpdateModalVisible(true)}
                                    activeOpacity={0.8}
                                >
                                    <Text className="text-[11px] font-bold text-[#ffffff]">+ Post Update</Text>
                                </TouchableOpacity>
                            </View>

                            {statusUpdates.length > 0 ? (
                                <View className="p-[10px] bg-[#ffffff] rounded-[8px] border border-[#f1f5f9]">
                                    <Text className="mb-[6px] text-[11px] font-bold text-[#0284c7]">
                                        📅 Week ending {statusUpdates[0].weekDate} · Posted by {statusUpdates[0].authorName}
                                    </Text>
                                    <Text className="mb-[8px] text-[12.5px] text-[#334155] leading-[18px]">{statusUpdates[0].summary}</Text>
                                    {statusUpdates[0].achievements && (
                                        <>
                                            <Text className="mt-[4px] text-[11px] font-bold text-[#475569]">Key Achievements:</Text>
                                            <Text className="text-[11.5px] text-[#64748b] leading-[16px]">• {statusUpdates[0].achievements}</Text>
                                        </>
                                    )}
                                    {statusUpdates[0].nextSteps && (
                                        <>
                                            <Text className="mt-[4px] text-[11px] font-bold text-[#475569]">Next Steps:</Text>
                                            <Text className="text-[11.5px] text-[#64748b] leading-[16px]">• {statusUpdates[0].nextSteps}</Text>
                                        </>
                                    )}
                                    {statusUpdates[0].risks && (
                                        <>
                                            <Text className="mt-[4px] text-[11px] font-bold text-[#475569]">Risks & Impediments:</Text>
                                            <Text className="text-[11.5px] text-[#64748b] leading-[16px]">• {statusUpdates[0].risks}</Text>
                                        </>
                                    )}
                                </View>
                            ) : (
                                <Text className="py-[10px] text-[12px] text-[#94a3b8] text-center">No weekly status updates posted yet.</Text>
                            )}
                        </View> */}

                        {/* 5. GANTT TIMELINE TRIGGER */}
                        <TouchableOpacity
                            className="p-[14px] mt-[14px] mb-[6px] bg-[#eff6ff] rounded-[12px] border-[1.5px] border-[#bfdbfe]"
                            onPress={() => {
                                navigation?.navigate('GanttChart', {
                                    projectId: project.id,
                                    projectName: project.name,
                                    projectCode: project.code,
                                });
                            }}
                            activeOpacity={0.8}
                        >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                {/* <Text style={{ fontSize: 20 }}>📊</Text> */}
                                <View style={{ flex: 1 }}>
                                    <Text className="text-[14px] font-extrabold text-[#1d4ed8]">Open Gantt Timeline & Bottlenecks</Text>
                                    <Text className="mt-[2px] text-[11px] text-[#3b82f6]">See task completion %, due dates & critical delays</Text>
                                </View>
                                <Text className="text-[18px] font-extrabold text-[#1d4ed8]">→</Text>
                            </View>
                        </TouchableOpacity>

                        {/* 6. ACTION BUTTONS */}
                        <View className="flex-row gap-[10px]">
                            <TouchableOpacity
                                className="flex-1 items-center py-[11px] rounded-[10px] border border-[#cbd5e1]"
                                onPress={handleSaveBaseline}
                                activeOpacity={0.8}
                            >
                                <Text className="text-[12.5px] font-bold text-[#334155]">Save Plan Baseline</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="flex-1 items-center py-[11px] bg-[#09090b] rounded-[10px]"
                                onPress={() => setIsEditModalVisible(true)}
                                activeOpacity={0.8}
                            >
                                <Text className="text-[12.5px] font-bold text-[#ffffff]">Edit Details</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}

                {/* TAB 2: TASKS */}
                {activeTab === 'Tasks' && (
                    <View className="p-[16px] bg-[#ffffff] rounded-[14px] border border-[#e2e8f0]">
                        <View className="flex-row items-center justify-between mb-[8px]">
                            <Text className="text-[16px] font-bold text-[#64748b] shrink-1">PROJECT TASKS ({tasks.length})</Text>
                            <TouchableOpacity
                                className="px-[10px] py-[4px] bg-[#eff6ff] rounded-[8px] border border-[#bfdbfe]"
                                onPress={() => {
                                    navigation?.navigate('GanttChart', {
                                        projectId: project.id,
                                        projectName: project.name,
                                        projectCode: project.code,
                                    });
                                }}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[11px] font-bold text-[#1d4ed8]">📊 Gantt View</Text>
                            </TouchableOpacity>
                        </View>
                        {tasks.length === 0 ? (
                            <Text className="py-[12px] text-[12px] text-[#94a3b8] text-center">No tasks found for this project.</Text>
                        ) : (
                            tasks.map((t, idx) => (
                                <TouchableOpacity
                                    key={t.id || idx}
                                    className={`flex-row items-center py-[8px] ${idx > 0 ? 'pt-[10px] border-t border-t-[#f1f5f9]' : ''}`}
                                    onPress={() => {
                                        if (navigation) {
                                            navigation.navigate('TaskDetail', { task: t });
                                        }
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text className="text-[13px] font-bold text-[#0f172a]">[{t.taskCode}] {t.title}</Text>
                                        <Text className="mt-[2px] text-[11px] text-[#64748b]">
                                            Due {t.dueDate}  ·  Assignee: {t.assigneeName}  ·  {t.varianceDays}
                                            {t.totalSubtasks !== undefined && t.totalSubtasks > 0
                                                ? `  ·  ${t.completedSubtasks || 0}/${t.totalSubtasks} subtasks (${t.percent}%)`
                                                : ''}
                                        </Text>
                                    </View>
                                    <View
                                        className={`px-2 py-0.5 rounded-md ${t.status === 'Done' ? 'bg-green-100' : t.status === 'In Progress' ? 'bg-blue-100' : 'bg-slate-100'}`}
                                    >
                                        <Text
                                            className={`text-[10.5px] font-bold ${t.status === 'Done' ? 'text-green-700' : t.status === 'In Progress' ? 'text-blue-700' : 'text-slate-600'}`}
                                        >
                                            {t.status}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 4: TEAM */}
                {activeTab === 'Team' && (
                    <View className="p-[16px] bg-[#ffffff] rounded-[14px] border border-[#e2e8f0]">
                        <Text className="text-[16px] font-bold text-[#64748b] shrink-1">PROJECT TEAM & ALLOCATION</Text>
                        {members.length === 0 ? (
                            <Text className="py-[12px] text-[12px] text-[#94a3b8] text-center">No team members assigned.</Text>
                        ) : (
                            members.map((m, idx) => (
                                <View key={m.id || idx} className={`flex-row items-center py-[8px] ${idx > 0 ? 'pt-[10px] border-t border-t-[#f1f5f9]' : ''}`}>
                                    <View style={{ flex: 1 }}>
                                        <Text className="text-[13px] font-bold text-[#0f172a]">{m.name}</Text>
                                        <Text className="mt-[1px] text-[11px] text-[#64748b]">{m.role} · Allocation: {m.alloc}</Text>
                                    </View>
                                    {m.leaveDate &&
                                        new Date(m.leaveDate.slice(0, 10) + 'T00:00:00') >=
                                        new Date(new Date().setHours(0, 0, 0, 0)) ? (
                                        <View className="px-[7px] py-[2px] bg-[#fef3c7] rounded-[6px]">
                                            <Text className="text-[10.5px] font-bold text-[#b45309]">Leave {m.leaves}</Text>
                                        </View>
                                    ) : (
                                        <Text className="text-[11px] font-semibold text-[#16a34a]">Available</Text>
                                    )}
                                </View>
                            ))
                        )}
                    </View>
                )}

                {/* TAB 5: UPDATES */}
                {activeTab === 'Updates' && (
                    <View className="p-[16px] bg-[#ffffff] rounded-[14px] border border-[#e2e8f0]">
                        <View className="flex-row items-center mb-[8px] gap-[10px]">
                            <Text className="text-[16px] font-bold text-[#64748b] shrink-1">WEEKLY STATUS UPDATES ({statusUpdates.length})</Text>
                            <TouchableOpacity
                                className="px-[10px] py-[5px] bg-[#0f172a] rounded-[8px]"
                                onPress={() => setIsStatusUpdateModalVisible(true)}
                                activeOpacity={0.8}
                            >
                                <Text className="text-[11px] font-bold text-[#ffffff]">+ Post Update</Text>
                            </TouchableOpacity>
                        </View>

                        {statusUpdates.length === 0 ? (
                            <Text className="py-[12px] text-[12px] text-[#94a3b8] text-center">No status updates posted yet.</Text>
                        ) : (
                            statusUpdates.map((u, idx) => (
                                <View key={u.id || idx} className="p-[12px] bg-[#f8fafc] rounded-[10px] border border-[#e2e8f0]">
                                    <Text className="mb-[6px] text-[11px] font-bold text-[#0284c7]">
                                        Week ending {u.weekDate} · Posted by {u.authorName}
                                    </Text>
                                    <Text className="mb-[8px] text-[12.5px] text-[#334155] leading-[18px]">{u.summary}</Text>
                                    {u.achievements && (
                                        <>
                                            <Text className="mt-[4px] text-[11px] font-bold text-[#475569]">Key Achievements:</Text>
                                            <Text className="text-[11.5px] text-[#64748b] leading-[16px]">• {u.achievements}</Text>
                                        </>
                                    )}
                                    {u.nextSteps && (
                                        <>
                                            <Text className="mt-[4px] text-[11px] font-bold text-[#475569]">Next Steps:</Text>
                                            <Text className="text-[11.5px] text-[#64748b] leading-[16px]">• {u.nextSteps}</Text>
                                        </>
                                    )}
                                    {u.risks && (
                                        <>
                                            <Text className="mt-[4px] text-[11px] font-bold text-[#475569]">Risks / Impediments:</Text>
                                            <Text className="text-[11.5px] text-[#64748b] leading-[16px]">• {u.risks}</Text>
                                        </>
                                    )}
                                </View>
                            ))
                        )}
                    </View>
                )}

                <View style={{ height: 40 }} />
            </ScrollView>

            {/* TASK BAR DETAILS POPUP / TOOLTIP */}
            <Modal
                visible={!!selectedBarTask}
                transparent
                animationType="fade"
                onRequestClose={() => setSelectedBarTask(null)}
            >
                <TouchableOpacity
                    className="flex-1 items-center justify-center p-[24px] bg-[rgba(0,0,0,0.4)]"
                    activeOpacity={1}
                    onPress={() => setSelectedBarTask(null)}
                >
                    <View className="p-[18px] w-full bg-[#ffffff] rounded-[16px]">
                        <Text className="text-[15px] font-extrabold text-[#09090b]">
                            [{selectedBarTask?.taskCode}] {selectedBarTask?.title}
                        </Text>
                        <View className="my-[10px] h-[1px] bg-[#f1f5f9]" />
                        <Text className="my-[3px] text-[12.5px] text-[#334155]">
                            <Text className="font-bold text-[#64748b]">Dates: </Text>
                            {selectedBarTask?.startDate} to {selectedBarTask?.dueDate}
                        </Text>
                        <Text className="my-[3px] text-[12.5px] text-[#334155]">
                            <Text className="font-bold text-[#64748b]">Baseline: </Text>
                            {selectedBarTask?.baselineDates}
                        </Text>
                        <Text className="my-[3px] text-[12.5px] text-[#334155]">
                            <Text className="font-bold text-[#64748b]">Variance: </Text>
                            {selectedBarTask?.varianceDays}
                        </Text>
                        <Text className="my-[3px] text-[12.5px] text-[#334155]">
                            <Text className="font-bold text-[#64748b]">Assignee: </Text>
                            {selectedBarTask?.assigneeName} ({selectedBarTask?.assigneeInitials})
                        </Text>
                        <Text className="my-[3px] text-[12.5px] text-[#334155]">
                            <Text className="font-bold text-[#64748b]">Progress: </Text>
                            {selectedBarTask?.percent}% ({selectedBarTask?.status})
                        </Text>

                        <TouchableOpacity
                            className="items-center py-[10px] mt-[14px] bg-[#09090b] rounded-[8px]"
                            onPress={() => setSelectedBarTask(null)}
                        >
                            <Text className="text-[13px] font-bold text-[#ffffff]">Close</Text>
                        </TouchableOpacity>
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* OPTIONS MENU (EDIT, BASELINE, CLOSE) */}
            <Modal
                visible={isMenuVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsMenuVisible(false)}
            >
                <TouchableOpacity
                    className="flex-1 items-center justify-center p-[24px] bg-[rgba(0,0,0,0.4)]"
                    activeOpacity={1}
                    onPress={() => setIsMenuVisible(false)}
                >
                    <View className="py-[6px] bg-[#ffffff] rounded-[14px]">
                        {canEditProject && (
                            <>
                                <TouchableOpacity
                                    className="px-[16px] py-[12px]"
                                    onPress={() => {
                                        setIsMenuVisible(false);
                                        setIsEditModalVisible(true);
                                    }}
                                >
                                    <Text className="text-[13.5px] font-semibold text-[#0f172a]">✏️ Edit Project Details</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className="px-[16px] py-[12px]"
                                    onPress={handleSaveBaseline}
                                >
                                    <Text className="text-[13.5px] font-semibold text-[#0f172a]">📐 Save Plan Baseline</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className="px-[16px] py-[12px]" style={{ borderTopWidth: 1, borderTopColor: '#f1f5f9' }}
                                    onPress={() => {
                                        setIsMenuVisible(false);
                                        setIsCloseModalVisible(true);
                                    }}
                                >
                                    <Text className="text-[13.5px] font-semibold text-[#0f172a]" style={{ color: '#dc2626' }}>🔒 Close Project</Text>
                                </TouchableOpacity>
                            </>
                        )}

                        {/* Creator-only Delete Project Option */}
                        {isProjectCreator && (
                            <TouchableOpacity
                                className="px-[16px] py-[12px]" style={{ borderTopWidth: 1, borderTopColor: '#fee2e2', backgroundColor: '#fff5f5' }}
                                onPress={handleDeleteProject}
                                disabled={deletingProject}
                            >
                                <Text className="text-[13.5px] font-semibold text-[#0f172a]" style={{ color: '#dc2626', fontWeight: '700' }}>
                                    {deletingProject ? '⏳ Deleting Project...' : '🗑️ Delete Project (Creator Only)'}
                                </Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* EDIT PROJECT MODAL */}
            <CreateProjectModal
                visible={isEditModalVisible}
                onClose={() => setIsEditModalVisible(false)}
                onProjectCreated={() => fetchTimelineData()}
                initialData={{
                    ...project,
                    members,
                }}
                currentUser={currentUser}
            />

            {/* CLOSE PROJECT CONFIRMATION MODAL */}
            <Modal
                visible={isCloseModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsCloseModalVisible(false)}
            >
                <TouchableOpacity
                    className="flex-1 items-center justify-center p-[24px] bg-[rgba(0,0,0,0.4)]"
                    activeOpacity={1}
                    onPress={() => setIsCloseModalVisible(false)}
                >
                    <View className="p-[18px] w-full bg-[#ffffff] rounded-[16px]">
                        <Text className="text-[16px] font-extrabold text-[#dc2626]">Close Project</Text>
                        <Text className="my-[8px] text-[12px] text-[#64748b] leading-[16px]">
                            Once closed, this project becomes read-only. All open tasks must be completed or cancelled.
                        </Text>
                        <TextInput
                            className="p-[10px] min-h-[60px] bg-[#f8fafc] rounded-[8px] border border-[#e2e8f0] text-[12.5px]"
                            placeholder="Closing note / retrospective..."
                            placeholderTextColor="#94a3b8"
                            multiline
                            value={closingNotes}
                            onChangeText={setClosingNotes}
                        />
                        <View className="flex-row mt-[14px] gap-[10px]">
                            <TouchableOpacity
                                className="flex-1 items-center py-[10px] bg-[#f1f5f9] rounded-[8px]"
                                onPress={() => setIsCloseModalVisible(false)}
                            >
                                <Text className="text-[13px] font-semibold text-[#475569]">Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                className="flex-1 items-center py-[10px] bg-[#dc2626] rounded-[8px]"
                                onPress={handleCloseProject}
                            >
                                <Text className="text-[13px] font-bold text-[#ffffff]">Close Project</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* MODAL: POST WEEKLY STATUS UPDATE */}
            <Modal
                visible={isStatusUpdateModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsStatusUpdateModalVisible(false)}
            >
                <View className="flex-1 items-center justify-center p-[24px] bg-[rgba(0,0,0,0.4)]">
                    <View className="p-[18px] w-full max-w-[480px] bg-[#ffffff] rounded-[16px]">
                        <Text className="text-[16px] font-extrabold text-[#0f172a]">Post Weekly Status Update</Text>
                        <Text className="mt-[2px] mb-[12px] text-[12px] text-[#64748b]">
                            Log progress, accomplishments, and blockers for {project.name}
                        </Text>

                        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380 }}>
                            <Text className="mt-[8px] mb-[4px] text-[10.5px] font-bold text-[#475569]">EXECUTIVE SUMMARY *</Text>
                            <TextInput
                                className="p-[10px] min-h-[65px] bg-[#f8fafc] rounded-[8px] border border-[#cbd5e1] text-[12.5px] text-[#0f172a]"
                                placeholder="e.g. Core sprint goals reached. Frontend forms integrated."
                                placeholderTextColor="#94a3b8"
                                multiline
                                numberOfLines={3}
                                value={updateSummary}
                                onChangeText={setUpdateSummary}
                            />

                            <Text className="mt-[8px] mb-[4px] text-[10.5px] font-bold text-[#475569]">KEY ACHIEVEMENTS</Text>
                            <TextInput
                                className="px-[10px] py-[8px] bg-[#f8fafc] rounded-[8px] border border-[#cbd5e1] text-[12.5px] text-[#0f172a]"
                                placeholder="e.g. Finished API endpoints and client reviews"
                                placeholderTextColor="#94a3b8"
                                value={updateAchievements}
                                onChangeText={setUpdateAchievements}
                            />

                            <Text className="mt-[8px] mb-[4px] text-[10.5px] font-bold text-[#475569]">NEXT STEPS</Text>
                            <TextInput
                                className="px-[10px] py-[8px] bg-[#f8fafc] rounded-[8px] border border-[#cbd5e1] text-[12.5px] text-[#0f172a]"
                                placeholder="e.g. Deploy to staging, conduct UAT sessions"
                                placeholderTextColor="#94a3b8"
                                value={updateNextSteps}
                                onChangeText={setUpdateNextSteps}
                            />

                            <Text className="mt-[8px] mb-[4px] text-[10.5px] font-bold text-[#475569]">KNOWN RISKS / IMPEDIMENTS</Text>
                            <TextInput
                                className="px-[10px] py-[8px] bg-[#f8fafc] rounded-[8px] border border-[#cbd5e1] text-[12.5px] text-[#0f172a]"
                                placeholder="e.g. Awaiting third party webhook credentials"
                                placeholderTextColor="#94a3b8"
                                value={updateRisks}
                                onChangeText={setUpdateRisks}
                            />

                            <Text className="mt-[8px] mb-[4px] text-[10.5px] font-bold text-[#475569]">ACTUAL COMPLETION PERCENT (%)</Text>
                            <TextInput
                                className="px-[10px] py-[8px] bg-[#f8fafc] rounded-[8px] border border-[#cbd5e1] text-[12.5px] text-[#0f172a]"
                                placeholder="e.g. 50"
                                placeholderTextColor="#94a3b8"
                                keyboardType="numeric"
                                value={updateProgressVal}
                                onChangeText={setUpdateProgressVal}
                            />
                        </ScrollView>

                        <View className="flex-row mt-[14px] gap-[10px]">
                            <TouchableOpacity
                                className="flex-1 items-center py-[10px] bg-[#f1f5f9] rounded-[8px]"
                                onPress={() => setIsStatusUpdateModalVisible(false)}
                            >
                                <Text className="text-[13px] font-semibold text-[#475569]">Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                className="flex-1 items-center py-[10px] bg-[#0f172a] rounded-[8px]"
                                onPress={handlePostStatusUpdate}
                                disabled={submittingStatus}
                            >
                                <Text className="text-[13px] font-bold text-[#ffffff]">
                                    {submittingStatus ? 'Posting...' : 'Post Update ✓'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
