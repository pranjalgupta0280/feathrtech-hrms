import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    StyleSheet,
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
import apiClient from '../api/client';
import { colors } from '../constants/theme';
import { hasPermission, isSuperAdmin, canEditTask } from '../utils/permissions';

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
    }, []);

    // Refresh Kanban board when screen comes into focus
    useFocusEffect(
        useCallback(() => {
            fetchKanbanBoard();
        }, [selectedProjectId])
    );

    // When create modal opens, dueDate changes, or project changes, re-evaluate assignee availability
    useEffect(() => {
        if (createModalVisible && dueDate) {
            fetchAssigneeAvailability(dueDate, taskProjectId);
        }
    }, [createModalVisible, dueDate, taskProjectId]);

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

    const fetchProjects = async () => {
        try {
            const res = await apiClient.get('/tasks/projects');
            setProjects(Array.isArray(res.data) ? res.data : []);
        } catch {
            // retain empty
        }
    };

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
        <SafeAreaView style={styles.safeArea}>
            {/* 1. Header Bar */}
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    {(navigation || onTabSelect) && (
                        <TouchableOpacity
                            style={styles.backBtn}
                            onPress={() => {
                                if (onTabSelect) {
                                    onTabSelect('Home');
                                } else if (navigation) {
                                    navigation.navigate('MainTabs', { initialTab: 'Home', timestamp: Date.now() });
                                }
                            }}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.backBtnText}>‹ Back</Text>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text style={styles.headerTitle}>Kanban Board</Text>
                        <Text style={styles.headerSub}>Task Engine & Delivery</Text>
                    </View>
                </View>

                {/* + New Task Button - For managers, project creators, and authorized users */}
                {currentUser && (isManagerOrAdmin || hasPermission(currentUser, 'task.create') || currentUser.role !== 'Employee') && (
                    <TouchableOpacity
                        style={styles.newTaskBtn}
                        onPress={handleOpenCreateModal}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.newTaskBtnText}>+ New Task</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* 2. Project Filter Chips */}
            {/* <View style={styles.projectFilterBar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.projectFilterContent}>
                    <TouchableOpacity
                        style={[styles.projChip, selectedProjectId === null && styles.projChipActive]}
                        onPress={() => handleFilterProject(null)}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.projChipText, selectedProjectId === null && styles.projChipTextActive]}>
                            All Projects ({counts.total ?? 0})
                        </Text>
                    </TouchableOpacity>

                    {projects.map((p) => {
                        const isSelected = selectedProjectId === p.id;
                        return (
                            <TouchableOpacity
                                key={p.id}
                                style={[styles.projChip, isSelected && styles.projChipActive]}
                                onPress={() => handleFilterProject(p.id)}
                                activeOpacity={0.7}
                            >
                                <Text style={[styles.projChipText, isSelected && styles.projChipTextActive]}>
                                    {p.code} ({p.name})
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View> */}

            {/* 3. Column Navigation Tabs */}
            <View style={styles.columnsTabBar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.columnsTabContent}>
                    {COLUMNS.map((col) => {
                        const count = columnsData[col]?.length || 0;
                        const isSelected = selectedColumn === col;

                        return (
                            <TouchableOpacity
                                key={col}
                                style={[styles.colTab, isSelected && styles.colTabActive]}
                                onPress={() => setSelectedColumn(col)}
                                activeOpacity={0.7}
                            >
                                <Text style={[styles.colTabText, isSelected && styles.colTabTextActive]}>
                                    {col}
                                </Text>
                                <View style={[styles.countBadge, isSelected && styles.countBadgeActive]}>
                                    <Text style={[styles.countBadgeText, isSelected && styles.countBadgeTextActive]}>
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
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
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
                    <View style={styles.emptyCard}>
                        {/* <Text style={styles.emptyEmoji}>📋</Text> */}
                        <Text style={styles.emptyTitle}>No tasks in '{selectedColumn}'</Text>
                        <Text style={styles.emptySub}>Tap '+ New Task' above or move deliverables here.</Text>
                    </View>
                ) : (
                    currentCards.map((task) => {
                        const todayStr = getFormattedDate(0);
                        const isTaskOverdue = Boolean(task.dueDate && task.dueDate < todayStr && task.status !== 'Done');
                        const prio = getPriorityStyle(task.priority);
                        const totalSt = task.totalSubtasks || (task.subtasks?.length || 0);
                        const completedSt = task.completedSubtasks || (task.subtasks?.filter(s => s.isCompleted).length || 0);
                        const progressPercent = totalSt > 0 ? (completedSt / totalSt) * 100 : 0;
                        const taskAssignees = task.assignees && task.assignees.length > 0
                            ? task.assignees
                            : (task.assignee ? [task.assignee] : []);
                        const taskWatchers = task.watchers || [];

                        return (
                            <TouchableOpacity
                                key={task.id}
                                style={[
                                    styles.taskCard,
                                    task.status === 'Blocked' && { borderColor: '#fca5a5' },
                                    isTaskOverdue && styles.taskCardOverdue,
                                ]}
                                activeOpacity={0.8}
                                onPress={() => {
                                    if (navigation) {
                                        navigation.navigate('TaskDetail', { task, user: currentUser });
                                    }
                                }}
                            >
                                {/* Top Badges: Task Code + Priority + Project */}
                                <View style={styles.cardTopRow}>
                                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                        <Text style={styles.taskCodeText}>{task.taskCode}</Text>
                                        <View style={[styles.prioBadge, { backgroundColor: prio.bg }]}>
                                            <Text style={[styles.prioText, { color: prio.text }]}>{task.priority}</Text>
                                        </View>
                                        {isTaskOverdue && (
                                            <View style={styles.overduePill}>
                                                <Text style={styles.overduePillText}>OVERDUE</Text>
                                            </View>
                                        )}
                                    </View>
                                    {task.project && (
                                        <View style={styles.projectTag}>
                                            <Text style={styles.projectTagText}>{task.project.code}</Text>
                                        </View>
                                    )}
                                </View>

                                {/* Title & Snippet */}
                                <Text style={styles.taskTitle}>{task.title}</Text>
                                {task.description ? (
                                    <Text style={styles.taskDesc} numberOfLines={2}>
                                        {task.description}
                                    </Text>
                                ) : null}

                                {/* Blocked Warning Banner */}
                                {task.status === 'Blocked' && task.blockedReason && (
                                    <View style={styles.blockedAlertBox}>
                                        <Text style={styles.blockedAlertText}>
                                            ⚠️ Blocked: {task.blockedReason}
                                        </Text>
                                    </View>
                                )}

                                {/* Subtasks Progress Indicator */}
                                {totalSt > 0 && (
                                    <View style={styles.subtaskProgressContainer}>
                                        <View style={styles.subtaskProgressHeader}>
                                            <Text style={styles.subtaskProgressLabel}>Subtasks</Text>
                                            <Text style={styles.subtaskProgressPercent}>
                                                {completedSt}/{totalSt} ({Math.round(progressPercent)}%)
                                            </Text>
                                        </View>
                                        <View style={styles.progressBarTrack}>
                                            <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
                                        </View>
                                    </View>
                                )}

                                {/* Card Footer: Multiple Assignees, Watchers & Due Date */}
                                <View style={styles.cardFooterRow}>
                                    <View style={styles.assigneesRow}>
                                        {taskAssignees.slice(0, 3).map((a, i) => (
                                            <View
                                                key={a.id || i}
                                                style={[
                                                    styles.avatarCircle,
                                                    { marginLeft: i > 0 ? -8 : 0, zIndex: 10 - i },
                                                ]}
                                            >
                                                <Text style={styles.avatarText}>
                                                    {a.fullName.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase()}
                                                </Text>
                                            </View>
                                        ))}
                                        {taskAssignees.length > 3 && (
                                            <View
                                                style={[
                                                    styles.avatarCircle,
                                                    styles.avatarMoreCircle,
                                                    { marginLeft: -8, zIndex: 5 },
                                                ]}
                                            >
                                                <Text style={styles.avatarMoreText}>+{taskAssignees.length - 3}</Text>
                                            </View>
                                        )}
                                        <Text style={styles.assigneeSummaryText} numberOfLines={1}>
                                            {taskAssignees.length === 1
                                                ? taskAssignees[0].fullName
                                                : `${taskAssignees.length} assignees`}
                                        </Text>
                                    </View>

                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                        {taskWatchers.length > 0 && (
                                            <View style={styles.watchersBadge}>
                                                <Text style={styles.watchersBadgeText}>👁️ {taskWatchers.length}</Text>
                                            </View>
                                        )}
                                        {task.dueDate && (
                                            <View style={[styles.dueDateBadge, isTaskOverdue && styles.dueDateBadgeOverdue]}>
                                                <Text style={[styles.dueDateText, isTaskOverdue && styles.dueDateTextOverdue]}>
                                                    {isTaskOverdue ? '⚠️ ' : '📅 '}{task.dueDate}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                </View>

                                {/* Quick Action State Advancement Buttons - Gated by assignee / creator / PM / task.edit_all */}
                                {canEditTask(currentUser, task) && (
                                    <View style={styles.actionRow}>
                                        {task.status === 'To Do' && (
                                            <TouchableOpacity
                                                style={[styles.quickBtn, styles.quickBtnStart]}
                                                onPress={() => handleTransitionStatus(task.id, 'In Progress')}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={styles.quickBtnText}>Start →</Text>
                                            </TouchableOpacity>
                                        )}

                                        {task.status === 'In Progress' && (
                                            <View style={{ flexDirection: 'row', gap: 6 }}>
                                                <TouchableOpacity
                                                    style={[styles.quickBtn, styles.quickBtnBlock]}
                                                    onPress={() => {
                                                        setBlockingTaskId(task.id);
                                                        setBlockModalVisible(true);
                                                    }}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={[styles.quickBtnText, { color: '#991b1b' }]}>Block</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.quickBtn, styles.quickBtnReview]}
                                                    onPress={() => handleTransitionStatus(task.id, 'In Review')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={[styles.quickBtnText, styles.quickBtnReviewText]}>Review →</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.quickBtn, styles.quickBtnDone]}
                                                    onPress={() => handleTransitionStatus(task.id, 'Done')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={styles.quickBtnText}>✔ Done</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}

                                        {task.status === 'In Review' && (
                                            <View style={{ flexDirection: 'row', gap: 6 }}>
                                                <TouchableOpacity
                                                    style={[styles.quickBtn, styles.quickBtnReturn]}
                                                    onPress={() => handleTransitionStatus(task.id, 'In Progress')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={[styles.quickBtnText, { color: colors.textPrimary }]}>↩ Return</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={[styles.quickBtn, styles.quickBtnDone]}
                                                    onPress={() => handleTransitionStatus(task.id, 'Done')}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={styles.quickBtnText}>Approve ✔</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}

                                        {task.status === 'Blocked' && (
                                            <TouchableOpacity
                                                style={[styles.quickBtn, styles.quickBtnStart]}
                                                onPress={() => handleTransitionStatus(task.id, 'In Progress')}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={styles.quickBtnText}>Unblock 🔓</Text>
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
                        style={styles.modalOverlay}
                    >
                        <View style={styles.createModalBox}>
                            <View style={styles.modalHeaderRow}>
                                <Text style={styles.modalHeaderTitle}>Create New Task</Text>
                                <TouchableOpacity onPress={() => setCreateModalVisible(false)}>
                                    <Text style={styles.closeIcon}>✕</Text>
                                </TouchableOpacity>
                            </View>
                            <Text style={styles.modalHeaderSub}>Assign team members and track delivery</Text>

                                <ScrollView
                                    style={{ flexShrink: 1 }}
                                    contentContainerStyle={{ paddingBottom: 16 }}
                                    showsVerticalScrollIndicator={false}
                                    keyboardShouldPersistTaps="handled"
                                >
                                    {/* 1. Title */}
                                    <Text style={styles.fieldLabel}>TASK TITLE *</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="e.g. Implement OAuth SSO authentication"
                                        placeholderTextColor="#a1a1aa"
                                        value={title}
                                        onChangeText={setTitle}
                                    />

                                    {/* 2. Description */}
                                    <Text style={styles.fieldLabel}>DESCRIPTION (OPTIONAL)</Text>
                                    <TextInput
                                        style={[styles.input, { height: 50 }]}
                                        placeholder="Task scope and deliverables..."
                                        placeholderTextColor="#a1a1aa"
                                        value={description}
                                        onChangeText={setDescription}
                                        multiline
                                    />

                                    {/* 3. Project Dropdown (Standalone or Project Code) */}
                                    <Text style={styles.fieldLabel}>PROJECT</Text>
                                        <View style={styles.dropdownContainer}>
                                            <TouchableOpacity
                                                style={[
                                                    styles.dropdownToggleBtn,
                                                    projectDropdownOpen && styles.dropdownTriggerActive,
                                                ]}
                                                onPress={() => setProjectDropdownOpen(!projectDropdownOpen)}
                                                activeOpacity={0.8}
                                            >
                                                <View style={{ flex: 1, marginRight: 8 }}>
                                                    <Text style={styles.dropdownToggleText}>
                                                        {selectedProject
                                                            ? `📁 [${selectedProject.code}] ${selectedProject.name}`
                                                            : '⚡ Standalone (No Project)'}
                                                    </Text>
                                                    <Text style={styles.dropdownSubtext}>
                                                        {selectedProject
                                                            ? 'Project-scoped task • Assignees filtered to project team'
                                                            : 'Independent task • Available across organization'}
                                                    </Text>
                                                </View>
                                                <Text style={styles.dropdownArrow}>
                                                    {projectDropdownOpen ? '▲ Close' : '▼ Select'}
                                                </Text>
                                            </TouchableOpacity>

                                            {projectDropdownOpen && (
                                                <View style={styles.dropdownListContainer}>
                                                    {projects.length > 4 && (
                                                        <TextInput
                                                            style={styles.dropdownSearchInput}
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
                                                            style={[
                                                                styles.dropdownItemRow,
                                                                taskProjectId === '' && styles.dropdownItemSelected,
                                                            ]}
                                                            onPress={() => {
                                                                setTaskProjectId('');
                                                                setSelectedAssignees([]);
                                                                fetchAssigneeAvailability(dueDate, '');
                                                                setProjectDropdownOpen(false);
                                                            }}
                                                            activeOpacity={0.7}
                                                        >
                                                            <View style={styles.dropdownItemLeft}>
                                                                <View style={styles.standaloneBadge}>
                                                                    <Text style={styles.standaloneBadgeText}>STANDALONE</Text>
                                                                </View>
                                                                <View style={{ flex: 1 }}>
                                                                    <Text style={styles.memberName}>Standalone</Text>
                                                                    <Text style={styles.memberSub}>No project association</Text>
                                                                </View>
                                                            </View>
                                                            <Text style={styles.checkIconText}>
                                                                {taskProjectId === '' ? '☑️' : '⬜'}
                                                            </Text>
                                                        </TouchableOpacity>

                                                        {/* Option 2..N: Project Codes */}
                                                        {filteredProjects.map((p) => {
                                                            const isSelected = taskProjectId === p.id;
                                                            return (
                                                                <TouchableOpacity
                                                                    key={p.id}
                                                                    style={[
                                                                        styles.dropdownItemRow,
                                                                        isSelected && styles.dropdownItemSelected,
                                                                    ]}
                                                                    onPress={() => {
                                                                        setTaskProjectId(p.id);
                                                                        setSelectedAssignees([]);
                                                                        fetchAssigneeAvailability(dueDate, p.id);
                                                                        setProjectDropdownOpen(false);
                                                                    }}
                                                                    activeOpacity={0.7}
                                                                >
                                                                    <View style={styles.dropdownItemLeft}>
                                                                        <View style={styles.projectCodeBadge}>
                                                                            <Text style={styles.projectCodeBadgeText}>{p.code}</Text>
                                                                        </View>
                                                                        <View style={{ flex: 1 }}>
                                                                            <Text style={styles.memberName} numberOfLines={1}>{p.name}</Text>
                                                                            <Text style={styles.memberSub}>Code: {p.code}</Text>
                                                                        </View>
                                                                    </View>
                                                                    <Text style={styles.checkIconText}>
                                                                        {isSelected ? '☑️' : '⬜'}
                                                                    </Text>
                                                                </TouchableOpacity>
                                                            );
                                                        })}
                                                    </ScrollView>
                                                </View>
                                            )}
                                        </View>

                                        {/* 4. Priority */}
                                        <Text style={styles.fieldLabel}>PRIORITY</Text>
                                        <View style={styles.chipRow}>
                                            {['Low', 'Medium', 'High', 'Critical'].map((p) => (
                                                <TouchableOpacity
                                                    key={p}
                                                    style={[styles.chip, priority === p && styles.chipActive]}
                                                    onPress={() => setPriority(p)}
                                                >
                                                    <Text style={[styles.chipText, priority === p && styles.chipTextActive]}>{p}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>

                                        {/* 5. DUE DATE SELECTION */}
                                        <View style={styles.stepHighlightBox}>
                                            <View style={styles.stepTitleRow}>
                                                <Text style={styles.stepBadge}>STEP 1</Text>
                                                <Text style={styles.stepTitle}>SELECT TARGET DUE DATE *</Text>
                                            </View>
                                            <Text style={styles.stepExplainer}>
                                                Assignee availability is evaluated against this due date to ensure assignees are free.
                                            </Text>

                                            <View style={styles.quickDateRow}>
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
                                                            style={[styles.quickDateBtn, isSelected && styles.quickDateBtnActive]}
                                                            onPress={() => setDueDate(calculated)}
                                                        >
                                                            <Text style={[styles.quickDateText, isSelected && styles.quickDateTextActive]}>
                                                                {btn.label}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </View>

                                            <TextInput
                                                style={[styles.input, dueDate.length === 10 && dueDate < getFormattedDate(0) && { borderColor: '#ef4444', borderWidth: 1.5 }]}
                                                value={dueDate}
                                                onChangeText={setDueDate}
                                                placeholder="YYYY-MM-DD"
                                                placeholderTextColor="#a1a1aa"
                                            />

                                            {dueDate.length === 10 && dueDate < getFormattedDate(0) && (
                                                <Text style={styles.pastDateWarning}>
                                                    ⚠️ Due date cannot be in the past ({dueDate}). Please choose today or a future date.
                                                </Text>
                                            )}

                                            {loadingAvailability && (
                                                <View style={styles.loadingRow}>
                                                    <ActivityIndicator size="small" color="#09090b" />
                                                    <Text style={styles.loadingText}>Checking team availability for {dueDate}...</Text>
                                                </View>
                                            )}
                                        </View>

                                        {/* 6. ASSIGNEES DROPDOWN (UP TO 10) */}
                                        <View style={[styles.stepHighlightBox, { marginTop: 12 }]}>
                                            <View style={styles.stepTitleRow}>
                                                <Text style={styles.stepBadge}>STEP 2</Text>
                                                <Text style={styles.stepTitle}>
                                                    ASSIGNEES ({selectedAssignees.length}/10 SELECTED) *
                                                </Text>
                                            </View>

                                            {!dueDate ? (
                                                <View style={styles.lockedNotice}>
                                                    <Text style={styles.lockedNoticeText}>
                                                        🔒 Please select a Due Date above first to check assignee availability.
                                                    </Text>
                                                </View>
                                            ) : (
                                                <>
                                                    <TouchableOpacity
                                                        style={styles.dropdownToggleBtn}
                                                        onPress={() => setAssigneeDropdownOpen(!assigneeDropdownOpen)}
                                                        activeOpacity={0.8}
                                                    >
                                                        <Text style={styles.dropdownToggleText}>
                                                            👤 {selectedAssignees.length > 0
                                                                ? `${selectedAssignees.length} Assignee(s) Selected (Max 10)`
                                                                : 'Choose Assignees (Must be Free on Due Date)'}
                                                        </Text>
                                                        <Text style={styles.dropdownArrow}>
                                                            {assigneeDropdownOpen ? '▲ Close' : '▼ Select'}
                                                        </Text>
                                                    </TouchableOpacity>

                                                    {assigneeDropdownOpen && (
                                                        <View style={styles.dropdownListContainer}>
                                                            <TextInput
                                                                style={styles.dropdownSearchInput}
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
                                                                                style={[
                                                                                    styles.dropdownItemRow,
                                                                                    !isFree && styles.dropdownItemDisabled,
                                                                                    isSelected && styles.dropdownItemSelected,
                                                                                ]}
                                                                                onPress={() => handleToggleAssignee(u)}
                                                                                activeOpacity={0.7}
                                                                            >
                                                                                <View style={styles.dropdownItemLeft}>
                                                                                    <View
                                                                                        style={[
                                                                                            styles.statusDot,
                                                                                            isFree ? styles.statusDotGreen : styles.statusDotRed,
                                                                                        ]}
                                                                                    />
                                                                                    <View>
                                                                                        <Text style={styles.memberName}>{u.fullName}</Text>
                                                                                        <Text style={styles.memberSub}>
                                                                                            {u.designation || u.department || 'Team Member'}
                                                                                            {isFree
                                                                                                ? ' • 🟢 Free'
                                                                                                : ` • 🔴 On Leave (${u.leaveInfo?.type || 'Leave'})`}
                                                                                        </Text>
                                                                                    </View>
                                                                                </View>
                                                                                <Text style={styles.checkIconText}>
                                                                                    {isSelected ? '☑️' : (isFree ? '⬜' : '🚫')}
                                                                                </Text>
                                                                            </TouchableOpacity>
                                                                        );
                                                                    })
                                                                )}
                                                            </ScrollView>
                                                        </View>
                                                    )}

                                                    {selectedAssignees.length > 0 && (
                                                        <View style={styles.selectedTagsContainer}>
                                                            {selectedAssignees.map((a) => (
                                                                <View key={a.id} style={styles.selectedTag}>
                                                                    <Text style={styles.selectedTagText}>👤 {a.fullName}</Text>
                                                                    <TouchableOpacity onPress={() => handleToggleAssignee(a)}>
                                                                        <Text style={styles.selectedTagRemove}>✕</Text>
                                                                    </TouchableOpacity>
                                                                </View>
                                                            ))}
                                                        </View>
                                                    )}
                                                </>
                                            )}
                                        </View>

                                        {/* 7. WATCHERS DROPDOWN (UP TO 10) */}
                                        <View style={[styles.stepHighlightBox, { marginTop: 12 }]}>
                                            <View style={styles.stepTitleRow}>
                                                <Text style={[styles.stepBadge, { backgroundColor: '#3f3f46' }]}>WATCHERS</Text>
                                                <Text style={styles.stepTitle}>
                                                    WATCHERS ({selectedWatchers.length}/10 SELECTED)
                                                </Text>
                                            </View>

                                            <TouchableOpacity
                                                style={styles.dropdownToggleBtn}
                                                onPress={() => setWatcherDropdownOpen(!watcherDropdownOpen)}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={styles.dropdownToggleText}>
                                                    👁️ {selectedWatchers.length > 0
                                                        ? `${selectedWatchers.length} Watcher(s) Selected (Max 10)`
                                                        : 'Add Watchers (Optional, Max 10)'}
                                                </Text>
                                                <Text style={styles.dropdownArrow}>
                                                    {watcherDropdownOpen ? '▲ Close' : '▼ Select'}
                                                </Text>
                                            </TouchableOpacity>

                                            {watcherDropdownOpen && (
                                                <View style={styles.dropdownListContainer}>
                                                    <TextInput
                                                        style={styles.dropdownSearchInput}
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
                                                                    style={[
                                                                        styles.dropdownItemRow,
                                                                        isSelected && styles.dropdownItemSelected,
                                                                    ]}
                                                                    onPress={() => handleToggleWatcher(u)}
                                                                    activeOpacity={0.7}
                                                                >
                                                                    <View style={styles.dropdownItemLeft}>
                                                                        <Text style={{ fontSize: 13 }}>👁️</Text>
                                                                        <View>
                                                                            <Text style={styles.memberName}>{u.fullName}</Text>
                                                                            <Text style={styles.memberSub}>
                                                                                {u.designation || u.department || 'Team Member'}
                                                                            </Text>
                                                                        </View>
                                                                    </View>
                                                                    <Text style={styles.checkIconText}>
                                                                        {isSelected ? '☑️' : '⬜'}
                                                                    </Text>
                                                                </TouchableOpacity>
                                                            );
                                                        })}
                                                    </ScrollView>
                                                </View>
                                            )}

                                            {selectedWatchers.length > 0 && (
                                                <View style={styles.selectedTagsContainer}>
                                                    {selectedWatchers.map((w) => (
                                                        <View key={w.id} style={styles.selectedTag}>
                                                            <Text style={styles.selectedTagText}>👁️ {w.fullName}</Text>
                                                            <TouchableOpacity onPress={() => handleToggleWatcher(w)}>
                                                                <Text style={styles.selectedTagRemove}>✕</Text>
                                                            </TouchableOpacity>
                                                        </View>
                                                    ))}
                                                </View>
                                            )}
                                        </View>

                                        {/* 8. Est. Hours */}
                                        <Text style={styles.fieldLabel}>ESTIMATED HOURS</Text>
                                        <TextInput
                                            style={styles.input}
                                            value={estimatedHours}
                                            onChangeText={setEstimatedHours}
                                            keyboardType="numeric"
                                            placeholder="8"
                                            placeholderTextColor="#a1a1aa"
                                        />

                                        {/* 9. Inline Subtasks Checklist */}
                                        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>
                                            CHECKLIST ITEMS ({newSubtasks.length})
                                        </Text>
                                        <View style={styles.row}>
                                            <TextInput
                                                style={[styles.input, styles.flex1]}
                                                placeholder="Add subtask item..."
                                                placeholderTextColor="#a1a1aa"
                                                value={subtaskInput}
                                                onChangeText={setSubtaskInput}
                                            />
                                            <TouchableOpacity style={styles.addSubtaskBtn} onPress={handleAddSubtaskDraft} activeOpacity={0.8}>
                                                <Text style={styles.addSubtaskBtnText}>+ Add</Text>
                                            </TouchableOpacity>
                                        </View>

                                        {newSubtasks.map((st, idx) => (
                                            <View key={idx} style={styles.subtaskDraftItem}>
                                                <Text style={styles.subtaskDraftText}>☑️ {st.title}</Text>
                                                <TouchableOpacity onPress={() => handleRemoveSubtaskDraft(idx)}>
                                                    <Text style={{ color: '#b91c1c', fontWeight: 'bold' }}>✕</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                </ScrollView>

                                {/* Modal Action Buttons */}
                                <View style={styles.modalActionRow}>
                                    <TouchableOpacity
                                        style={styles.modalCancelBtn}
                                        onPress={() => setCreateModalVisible(false)}
                                        disabled={creatingTask}
                                    >
                                        <Text style={styles.modalCancelText}>Cancel</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={styles.modalSubmitBtn}
                                        onPress={handleCreateTask}
                                        disabled={creatingTask}
                                    >
                                        {creatingTask ? (
                                            <ActivityIndicator color="#ffffff" size="small" />
                                        ) : (
                                            <Text style={styles.modalSubmitText}>Create Task</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                        </View>
            </KeyboardAvoidingView>
        </Modal>

            {/* BLOCK REASON MODAL */ }
    <Modal
        visible={blockModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setBlockModalVisible(false)}
    >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.modalOverlay}
            >
                <View style={styles.modalBoxSmall}>
                    <Text style={styles.modalHeaderTitle}>Mark Task as Blocked</Text>
                    <Text style={styles.modalHeaderSub}>Specify the dependency or reason blocking this deliverable</Text>
                    <TextInput
                        style={[styles.input, { height: 60 }]}
                        placeholder="e.g. Waiting on third-party API keys..."
                        placeholderTextColor="#a1a1aa"
                        value={blockReasonInput}
                        onChangeText={setBlockReasonInput}
                        multiline
                    />
                    <View style={styles.modalActionRow}>
                        <TouchableOpacity
                            style={styles.modalCancelBtn}
                            onPress={() => {
                                setBlockModalVisible(false);
                                setBlockingTaskId(null);
                                setBlockReasonInput('');
                            }}
                        >
                            <Text style={styles.modalCancelText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.modalSubmitBtn, { backgroundColor: '#dc2626' }]}
                            onPress={() => {
                                if (blockingTaskId) {
                                    handleTransitionStatus(blockingTaskId, 'Blocked', blockReasonInput);
                                    setBlockModalVisible(false);
                                    setBlockingTaskId(null);
                                    setBlockReasonInput('');
                                }
                            }}
                        >
                            <Text style={styles.modalSubmitText}>Block Task</Text>
                        </TouchableOpacity>
                    </View>
                </View>
    </KeyboardAvoidingView>
            </Modal >
        </SafeAreaView >
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    backBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    backBtnText: {
        color: colors.textPrimary,
        fontSize: 16,
        fontWeight: 'bold',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    headerSub: {
        fontSize: 12,
        color: colors.textMuted,
    },
    newTaskBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
    },
    newTaskBtnText: {
        color: colors.primaryText,
        fontSize: 12,
        fontWeight: '700',
    },
    projectFilterBar: {
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.borderSubtle,
        paddingVertical: 8,
    },
    projectFilterContent: {
        paddingHorizontal: 16,
        gap: 8,
    },
    projChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    projChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    projChipText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    projChipTextActive: {
        color: colors.primaryText,
        fontWeight: '700',
    },
    columnsTabBar: {
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
        paddingVertical: 8,
    },
    columnsTabContent: {
        paddingHorizontal: 16,
        gap: 8,
    },
    colTab: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    colTabActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    colTabText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    colTabTextActive: {
        color: colors.primaryText,
        fontWeight: '700',
    },
    countBadge: {
        backgroundColor: colors.border,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 10,
    },
    countBadgeActive: {
        backgroundColor: '#27272a',
    },
    countBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    countBadgeTextActive: {
        color: '#ffffff',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        gap: 12,
    },
    emptyCard: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 50,
        backgroundColor: colors.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        borderStyle: 'dashed',
    },
    emptyEmoji: {
        fontSize: 36,
        marginBottom: 8,
    },
    emptyTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    emptySub: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 4,
    },
    taskCard: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 10,
    },
    cardTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    taskCodeText: {
        fontSize: 11,
        fontWeight: '800',
        color: colors.textMuted,
        letterSpacing: 0.5,
    },
    prioBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 4,
    },
    prioText: {
        fontSize: 11,
        fontWeight: '700',
    },
    projectTag: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: colors.border,
    },
    projectTagText: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    taskTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    taskDesc: {
        fontSize: 12,
        color: colors.textSecondary,
        lineHeight: 16,
    },
    blockedAlertBox: {
        backgroundColor: '#fef2f2',
        borderRadius: 6,
        padding: 8,
        borderWidth: 1,
        borderColor: '#fca5a5',
    },
    blockedAlertText: {
        color: '#991b1b',
        fontSize: 11,
        fontWeight: '600',
    },
    subtaskProgressContainer: {
        gap: 4,
    },
    subtaskProgressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    subtaskProgressLabel: {
        fontSize: 11,
        color: colors.textMuted,
        fontWeight: '600',
    },
    subtaskProgressPercent: {
        fontSize: 11,
        color: colors.textSecondary,
        fontWeight: '700',
    },
    progressBarTrack: {
        height: 5,
        backgroundColor: colors.borderSubtle,
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: colors.primary,
        borderRadius: 3,
    },
    cardFooterRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 4,
        borderTopWidth: 1,
        borderColor: colors.borderSubtle,
    },
    assigneesRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    avatarCircle: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#18181b',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: '#ffffff',
    },
    avatarMoreCircle: {
        backgroundColor: colors.surfaceSubtle,
        borderColor: colors.border,
    },
    avatarText: {
        color: '#ffffff',
        fontSize: 9,
        fontWeight: '700',
    },
    avatarMoreText: {
        color: colors.textPrimary,
        fontSize: 9,
        fontWeight: '800',
    },
    assigneeSummaryText: {
        color: colors.textPrimary,
        fontSize: 11,
        fontWeight: '600',
        marginLeft: 6,
        flex: 1,
    },
    watchersBadge: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    watchersBadgeText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    dueDateBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    dueDateBadgeOverdue: {
        backgroundColor: '#fee2e2',
    },
    dueDateText: {
        color: colors.textMuted,
        fontSize: 11,
        fontWeight: '600',
    },
    dueDateTextOverdue: {
        color: '#dc2626',
        fontWeight: '800',
    },
    taskCardOverdue: {
        borderColor: '#fca5a5',
        borderLeftWidth: 4,
        borderLeftColor: '#ef4444',
    },
    overduePill: {
        backgroundColor: '#fee2e2',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    overduePillText: {
        color: '#dc2626',
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    pastDateWarning: {
        fontSize: 11,
        color: '#dc2626',
        fontWeight: '700',
        marginTop: 4,
    },
    actionRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 6,
        marginTop: 4,
    },
    quickBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
    },
    quickBtnStart: {
        backgroundColor: colors.primary,
    },
    quickBtnReview: {
        backgroundColor: '#eff6ff',
        borderWidth: 1.5,
        borderColor: '#93c5fd',
    },
    quickBtnReviewText: {
        color: '#1d4ed8',
        fontWeight: '800',
    },
    quickBtnDone: {
        backgroundColor: colors.primary,
    },
    quickBtnBlock: {
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fca5a5',
    },
    quickBtnReturn: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    quickBtnText: {
        color: '#ffffff',
        fontSize: 11,
        fontWeight: '700',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    createModalBox: {
        width: '100%',
        maxWidth: 480,
        maxHeight: '90%',
        backgroundColor: colors.surface,
        borderRadius: 18,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
        flexDirection: 'column',
    },
    modalBoxSmall: {
        width: '100%',
        maxWidth: 380,
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    modalHeaderTitle: {
        color: colors.textPrimary,
        fontSize: 18,
        fontWeight: '800',
    },
    modalHeaderSub: {
        color: colors.textMuted,
        fontSize: 12,
        marginBottom: 12,
        marginTop: 2,
    },
    closeIcon: {
        color: colors.textMuted,
        fontSize: 18,
        fontWeight: 'bold',
        padding: 4,
    },
    fieldLabel: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '700',
        marginBottom: 6,
        marginTop: 10,
        letterSpacing: 0.5,
    },
    input: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        color: colors.textPrimary,
        fontSize: 13,
    },
    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 4,
    },
    chip: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    chipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    chipText: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '600',
    },
    chipTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    stepHighlightBox: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        padding: 12,
        marginTop: 10,
    },
    stepTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 4,
    },
    stepBadge: {
        backgroundColor: colors.primary,
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '800',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    stepTitle: {
        fontSize: 12,
        fontWeight: '800',
        color: colors.textPrimary,
        letterSpacing: 0.5,
    },
    stepExplainer: {
        fontSize: 11,
        color: colors.textMuted,
        marginBottom: 8,
    },
    quickDateRow: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 8,
    },
    quickDateBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    quickDateBtnActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    quickDateText: {
        fontSize: 11,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    quickDateTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 6,
    },
    loadingText: {
        fontSize: 11,
        color: colors.textMuted,
    },
    lockedNotice: {
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fca5a5',
        borderRadius: 8,
        padding: 8,
        marginTop: 4,
    },
    lockedNoticeText: {
        fontSize: 11,
        color: '#991b1b',
        fontWeight: '600',
    },
    dropdownContainer: {
        marginBottom: 12,
    },
    dropdownToggleBtn: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginTop: 4,
    },
    dropdownTriggerActive: {
        borderColor: colors.textPrimary,
    },
    dropdownSubtext: {
        fontSize: 10.5,
        color: colors.textMuted,
        marginTop: 2,
    },
    standaloneBadge: {
        backgroundColor: '#f4f4f5',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        marginRight: 8,
        borderWidth: 1,
        borderColor: '#e4e4e7',
    },
    standaloneBadgeText: {
        color: '#52525b',
        fontSize: 9.5,
        fontWeight: '800',
    },
    projectCodeBadge: {
        backgroundColor: '#09090b',
        paddingHorizontal: 7,
        paddingVertical: 2.5,
        borderRadius: 5,
        marginRight: 8,
    },
    projectCodeBadgeText: {
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '800',
    },
    dropdownToggleText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    dropdownArrow: {
        fontSize: 11,
        color: colors.textSecondary,
        fontWeight: '700',
    },
    dropdownListContainer: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        marginTop: 6,
        padding: 6,
    },
    dropdownSearchInput: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        fontSize: 12,
        color: colors.textPrimary,
        marginBottom: 6,
    },
    dropdownItemRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 7,
        paddingHorizontal: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#f4f4f5',
    },
    dropdownItemSelected: {
        backgroundColor: '#f4f4f5',
    },
    dropdownItemDisabled: {
        opacity: 0.5,
    },
    dropdownItemLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    statusDotGreen: {
        backgroundColor: '#16a34a',
    },
    statusDotRed: {
        backgroundColor: '#dc2626',
    },
    memberName: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    memberSub: {
        fontSize: 10,
        color: colors.textMuted,
        marginTop: 1,
    },
    checkIconText: {
        fontSize: 14,
    },
    selectedTagsContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 8,
    },
    selectedTag: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 16,
        paddingHorizontal: 10,
        paddingVertical: 4,
        gap: 6,
    },
    selectedTagText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    selectedTagRemove: {
        fontSize: 11,
        fontWeight: '800',
        color: '#b91c1c',
        marginLeft: 2,
    },
    row: {
        flexDirection: 'row',
        gap: 8,
    },
    flex1: {
        flex: 1,
    },
    addSubtaskBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 14,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    addSubtaskBtnText: {
        color: colors.primaryText,
        fontSize: 12,
        fontWeight: '700',
    },
    subtaskDraftItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: colors.surfaceSubtle,
        padding: 10,
        borderRadius: 8,
        marginTop: 6,
        borderWidth: 1,
        borderColor: colors.border,
    },
    subtaskDraftText: {
        color: colors.textPrimary,
        fontSize: 12,
        flex: 1,
    },
    modalActionRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 18,
    },
    modalCancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalCancelText: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '600',
    },
    modalSubmitBtn: {
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: colors.primary,
        minWidth: 100,
        alignItems: 'center',
    },
    modalSubmitText: {
        color: colors.primaryText,
        fontSize: 13,
        fontWeight: '700',
    },
});
