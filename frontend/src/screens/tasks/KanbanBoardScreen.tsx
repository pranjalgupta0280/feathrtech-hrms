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
import DatePickerField from '../../components/DatePickerField';

type KanbanColumn = 'To Do' | 'In Progress' | 'In Review' | 'Done' | 'Blocked';

interface Subtask {
    id: string;
    title: string;
    isCompleted: boolean;
    assigneeId?: string;
    dueDate?: string;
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

    // Task Creation Form State
    const [createModalVisible, setCreateModalVisible] = useState(false);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [taskProjectId, setTaskProjectId] = useState('');
    const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
    const [projectSearchQuery, setProjectSearchQuery] = useState('');
    const [priority, setPriority] = useState('Medium');
    const [estimatedHours, setEstimatedHours] = useState('8');
    const [creatingTask, setCreatingTask] = useState(false);

    // Due Date Selection (Must be selected BEFORE assignees)
    const [dueDate, setDueDate] = useState<string>(getFormattedDate(3));
    const [loadingAvailability, setLoadingAvailability] = useState(false);

    // Team Availability & Multi-Select (Up to 10)
    const [assigneeList, setAssigneeList] = useState<UserBrief[]>([]);
    const [selectedAssignees, setSelectedAssignees] = useState<UserBrief[]>([]);
    const [assigneeDropdownOpen, setAssigneeDropdownOpen] = useState(false);
    const [assigneeSearchQuery, setAssigneeSearchQuery] = useState('');

    // Watchers Multi-Select (Up to 10)
    const [watcherList, setWatcherList] = useState<UserBrief[]>([]);
    const [selectedWatchers, setSelectedWatchers] = useState<UserBrief[]>([]);
    const [watcherDropdownOpen, setWatcherDropdownOpen] = useState(false);
    const [watcherSearchQuery, setWatcherSearchQuery] = useState('');

    // Inline checklist creation draft
    const [newSubtasks, setNewSubtasks] = useState<Array<{ title: string; assigneeId?: string }>>([]);
    const [subtaskInput, setSubtaskInput] = useState('');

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
        fetchWatchers();
    }, [fetchProjects]);

    // Refresh Kanban board & projects when screen comes into focus
    useFocusEffect(
        useCallback(() => {
            fetchKanbanBoard();
            fetchProjects();
        }, [selectedProjectId, fetchProjects])
    );

    // When create modal opens, dueDate changes, or project changes, re-evaluate assignee availability & refresh projects
    useEffect(() => {
        if (createModalVisible) {
            fetchProjects();
            if (dueDate) {
                fetchAssigneeAvailability(dueDate, taskProjectId);
            }
        }
    }, [createModalVisible, dueDate, taskProjectId, fetchProjects]);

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

    const fetchWatchers = async () => {
        try {
            const res = await apiClient.get('/tasks/watchers');
            setWatcherList(Array.isArray(res.data) ? res.data : []);
        } catch {
            // retain empty
        }
    };

    const fetchAssigneeAvailability = async (targetDate: string, targetProjectId?: string) => {
        if (!targetDate) return;
        try {
            setLoadingAvailability(true);
            const pId = targetProjectId !== undefined ? targetProjectId : taskProjectId;
            const params: Record<string, string> = { date: targetDate };
            if (pId) params.projectId = pId;
            const res = await apiClient.get('/tasks/assignees', { params });
            const data: UserBrief[] = Array.isArray(res.data) ? res.data : [];
            setAssigneeList(data);

            // Re-validate already selected assignees on the new date / project
            setSelectedAssignees((prev) => {
                const updated: UserBrief[] = [];
                prev.forEach((p) => {
                    const fresh = data.find((d) => d.id === p.id);
                    if (fresh && fresh.isFree) {
                        updated.push(fresh);
                    }
                });
                return updated;
            });
        } catch {
            // retain existing
        } finally {
            setLoadingAvailability(false);
        }
    };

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

    // Toggle Assignee Selection in Creation Modal (Up to 10)
    const handleToggleAssignee = (user: UserBrief) => {
        if (!dueDate) {
            Alert.alert('Due Date Required', 'Please select a Due Date first to evaluate team member availability.');
            return;
        }

        const isSelected = selectedAssignees.some((a) => a.id === user.id);
        if (isSelected) {
            setSelectedAssignees((prev) => prev.filter((a) => a.id !== user.id));
            return;
        }

        if (user.isFree === false) {
            const leaveDesc = user.leaveInfo
                ? `${user.leaveInfo.type} from ${user.leaveInfo.startDate} to ${user.leaveInfo.endDate}`
                : 'an active leave';
            Alert.alert(
                'Assignee Unavailable',
                `${user.fullName} is not free on ${dueDate} (${leaveDesc}). Assignees must be available on the selected due date.`
            );
            return;
        }

        if (selectedAssignees.length >= 10) {
            Alert.alert('Limit Reached', 'You can select up to 10 assignees per task.');
            return;
        }

        const isProjectCreator = projects.some((p: any) => p.id === taskProjectId && (p.createdById === currentUser?.id || p.pmId === currentUser?.id));
        if (!isManagerOrAdmin && !isProjectCreator && user.id !== currentUser?.id) {
            Alert.alert(
                'Permission Restricted',
                'Regular employees can only assign tasks to themselves. Managers, Admins, and Project Creators can assign other team members.'
            );
            return;
        }

        setSelectedAssignees((prev) => [...prev, user]);
    };

    // Toggle Watcher Selection in Creation Modal (Up to 10)
    const handleToggleWatcher = (user: UserBrief) => {
        const isSelected = selectedWatchers.some((w) => w.id === user.id);
        if (isSelected) {
            setSelectedWatchers((prev) => prev.filter((w) => w.id !== user.id));
            return;
        }

        if (selectedWatchers.length >= 10) {
            Alert.alert('Limit Reached', 'You can select up to 10 watchers per task.');
            return;
        }

        setSelectedWatchers((prev) => [...prev, user]);
    };

    // Open Creation Modal
    const handleOpenCreateModal = () => {
        fetchProjects();
        const defaultDue = getFormattedDate(3);
        setDueDate(defaultDue);
        setTitle('');
        setDescription('');
        setNewSubtasks([]);
        setAssigneeDropdownOpen(false);
        setWatcherDropdownOpen(false);
        setProjectDropdownOpen(false);
        setAssigneeSearchQuery('');
        setWatcherSearchQuery('');
        setProjectSearchQuery('');

        if (currentUser) {
            setSelectedAssignees([
                {
                    id: currentUser.id,
                    fullName: currentUser.fullName,
                    role: currentUser.role,
                    department: currentUser.department,
                    isFree: true,
                },
            ]);
        } else {
            setSelectedAssignees([]);
        }
        const initialProjId = selectedProjectId || '';
        setTaskProjectId(initialProjId);
        setSelectedWatchers([]);
        setCreateModalVisible(true);
        fetchAssigneeAvailability(defaultDue, initialProjId);
    };

    // Submit New Task Creation
    const handleCreateTask = async () => {
        if (!title.trim()) {
            Alert.alert('Missing Title', 'Please enter a title for the task.');
            return;
        }

        if (!dueDate.trim()) {
            Alert.alert('Missing Due Date', 'Please select a due date before assigning team members.');
            return;
        }

        const todayStr = getFormattedDate(0);
        if (dueDate.trim() < todayStr) {
            Alert.alert(
                'Invalid Due Date',
                `Due date cannot be in the past (${dueDate.trim()}). Please choose today (${todayStr}) or a future date.`
            );
            return;
        }

        if (selectedAssignees.length === 0) {
            Alert.alert('No Assignees', 'Please select at least 1 assignee who is free on the due date.');
            return;
        }

        if (selectedAssignees.length > 10) {
            Alert.alert('Too Many Assignees', 'A task can have a maximum of 10 assignees.');
            return;
        }

        if (selectedWatchers.length > 10) {
            Alert.alert('Too Many Watchers', 'A task can have a maximum of 10 watchers.');
            return;
        }

        try {
            setCreatingTask(true);
            const payload: any = {
                title: title.trim(),
                description: description.trim() || undefined,
                priority,
                dueDate: dueDate.trim(),
                assigneeIds: selectedAssignees.map((a) => a.id),
                watcherIds: selectedWatchers.map((w) => w.id),
                estimatedHours: estimatedHours ? parseFloat(estimatedHours) : undefined,
                subtasks: newSubtasks.map((s) => ({
                    title: s.title,
                    assigneeId: s.assigneeId || selectedAssignees[0]?.id || currentUser?.id,
                })),
            };

            if (taskProjectId) {
                payload.projectId = taskProjectId;
            }

            const res = await apiClient.post('/tasks', payload);

            if (res.data?.warning) {
                Alert.alert('Notice', res.data.warning);
            } else {
                Alert.alert(
                    'Task Created',
                    `Task ${res.data?.task?.taskCode || ''} created with ${selectedAssignees.length} assignee(s) & ${selectedWatchers.length} watcher(s).`
                );
            }

            setCreateModalVisible(false);
            fetchKanbanBoard();
        } catch (err: any) {
            Alert.alert('Creation Failed', err.response?.data?.message || 'Failed to create task.');
        } finally {
            setCreatingTask(false);
        }
    };

    const handleAddSubtaskDraft = () => {
        if (!subtaskInput.trim()) return;
        setNewSubtasks((prev) => [...prev, { title: subtaskInput.trim() }]);
        setSubtaskInput('');
    };

    const handleRemoveSubtaskDraft = (index: number) => {
        setNewSubtasks((prev) => prev.filter((_, i) => i !== index));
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

    const filteredAssignees = useMemo(() => {
        if (!assigneeSearchQuery.trim()) return assigneeList;
        const q = assigneeSearchQuery.toLowerCase();
        return assigneeList.filter(
            (u) =>
                u.fullName.toLowerCase().includes(q) ||
                (u.department && u.department.toLowerCase().includes(q)) ||
                (u.designation && u.designation.toLowerCase().includes(q))
        );
    }, [assigneeList, assigneeSearchQuery]);

    const filteredWatchers = useMemo(() => {
        const pool = watcherList.length > 0 ? watcherList : assigneeList;
        if (!watcherSearchQuery.trim()) return pool;
        const q = watcherSearchQuery.toLowerCase();
        return pool.filter(
            (u) =>
                u.fullName.toLowerCase().includes(q) ||
                (u.department && u.department.toLowerCase().includes(q)) ||
                (u.designation && u.designation.toLowerCase().includes(q))
        );
    }, [watcherList, assigneeList, watcherSearchQuery]);

    const filteredProjects = useMemo(() => {
        if (!projectSearchQuery.trim()) return projects;
        const q = projectSearchQuery.toLowerCase();
        return projects.filter(
            (p) =>
                p.code.toLowerCase().includes(q) ||
                p.name.toLowerCase().includes(q)
        );
    }, [projects, projectSearchQuery]);

    const selectedProject = useMemo(() => {
        return projects.find((p) => p.id === taskProjectId);
    }, [projects, taskProjectId]);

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
                        onPress={handleOpenCreateModal}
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

                                {/* CREATE TASK MODAL */}
                                <Modal
                                    visible={createModalVisible}
                                    transparent
                                    animationType="fade"
                                    onRequestClose={() => setCreateModalVisible(false)}
                                >
                                    <KeyboardAvoidingView
                                        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                                        className="flex-1 items-center justify-center p-[16px] bg-[rgba(0,0,0,0.5)]"
                                    >
                                        <View className="flex-col p-[20px] w-full max-h-[90%] max-w-[480px] bg-[#FFFFFF] rounded-[18px] border border-[#E4E4E7]">
                                            <View className="flex-row items-start justify-between">
                                                <Text className="text-[18px] font-extrabold text-[#09090B]">Create New Task</Text>
                                                <TouchableOpacity onPress={() => setCreateModalVisible(false)}>
                                                    <Text className="p-[4px] text-[18px] font-bold text-[#71717A]">✕</Text>
                                                </TouchableOpacity>
                                            </View>
                                            <Text className="mt-[2px] mb-[12px] text-[12px] text-[#71717A]">Assign team members and track delivery</Text>

                                            <ScrollView
                                                style={{ flexShrink: 1 }}
                                                contentContainerStyle={{ paddingBottom: 16 }}
                                                showsVerticalScrollIndicator={false}
                                                keyboardShouldPersistTaps="handled"
                                            >
                                                {/* 1. Title */}
                                                <Text className="mt-[10px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">TASK TITLE *</Text>
                                                <TextInput
                                                    className="px-[12px] py-[9px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]"
                                                    placeholder="e.g. Implement OAuth SSO authentication"
                                                    placeholderTextColor="#a1a1aa"
                                                    value={title}
                                                    onChangeText={setTitle}
                                                />

                                                {/* 2. Description */}
                                                <Text className="mt-[10px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">DESCRIPTION (OPTIONAL)</Text>
                                                <TextInput
                                                    className="px-[12px] py-[9px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]" style={{ height: 50 }}
                                                    placeholder="Task scope and deliverables..."
                                                    placeholderTextColor="#a1a1aa"
                                                    value={description}
                                                    onChangeText={setDescription}
                                                    multiline
                                                />

                                                {/* 3. Project Dropdown (Standalone or Project Code) */}
                                                <Text className="mt-[10px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">PROJECT</Text>
                                                <View className="mb-[12px]">
                                                    <TouchableOpacity
                                                        className={`flex-row items-center justify-between p-[12px] bg-[#f9fafb] rounded-[10px] border ${projectDropdownOpen ? 'border-[#09090b]' : 'border-[#e4e4e7]'}`}
                                                        onPress={() => {
                                                            if (!projectDropdownOpen) {
                                                                fetchProjects();
                                                            }
                                                            setProjectDropdownOpen(!projectDropdownOpen);
                                                        }}
                                                        activeOpacity={0.8}
                                                    >
                                                        <View style={{ flex: 1, marginRight: 8 }}>
                                                            <Text className="text-[12px] font-semibold text-[#09090B]">
                                                                {selectedProject
                                                                    ? `[${selectedProject.code}] ${selectedProject.name}`
                                                                    : ' Standalone (No Project)'}
                                                            </Text>
                                                            <Text className="mt-[2px] text-[10.5px] text-[#71717A]">
                                                                {selectedProject
                                                                    ? 'Project-scoped task • Assignees filtered to project team'
                                                                    : 'Independent task • Available across organization'}
                                                            </Text>
                                                        </View>
                                                        {/* <Text className="text-[11px] font-bold text-[#52525B]">
                                                    {projectDropdownOpen ? '▲ Close' : '▼ Select'}
                                                </Text> */}
                                                    </TouchableOpacity>

                                                    {projectDropdownOpen && (
                                                        <View className="p-[6px] mt-[6px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]">
                                                            {projects.length > 4 && (
                                                                <TextInput
                                                                    className="px-[10px] py-[6px] mb-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] text-[12px] text-[#09090B]"
                                                                    placeholder="Search project code or name..."
                                                                    placeholderTextColor="#a1a1aa"
                                                                    value={projectSearchQuery}
                                                                    onChangeText={setProjectSearchQuery}
                                                                />
                                                            )}
                                                            <ScrollView
                                                                style={{ maxHeight: 200 }}
                                                                nestedScrollEnabled={true}
                                                                keyboardShouldPersistTaps="handled"
                                                            >
                                                                {/* Option 1: Standalone */}
                                                                <TouchableOpacity
                                                                    className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${taskProjectId === '' ? 'bg-[#f4f4f5]' : ''}`}
                                                                    onPress={() => {
                                                                        setTaskProjectId('');
                                                                        setSelectedAssignees([]);
                                                                        fetchAssigneeAvailability(dueDate, '');
                                                                        setProjectDropdownOpen(false);
                                                                    }}
                                                                    activeOpacity={0.7}
                                                                >
                                                                    <View className="flex-1 flex-row items-center gap-[8px]">
                                                                        <View className="px-[6px] py-[2px] mr-[8px] bg-[#f4f4f5] rounded-[4px] border border-[#e4e4e7]">
                                                                            <Text className="text-[9.5px] font-extrabold text-[#52525b]">STANDALONE</Text>
                                                                        </View>
                                                                        <View style={{ flex: 1 }}>
                                                                            <Text className="text-[12px] font-bold text-[#09090B]">Standalone</Text>
                                                                            <Text className="mt-[1px] text-[10px] text-[#71717A]">No project association</Text>
                                                                        </View>
                                                                    </View>
                                                                    {/* <Text className="text-[14px]">
                                                    {taskProjectId === '' ? '☑️' : '⬜'}
                                                </Text> */}
                                                                </TouchableOpacity>

                                                                {/* Option 2..N: Project Codes */}
                                                                {filteredProjects.map((p) => {
                                                                    const isSelected = taskProjectId === p.id;
                                                                    return (
                                                                        <TouchableOpacity
                                                                            key={p.id}
                                                                            className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${isSelected ? 'bg-[#f4f4f5]' : ''}`}
                                                                            onPress={() => {
                                                                                setTaskProjectId(p.id);
                                                                                setSelectedAssignees([]);
                                                                                fetchAssigneeAvailability(dueDate, p.id);
                                                                                setProjectDropdownOpen(false);
                                                                            }}
                                                                            activeOpacity={0.7}
                                                                        >
                                                                            <View className="flex-1 flex-row items-center gap-[8px]">
                                                                                <View className="px-[7px] py-[2.5px] mr-[8px] bg-[#09090b] rounded-[5px]">
                                                                                    <Text className="text-[10px] font-extrabold text-[#ffffff]">{p.code}</Text>
                                                                                </View>
                                                                                <View style={{ flex: 1 }}>
                                                                                    <Text className="text-[12px] font-bold text-[#09090B]" numberOfLines={1}>{p.name}</Text>
                                                                                    <Text className="mt-[1px] text-[10px] text-[#71717A]">Code: {p.code}</Text>
                                                                                </View>
                                                                            </View>
                                                                            {/* <Text className="text-[14px]">
                                                            {isSelected ? '☑️' : '⬜'}
                                                        </Text> */}
                                                                        </TouchableOpacity>
                                                                    );
                                                                })}
                                                            </ScrollView>
                                                        </View>
                                                    )}
                                                </View>

                                                {/* 4. Priority */}
                                                <Text className="mt-[10px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">PRIORITY</Text>
                                                <View className="flex-row flex-wrap mb-[4px] gap-[6px]">
                                                    {['Low', 'Medium', 'High', 'Critical'].map((p) => (
                                                        <TouchableOpacity
                                                            key={p}
                                                            className={`px-[10px] py-[7px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] ${priority === p ? 'bg-[#52525B] border-[#09090B]' : ''}`}
                                                            onPress={() => setPriority(p)}
                                                        >
                                                            <Text className={`text-[11px] font-semibold text-[#52525B] ${priority === p ? 'font-bold text-[#ffffff]' : ''}`}>{p}</Text>
                                                        </TouchableOpacity>
                                                    ))}
                                                </View>

                                                {/* 5. DUE DATE SELECTION */}
                                                <View className="p-[12px] mt-[10px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]">
                                                    <View className="flex-row items-center mb-[4px] gap-[6px]">
                                                        <Text className="px-[6px] py-[2px] bg-[#09090B] rounded-[4px] text-[10px] font-extrabold text-[#ffffff]">STEP 1</Text>
                                                        <Text className="text-[12px] font-extrabold text-[#09090B] tracking-[0.5px]">SELECT TARGET DUE DATE *</Text>
                                                    </View>
                                                    <Text className="mb-[8px] text-[11px] text-[#71717A]">
                                                        Assignee availability is evaluated against this due date to ensure assignees are free.
                                                    </Text>

                                                    <View className="flex-row mb-[8px] gap-[6px]">
                                                        {[
                                                            { label: 'Today', days: 0 },
                                                            { label: 'Tomorrow', days: 1 },
                                                            { label: '+3 Days', days: 3 },
                                                            { label: '+1 Week', days: 7 },
                                                        ].map((btn) => {
                                                            const calculated = getFormattedDate(btn.days);
                                                            const isSelected = dueDate === calculated;
                                                            return (
                                                                <TouchableOpacity
                                                                    key={btn.label}
                                                                    className={`px-[8px] py-[4px] rounded-[6px] border ${isSelected ? 'bg-[#09090B] border-[#09090B]' : 'bg-[#F4F4F5] border-[#E4E4E7]'
                                                                        }`}
                                                                    onPress={() => setDueDate(calculated)}
                                                                >
                                                                        <Text className={`text-[11px] ${isSelected ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525B]'}`}>
                                                                            {btn.label}
                                                                        </Text>
                                                                </TouchableOpacity>
                                                            );
                                                        })}
                                                    </View>

                                                    <DatePickerField
                                                        value={dueDate}
                                                        onChange={(dt) => setDueDate(dt)}
                                                        minDate={getFormattedDate(0)}
                                                        placeholder="Select task due date"
                                                        required={true}
                                                    />

                                                    {dueDate.length === 10 && dueDate < getFormattedDate(0) && (
                                                        <Text className="mt-[4px] text-[11px] font-bold text-[#dc2626]">
                                                            Due date cannot be in the past ({dueDate}). Please choose today or a future date.
                                                        </Text>
                                                    )}

                                                    {loadingAvailability && (
                                                        <View className="flex-row items-center mt-[6px] gap-[6px]">
                                                            <ActivityIndicator size="small" color="#09090b" />
                                                            <Text className="text-[11px] text-[#71717A]">Checking team availability for {dueDate}...</Text>
                                                        </View>
                                                    )}
                                                </View>

                                                {/* 6. ASSIGNEES DROPDOWN (UP TO 10) */}
                                                <View className="p-[12px] mt-[10px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]" style={{ marginTop: 12 }}>
                                                    <View className="flex-row items-center mb-[4px] gap-[6px]">
                                                        <Text className="px-[6px] py-[2px] bg-[#09090B] rounded-[4px] text-[10px] font-extrabold text-[#ffffff]">STEP 2</Text>
                                                        <Text className="text-[12px] font-extrabold text-[#09090B] tracking-[0.5px]">
                                                            ASSIGNEES ({selectedAssignees.length}/10 SELECTED) *
                                                        </Text>
                                                    </View>

                                                    {!dueDate ? (
                                                        <View className="p-[8px] mt-[4px] bg-[#fef2f2] rounded-[8px] border border-[#fca5a5]">
                                                            <Text className="text-[11px] font-semibold text-[#991b1b]">
                                                                Please select a Due Date above first to check assignee availability.
                                                            </Text>
                                                        </View>
                                                    ) : (
                                                        <>
                                                            <TouchableOpacity
                                                                className="flex-row items-center justify-between px-[12px] py-[10px] mt-[4px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]"
                                                                onPress={() => setAssigneeDropdownOpen(!assigneeDropdownOpen)}
                                                                activeOpacity={0.8}
                                                            >
                                                                <Text className="text-[12px] font-semibold text-[#09090B]">
                                                                    {selectedAssignees.length > 0
                                                                        ? `${selectedAssignees.length} Assignee(s) Selected (Max 10)`
                                                                        : 'Choose Assignees (Must be Free on Due Date)'}
                                                                </Text>
                                                                <Text className="text-[11px] font-bold text-[#52525B]">
                                                                    {assigneeDropdownOpen ? '▲ Close' : '▼ Select'}
                                                                </Text>
                                                            </TouchableOpacity>

                                                            {assigneeDropdownOpen && (
                                                                <View className="p-[6px] mt-[6px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]">
                                                                    <TextInput
                                                                        className="px-[10px] py-[6px] mb-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] text-[12px] text-[#09090B]"
                                                                        placeholder="Search team member..."
                                                                        placeholderTextColor="#a1a1aa"
                                                                        value={assigneeSearchQuery}
                                                                        onChangeText={setAssigneeSearchQuery}
                                                                    />
                                                                    <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
                                                                        {filteredAssignees.length === 0 ? (
                                                                            <View style={{ padding: 14, alignItems: 'center' }}>
                                                                                <Text style={{ fontSize: 12, color: '#94a3b8' }}>
                                                                                    {taskProjectId ? 'No team members assigned to this project yet.' : 'No team members found.'}
                                                                                </Text>
                                                                            </View>
                                                                        ) : (
                                                                            filteredAssignees.map((u) => {
                                                                                const isSelected = selectedAssignees.some((a) => a.id === u.id);
                                                                                const isFree = u.isFree !== false;
                                                                                return (
                                                                                    <TouchableOpacity
                                                                                        key={u.id}
                                                                                        className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${!isFree ? 'opacity-40' : ''} ${isSelected ? 'bg-[#f4f4f5]' : ''}`}
                                                                                        onPress={() => handleToggleAssignee(u)}
                                                                                        activeOpacity={0.7}
                                                                                    >
                                                                                        <View className="flex-1 flex-row items-center gap-[8px]">
                                                                                            <View
                                                                                                className={`w-[8px] h-[8px] rounded-[4px] mr-[8px] ${isFree ? 'bg-[#16a34a]' : 'bg-[#dc2626]'}`}
                                                                                            />
                                                                                            <View>
                                                                                                <Text className="text-[12px] font-bold text-[#09090B]">{u.fullName}</Text>
                                                                                                <Text className="mt-[1px] text-[10px] text-[#71717A]">
                                                                                                    {u.designation || u.department || 'Team Member'}
                                                                                                    {isFree
                                                                                                        ? ' • 🟢 Free'
                                                                                                        : ` • 🔴 On Leave (${u.leaveInfo?.type || 'Leave'})`}
                                                                                                </Text>
                                                                                            </View>
                                                                                        </View>
                                                                                        {/* <Text className="text-[14px]">
                                                                        {isSelected ? '☑️' : (isFree ? '⬜' : '🚫')}
                                                                    </Text> */}
                                                                                    </TouchableOpacity>
                                                                                );
                                                                            })
                                                                        )}
                                                                    </ScrollView>
                                                                </View>
                                                            )}

                                                            {selectedAssignees.length > 0 && (
                                                                <View className="flex-row flex-wrap mt-[8px] gap-[6px]">
                                                                    {selectedAssignees.map((a) => (
                                                                        <View key={a.id} className="flex-row items-center px-[10px] py-[4px] gap-[6px] bg-[#FFFFFF] rounded-[16px] border border-[#E4E4E7]">
                                                                            <Text className="text-[11px] font-semibold text-[#09090B]">👤 {a.fullName}</Text>
                                                                            <TouchableOpacity onPress={() => handleToggleAssignee(a)}>
                                                                                <Text className="ml-[2px] text-[11px] font-extrabold text-[#b91c1c]">✕</Text>
                                                                            </TouchableOpacity>
                                                                        </View>
                                                                    ))}
                                                                </View>
                                                            )}
                                                        </>
                                                    )}
                                                </View>

                                                {/* 7. WATCHERS DROPDOWN (UP TO 10) */}
                                                <View className="p-[12px] mt-[10px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]" style={{ marginTop: 12 }}>
                                                    <View className="flex-row items-center mb-[4px] gap-[6px]">
                                                        <Text className="px-[6px] py-[2px] bg-[#09090B] rounded-[4px] text-[10px] font-extrabold text-[#ffffff]" style={{ backgroundColor: '#3f3f46' }}>WATCHERS</Text>
                                                        <Text className="text-[12px] font-extrabold text-[#09090B] tracking-[0.5px]">
                                                            WATCHERS ({selectedWatchers.length}/10 SELECTED)
                                                        </Text>
                                                    </View>

                                                    <TouchableOpacity
                                                        className="flex-row items-center justify-between px-[12px] py-[10px] mt-[4px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]"
                                                        onPress={() => setWatcherDropdownOpen(!watcherDropdownOpen)}
                                                        activeOpacity={0.8}
                                                    >
                                                        <Text className="text-[12px] font-semibold text-[#09090B]">
                                                            👁️ {selectedWatchers.length > 0
                                                                ? `${selectedWatchers.length} Watcher(s) Selected (Max 10)`
                                                                : 'Add Watchers (Optional, Max 10)'}
                                                        </Text>
                                                        {/* <Text className="text-[11px] font-bold text-[#52525B]">
                                        {watcherDropdownOpen ? '▲ Close' : '▼ Select'}
                                    </Text> */}
                                                    </TouchableOpacity>

                                                    {watcherDropdownOpen && (
                                                        <View className="p-[6px] mt-[6px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]">
                                                            <TextInput
                                                                className="px-[10px] py-[6px] mb-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] text-[12px] text-[#09090B]"
                                                                placeholder="Search watchers..."
                                                                placeholderTextColor="#a1a1aa"
                                                                value={watcherSearchQuery}
                                                                onChangeText={setWatcherSearchQuery}
                                                            />
                                                            <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
                                                                {filteredWatchers.map((u) => {
                                                                    const isSelected = selectedWatchers.some((w) => w.id === u.id);
                                                                    return (
                                                                        <TouchableOpacity
                                                                            key={u.id}
                                                                            className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${isSelected ? 'bg-[#f4f4f5]' : ''}`}
                                                                            onPress={() => handleToggleWatcher(u)}
                                                                            activeOpacity={0.7}
                                                                        >
                                                                            <View className="flex-1 flex-row items-center gap-[8px]">
                                                                                <Text style={{ fontSize: 13 }}>👁️</Text>
                                                                                <View>
                                                                                    <Text className="text-[12px] font-bold text-[#09090B]">{u.fullName}</Text>
                                                                                    <Text className="mt-[1px] text-[10px] text-[#71717A]">
                                                                                        {u.designation || u.department || 'Team Member'}
                                                                                    </Text>
                                                                                </View>
                                                                            </View>
                                                                            <Text className="text-[14px]">
                                                                                {isSelected ? '☑️' : '⬜'}
                                                                            </Text>
                                                                        </TouchableOpacity>
                                                                    );
                                                                })}
                                                            </ScrollView>
                                                        </View>
                                                    )}

                                                    {selectedWatchers.length > 0 && (
                                                        <View className="flex-row flex-wrap mt-[8px] gap-[6px]">
                                                            {selectedWatchers.map((w) => (
                                                                <View key={w.id} className="flex-row items-center px-[10px] py-[4px] gap-[6px] bg-[#FFFFFF] rounded-[16px] border border-[#E4E4E7]">
                                                                    <Text className="text-[11px] font-semibold text-[#09090B]">👁️ {w.fullName}</Text>
                                                                    <TouchableOpacity onPress={() => handleToggleWatcher(w)}>
                                                                        <Text className="ml-[2px] text-[11px] font-extrabold text-[#b91c1c]">✕</Text>
                                                                    </TouchableOpacity>
                                                                </View>
                                                            ))}
                                                        </View>
                                                    )}
                                                </View>

                                                {/* 8. Est. Hours */}
                                                <Text className="mt-[10px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">ESTIMATED HOURS</Text>
                                                <TextInput
                                                    className="px-[12px] py-[9px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]"
                                                    value={estimatedHours}
                                                    onChangeText={setEstimatedHours}
                                                    keyboardType="numeric"
                                                    placeholder="8"
                                                    placeholderTextColor="#a1a1aa"
                                                />

                                                {/* 9. Inline Subtasks Checklist */}
                                                <Text className="mt-[10px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]" style={{ marginTop: 12 }}>
                                                    CHECKLIST ITEMS ({newSubtasks.length})
                                                </Text>
                                                <View className="flex-row gap-[8px]">
                                                    <TextInput
                                                        className="flex-1 bg-[#F9FAFB] border border-[#E4E4E7] rounded-[10px] px-[12px] py-[9px] text-[13px] text-[#09090B]"
                                                        placeholder="Add subtask item..."
                                                        placeholderTextColor="#a1a1aa"
                                                        value={subtaskInput}
                                                        onChangeText={setSubtaskInput}
                                                    />
                                                    <TouchableOpacity className="items-center justify-center px-[14px] bg-[#09090B] rounded-[10px]" onPress={handleAddSubtaskDraft} activeOpacity={0.8}>
                                                        <Text className="text-[12px] font-bold text-[#FFFFFF]">+ Add</Text>
                                                    </TouchableOpacity>
                                                </View>

                                                {newSubtasks.map((st, idx) => (
                                                    <View key={idx} className="flex-row items-center justify-between p-[10px] mt-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7]">
                                                        <Text className="flex-1 text-[12px] text-[#09090B]">☑️ {st.title}</Text>
                                                        <TouchableOpacity onPress={() => handleRemoveSubtaskDraft(idx)}>
                                                            <Text style={{ color: '#b91c1c', fontWeight: 'bold' }}>✕</Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                ))}
                                            </ScrollView>

                                            {/* Modal Action Buttons */}
                                            <View className="flex-row justify-end mt-[18px] gap-[10px]">
                                                <TouchableOpacity
                                                    className="px-[14px] py-[10px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7]"
                                                    onPress={() => setCreateModalVisible(false)}
                                                    disabled={creatingTask}
                                                >
                                                    <Text className="text-[13px] font-semibold text-[#09090B]">Cancel</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    className="items-center px-[18px] py-[10px] min-w-[100px] bg-[#09090B] rounded-[10px]"
                                                    onPress={handleCreateTask}
                                                    disabled={creatingTask}
                                                >
                                                    {creatingTask ? (
                                                        <ActivityIndicator color="#ffffff" size="small" />
                                                    ) : (
                                                        <Text className="text-[13px] font-bold text-[#FFFFFF]">Create Task</Text>
                                                    )}
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    </KeyboardAvoidingView>
                                </Modal>

                                {/* BLOCK REASON MODAL */}
                                <Modal
                                    visible={blockModalVisible}
                                    transparent
                                    animationType="fade"
                                    onRequestClose={() => setBlockModalVisible(false)}
                                >
                                    <KeyboardAvoidingView
                                        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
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
