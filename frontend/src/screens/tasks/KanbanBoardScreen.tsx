import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import { hasPermission, isSuperAdmin, canEditTask } from '../../utils/permissions';

type KanbanColumn = 'To Do' | 'In Progress' | 'In Review' | 'Done' | 'Blocked';

interface Subtask {
    id: string;
    title: string;
    isCompleted: boolean;
    assigneeId?: string;
    dueDate?: string;
    parentSubtaskId?: string | null;
    children?: Subtask[];
}

interface UserBrief {
    id: string;
    fullName: string;
    email?: string;
    role?: string;
    department?: string;
    designation?: string;
    isFree?: boolean;
    leaveInfo?: {
        type: string;
        startDate: string;
        endDate: string;
        status: string;
    } | null;
}

interface TaskItem {
    id: string;
    taskCode: string;
    title: string;
    description?: string;
    status: KanbanColumn | string;
    priority: 'Low' | 'Medium' | 'High' | 'Critical' | string;
    projectId?: string;
    project?: { id: string; name: string; code: string };
    assigneeId: string;
    assignee?: UserBrief;
    assignees?: UserBrief[];
    watchers?: UserBrief[];
    reporterId: string;
    dueDate?: string;
    estimatedHours?: number;
    loggedHours?: number;
    blockedReason?: string;
    subtasks?: Subtask[];
    totalSubtasks?: number;
    completedSubtasks?: number;
    subtaskProgress?: string;
}

interface ProjectItem {
    id: string;
    name: string;
    code: string;
}

const COLUMNS: KanbanColumn[] = ['To Do', 'In Progress', 'In Review', 'Done', 'Blocked'];

const getFormattedDate = (daysAhead: number = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

export default function KanbanBoardScreen({ navigation, onTabSelect }: { navigation?: any; onTabSelect?: (tab: string) => void }) {
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Selected Kanban Column
    const [selectedColumn, setSelectedColumn] = useState<KanbanColumn>('To Do');

    // Filter by Project (null = all projects)
    const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

    // Data from Backend
    const [projects, setProjects] = useState<ProjectItem[]>([]);
    const [columnsData, setColumnsData] = useState<Record<string, TaskItem[]>>({
        'To Do': [],
        'In Progress': [],
        'In Review': [],
        'Done': [],
        'Blocked': [],
    });
    const [counts, setCounts] = useState<Record<string, number>>({});

    // Block Reason Modal State
    const [blockModalVisible, setBlockModalVisible] = useState(false);
    const [blockingTaskId, setBlockingTaskId] = useState<string | null>(null);
    const [blockReasonInput, setBlockReasonInput] = useState('');

    const fetchProjects = useCallback(async () => {
        try {
            const res = await apiClient.get('/tasks/projects');
            setProjects(Array.isArray(res.data) ? res.data : []);
        } catch {
            // retain empty
        }
    }, []);

    // Load initial user and data
    useEffect(() => {
        AsyncStorage.getItem('user').then((raw) => {
            if (raw) {
                const u = JSON.parse(raw);
                setCurrentUser(u);
            }
        });
        fetchProjects();
    }, [fetchProjects]);

    // Refresh Kanban board & projects when screen comes into focus
    useFocusEffect(
        useCallback(() => {
            fetchKanbanBoard();
            fetchProjects();
        }, [selectedProjectId, fetchProjects])
    );

    const isManagerOrAdmin = useMemo(() => {
        if (!currentUser) return false;
        const hasManagerRole = ['Reporting Manager', 'Project Manager', 'HR Admin', 'Super Admin', 'Management'].includes(
            currentUser.role
        );
        if (hasManagerRole) return true;
        if (Array.isArray(currentUser.permissions)) {
            if (currentUser.permissions.includes('task.create') || currentUser.permissions.includes('project.create')) {
                return true;
            }
        }
        if (projects.some((p: any) => p.createdById === currentUser.id || p.pmId === currentUser.id)) {
            return true;
        }
        return false;
    }, [currentUser, projects]);

    const fetchKanbanBoard = useCallback(async (projId?: string | null) => {
        try {
            setLoading(true);
            const targetProj = projId !== undefined ? projId : selectedProjectId;
            const url = targetProj ? `/tasks/kanban?projectId=${targetProj}` : '/tasks/kanban';

            const res = await apiClient.get(url);
            if (res.data) {
                setColumnsData(res.data.columns || {});
                setCounts(res.data.counts || {});
            }
        } catch (err: any) {
            Alert.alert('Kanban Error', err.response?.data?.message || 'Could not load kanban tasks');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [selectedProjectId]);

    const handleFilterProject = (projId: string | null) => {
        setSelectedProjectId(projId);
        fetchKanbanBoard(projId);
    };

    // State Transition Handler
    const handleTransitionStatus = async (taskId: string, targetStatus: KanbanColumn, blockedReason?: string) => {
        try {
            setLoading(true);
            const res = await apiClient.patch(`/tasks/${taskId}/status`, {
                status: targetStatus,
                blockedReason,
            });

            if (res.data?.warning) {
                Alert.alert('Availability Notice', res.data.warning);
            }

            fetchKanbanBoard();
        } catch (err: any) {
            Alert.alert('Status Change Failed', err.response?.data?.message || 'Transition not allowed');
            setLoading(false);
        }
    };

    // Navigate to dedicated Create Task Screen
    const handleOpenCreateTask = () => {
        if (navigation) {
            navigation.navigate('CreateTask', {
                projectId: selectedProjectId || '',
                user: currentUser,
            });
        }
    };

    // Priority Styling
    const getPriorityStyle = (p: string) => {
        switch (p) {
            case 'Critical': return { bg: '#fee2e2', text: '#991b1b' };
            case 'High': return { bg: '#fef3c7', text: '#92400e' };
            case 'Medium': return { bg: colors.surfaceSubtle, text: colors.textPrimary };
            default: return { bg: colors.surfaceSubtle, text: colors.textMuted };
        }
    };

    const currentCards = columnsData[selectedColumn] || [];

            return (
                <SafeAreaView className="flex-1 bg-[#FFFFFF]">
                    {/* 1. Header Bar */}
                    <View className="flex-row items-center justify-between px-[16px] py-[12px] bg-[#FFFFFF] border-[#E4E4E7] border-b">
                        <View className="flex-row items-center gap-[10px]">
                            {(navigation || onTabSelect) && (
                                <TouchableOpacity
                                    className="px-[8px] py-[4px]"
                                    onPress={() => {
                                        if (onTabSelect) {
                                            onTabSelect('Home');
                                        } else if (navigation) {
                                            navigation.navigate('MainTabs', { initialTab: 'Home', timestamp: Date.now() });
                                        }
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <Text className="text-[16px] font-bold text-[#09090B]">‹ Back</Text>
                                </TouchableOpacity>
                            )}
                            <View>
                                <Text className="text-[18px] font-extrabold text-[#09090B]">Kanban Board</Text>
                                <Text className="text-[12px] text-[#71717A]">Task Engine & Delivery</Text>
                            </View>
                        </View>

                        {/* + New Task Button - For managers, project creators, and authorized users */}
                        {currentUser && (isManagerOrAdmin || hasPermission(currentUser, 'task.create') || currentUser.role !== 'Employee') && (
                            <TouchableOpacity
                                className="px-[14px] py-[8px] bg-[#09090B] rounded-[8px]"
                                onPress={handleOpenCreateTask}
                                activeOpacity={0.8}
                            >
                                <Text className="text-[12px] font-bold text-[#FFFFFF]">+ New Task</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    {/* 2. Project Filter Chips */}
                    {/* <View className="py-[8px] bg-[#FFFFFF] border-[#F4F4F5] border-b">
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="px-[16px] gap-[8px]">
                    <TouchableOpacity
                        className={`px-[12px] py-[6px] bg-[#F9FAFB] rounded-[20px] border border-[#E4E4E7] ${selectedProjectId === null ? 'bg-[#09090B] border-[#09090B]' : ''}`}
                        onPress={() => handleFilterProject(null)}
                        activeOpacity={0.7}
                    >
                        <Text className={`text-[12px] font-semibold text-[#52525B] ${selectedProjectId === null ? 'font-bold text-[#FFFFFF]' : ''}`}>
                            All Projects ({counts.total ?? 0})
                        </Text>
                    </TouchableOpacity>

                    {projects.map((p) => {
                        const isSelected = selectedProjectId === p.id;
                        return (
                            <TouchableOpacity
                                key={p.id}
                                className={`px-[12px] py-[6px] bg-[#F9FAFB] rounded-[20px] border border-[#E4E4E7] ${isSelected ? 'bg-[#09090B] border-[#09090B]' : ''}`}
                                onPress={() => handleFilterProject(p.id)}
                                activeOpacity={0.7}
                            >
                                <Text className={`text-[12px] font-semibold text-[#52525B] ${isSelected ? 'font-bold text-[#FFFFFF]' : ''}`}>
                                    {p.code} ({p.name})
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View> */}

                    {/* 3. Column Navigation Tabs */}
                    <View className="py-[8px] bg-[#FFFFFF] border-[#E4E4E7] border-b">
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="px-[16px] gap-[8px]">
                            {COLUMNS.map((col) => {
                                const count = columnsData[col]?.length || 0;
                                const isSelected = selectedColumn === col;

                                return (
                                    <TouchableOpacity
                                        key={col}
                                        className={`flex-row items-center px-[14px] py-[8px] gap-[6px] rounded-[8px] border ${isSelected ? 'bg-[#09090B] border-[#09090B]' : 'bg-[#F9FAFB] border-[#E4E4E7]'
                                            }`}
                                        onPress={() => setSelectedColumn(col)}
                                        activeOpacity={0.7}
                                    >
                                        <Text className={`text-[13px] ${isSelected ? 'font-bold text-[#FFFFFF]' : 'font-semibold text-[#52525B]'}`}>
                                            {col}
                                        </Text>
                                        <View className={`px-[6px] py-[2px] rounded-[10px] ${isSelected ? 'bg-[#27272a]' : 'bg-[#E4E4E7]'}`}>
                                            <Text className={`text-[11px] font-bold ${isSelected ? 'text-[#ffffff]' : 'text-[#09090B]'}`}>
                                                {count}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>
                    </View>

                    {/* 4. Kanban Cards List */}
                    <ScrollView
                        className="flex-1"
                        contentContainerClassName="p-[16px] gap-[12px]"
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={() => {
                                    setRefreshing(true);
                                    fetchProjects();
                                    fetchKanbanBoard();
                                }}
                                tintColor="#09090b"
                            />
                        }
                        showsVerticalScrollIndicator={false}
                    >
                        {loading && !refreshing ? (
                            <ActivityIndicator size="large" color="#09090b" style={{ marginVertical: 30 }} />
                        ) : currentCards.length === 0 ? (
                            <View className="items-center justify-center py-[50px] bg-[#FFFFFF] rounded-[12px] border border-[#E4E4E7]">
                                {/* <Text className="mb-[8px] text-[36px]">📋</Text> */}
                                <Text className="text-[15px] font-bold text-[#09090B]">No tasks in '{selectedColumn}'</Text>
                                <Text className="mt-[4px] text-[12px] text-[#71717A]">Tap '+ New Task' above or move deliverables here.</Text>
                            </View>
                        ) : (
                            currentCards.map((task) => {
                                const todayStr = getFormattedDate(0);
                                const isTaskOverdue = Boolean(task.dueDate && task.dueDate < todayStr && task.status !== 'Done');
                                const prio = getPriorityStyle(task.priority);
                                const totalSt = task.totalSubtasks || (task.subtasks?.length || 0);
                                const completedSt = task.completedSubtasks || (task.subtasks?.filter(s => s.isCompleted).length || 0);
                                const isDone = ['done', 'completed'].includes((task.status || '').trim().toLowerCase());
                                const progressPercent = totalSt > 0 ? Math.round((completedSt / totalSt) * 100) : (isDone ? 100 : 0);
                                const taskAssignees = task.assignees && task.assignees.length > 0
                                    ? task.assignees
                                    : (task.assignee ? [task.assignee] : []);
                                const taskWatchers = task.watchers || [];

                                return (
                                    <TouchableOpacity
                                        key={task.id}
                                        className={`p-[14px] mb-[10px] rounded-[10px] border ${isTaskOverdue ? 'border-[#fca5a5] bg-[#fff5f5]' : task.status === 'Blocked' ? 'border-[#fca5a5] bg-white' : 'border-[#e4e4e7] bg-white'}`}
                                        activeOpacity={0.8}
                                        onPress={() => {
                                            if (navigation) {
                                                navigation.navigate('TaskDetail', { task, user: currentUser });
                                            }
                                        }}
                                    >
                                        {/* Top Badges: Task Code + Priority + Project */}
                                        <View className="flex-row items-center justify-between">
                                            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                                <Text className="text-[11px] font-extrabold text-[#71717A] tracking-[0.5px]">{task.taskCode}</Text>
                                                <View className="px-[8px] py-[2px] rounded-[4px]" style={{ backgroundColor: prio.bg }}>
                                                    <Text className="text-[11px] font-bold" style={{ color: prio.text }}>{task.priority}</Text>
                                                </View>
                                                {isTaskOverdue && (
                                                    <View className="px-[6px] py-[2px] bg-[#fee2e2] rounded-[4px]">
                                                        <Text className="text-[9px] font-extrabold text-[#dc2626] tracking-[0.5px]">OVERDUE</Text>
                                                    </View>
                                                )}
                                            </View>
                                            {task.project && (
                                                <View className="px-[6px] py-[2px] bg-[#F9FAFB] rounded-[4px] border border-[#E4E4E7]">
                                                    <Text className="text-[10px] font-bold text-[#52525B]">{task.project.code}</Text>
                                                </View>
                                            )}
                                        </View>

                                        {/* Title & Snippet */}
                                        <Text className="text-[14px] font-bold text-[#09090B]">{task.title}</Text>
                                        {task.description ? (
                                            <Text className="text-[12px] text-[#52525B] leading-[16px]" numberOfLines={2}>
                                                {task.description}
                                            </Text>
                                        ) : null}

                                        {/* Blocked Warning Banner */}
                                        {task.status === 'Blocked' && task.blockedReason && (
                                            <View className="p-[8px] bg-[#fef2f2] rounded-[6px] border border-[#fca5a5]">
                                                <Text className="text-[11px] font-semibold text-[#991b1b]">
                                                    ⚠️ Blocked: {task.blockedReason}
                                                </Text>
                                            </View>
                                        )}

                                        {/* Subtasks Progress Indicator */}
                                        {totalSt > 0 && (
                                            <View className="gap-[4px]">
                                                <View className="flex-row justify-between">
                                                    <Text className="text-[11px] font-semibold text-[#71717A]">Subtasks</Text>
                                                    <Text className="text-[11px] font-bold text-[#52525B]">
                                                        {completedSt}/{totalSt} ({Math.round(progressPercent)}%)
                                                    </Text>
                                                </View>
                                                <View className="h-[5px] bg-[#F4F4F5] rounded-[3px] overflow-hidden">
                                                    <View className="h-full bg-[#18181B] rounded-[3px]" style={{ width: `${progressPercent}%` }} />
                                                </View>
                                            </View>
                                        )}

                                        {/* Card Footer: Multiple Assignees, Watchers & Due Date */}
                                        <View className="flex-row items-center justify-between pt-[4px] border-[#F4F4F5] border-t">
                                            <View className="flex-1 flex-row items-center">
                                                {taskAssignees.slice(0, 3).map((a, i) => (
                                                    <View
                                                        key={a.id || i}
                                                        className="w-[24px] h-[24px] rounded-[12px] bg-[#18181B] items-center justify-center border-[1.5px] border-[#ffffff]"
                                                        style={{ marginLeft: i > 0 ? -8 : 0, zIndex: 10 - i }}
                                                    >
                                                        <Text className="text-[9px] font-bold text-[#ffffff]">
                                                            {a.fullName.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase()}
                                                        </Text>
                                                    </View>
                                                ))}
                                                {taskAssignees.length > 3 && (
                                                    <View
                                                        className="w-[24px] h-[24px] rounded-[12px] bg-[#F4F4F5] items-center justify-center border-[1.5px] border-[#E4E4E7]"
                                                        style={{ marginLeft: -8, zIndex: 5 }}
                                                    >
                                                        <Text className="text-[9px] font-extrabold text-[#09090B]">+{taskAssignees.length - 3}</Text>
                                                    </View>
                                                )}
                                                <Text className="flex-1 ml-[6px] text-[11px] font-semibold text-[#09090B]" numberOfLines={1}>
                                                    {taskAssignees.length === 1
                                                        ? taskAssignees[0].fullName
                                                        : `${taskAssignees.length} assignees`}
                                                </Text>
                                            </View>

                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                {taskWatchers.length > 0 && (
                                                    <View className="px-[6px] py-[2px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]">
                                                        <Text className="text-[11px] font-semibold text-[#52525B]">👁️ {taskWatchers.length}</Text>
                                                    </View>
                                                )}
                                                {task.dueDate && (
                                                    <View className={`flex-row items-center px-[6px] py-[2px] rounded-[6px] ${isTaskOverdue ? 'bg-[#fee2e2]' : ''}`}>
                                                        <Text className={`text-[11px] font-semibold text-[#71717A] ${isTaskOverdue ? 'font-extrabold text-[#dc2626]' : ''}`}>
                                                            {isTaskOverdue ? '⚠️ ' : '📅 '}{task.dueDate}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>
                                        </View>

                                        {/* Quick Action State Advancement Buttons - Gated by assignee / creator / PM / task.edit_all */}
                                        {canEditTask(currentUser, task) && (
                                            <View className="flex-row justify-end mt-[4px] gap-[6px]">
                                                {task.status === 'To Do' && (
                                                    <TouchableOpacity
                                                        className="px-[10px] py-[4px] rounded-[6px] items-center justify-center bg-[#09090b]"
                                                        onPress={() => handleTransitionStatus(task.id, 'In Progress')}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text className="text-[11px] font-bold text-[#ffffff]">Start →</Text>
                                                    </TouchableOpacity>
                                                )}

                                                {task.status === 'In Progress' && (
                                                    <View style={{ flexDirection: 'row', gap: 6 }}>
                                                        <TouchableOpacity
                                                            className="px-[10px] py-[4px] rounded-[6px] items-center justify-center bg-[#fee2e2] border border-[#fca5a5]"
                                                            onPress={() => {
                                                                setBlockingTaskId(task.id);
                                                                setBlockModalVisible(true);
                                                            }}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text className="text-[11px] font-bold text-[#ffffff]" style={{ color: '#991b1b' }}>Block</Text>
                                                        </TouchableOpacity>

                                                        <TouchableOpacity
                                                            className="px-[10px] py-[4px] rounded-[6px] items-center justify-center bg-[#e0f2fe] border border-[#bae6fd]"
                                                            onPress={() => handleTransitionStatus(task.id, 'In Review')}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text className="text-[11px] font-bold text-[#0369a1]">Review →</Text>
                                                        </TouchableOpacity>

                                                        <TouchableOpacity
                                                            className="px-[10px] py-[4px] rounded-[6px] items-center justify-center bg-[#15803d]"
                                                            onPress={() => handleTransitionStatus(task.id, 'Done')}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text className="text-[11px] font-bold text-[#ffffff]">✔ Done</Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                )}

                                                {task.status === 'In Review' && (
                                                    <View style={{ flexDirection: 'row', gap: 6 }}>
                                                        <TouchableOpacity
                                                            className="px-[10px] py-[4px] rounded-[6px] items-center justify-center bg-[#f4f4f5] border border-[#e4e4e7]"
                                                            onPress={() => handleTransitionStatus(task.id, 'In Progress')}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text className="text-[11px] font-bold text-[#ffffff]" style={{ color: colors.textPrimary }}>↩ Return</Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity
                                                            className="px-[10px] py-[4px] rounded-[6px] items-center justify-center bg-[#15803d]"
                                                            onPress={() => handleTransitionStatus(task.id, 'Done')}
                                                            activeOpacity={0.7}
                                                        >
                                                            <Text className="text-[11px] font-bold text-[#ffffff]">Approve ✔</Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                )}

                                                {task.status === 'Blocked' && (
                                                    <TouchableOpacity
                                                        className="px-[10px] py-[4px] rounded-[6px] items-center justify-center bg-[#09090b]"
                                                        onPress={() => handleTransitionStatus(task.id, 'In Progress')}
                                                        activeOpacity={0.7}
                                                    >
                                                        <Text className="text-[11px] font-bold text-[#ffffff]">Unblock 🔓</Text>
                                                    </TouchableOpacity>
                                                )}
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </ScrollView>

                    {/* BLOCK REASON MODAL */}
                    <Modal
                        visible={blockModalVisible}
                        transparent
                        animationType="fade"
                        onRequestClose={() => setBlockModalVisible(false)}
                    >
                        <KeyboardAvoidingView
                            behavior="padding"
                            className="flex-1 items-center justify-center p-[16px] bg-[rgba(0,0,0,0.5)]"
                        >
                            <View className="p-[20px] w-full max-w-[380px] bg-[#FFFFFF] rounded-[16px] border border-[#E4E4E7]">
                                <Text className="text-[18px] font-extrabold text-[#09090B]">Mark Task as Blocked</Text>
                                <Text className="mt-[2px] mb-[12px] text-[12px] text-[#71717A]">Specify the dependency or reason blocking this deliverable</Text>
                                <TextInput
                                    className="px-[12px] py-[9px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]" style={{ height: 60 }}
                                    placeholder="e.g. Waiting on third-party API keys..."
                                    placeholderTextColor="#a1a1aa"
                                    value={blockReasonInput}
                                    onChangeText={setBlockReasonInput}
                                    multiline
                                />
                                <View className="flex-row justify-end mt-[18px] gap-[10px]">
                                    <TouchableOpacity
                                        className="px-[14px] py-[10px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7]"
                                        onPress={() => {
                                            setBlockModalVisible(false);
                                            setBlockingTaskId(null);
                                            setBlockReasonInput('');
                                        }}
                                    >
                                        <Text className="text-[13px] font-semibold text-[#09090B]">Cancel</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        className="items-center px-[18px] py-[10px] min-w-[100px] bg-[#09090B] rounded-[10px]" style={{ backgroundColor: '#dc2626' }}
                                        onPress={() => {
                                            if (blockingTaskId) {
                                                handleTransitionStatus(blockingTaskId, 'Blocked', blockReasonInput);
                                                setBlockModalVisible(false);
                                                setBlockingTaskId(null);
                                                setBlockReasonInput('');
                                            }
                                        }}
                                    >
                                        <Text className="text-[13px] font-bold text-[#FFFFFF]">Block Task</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </KeyboardAvoidingView>
                    </Modal >
                </SafeAreaView >
            );
        }
